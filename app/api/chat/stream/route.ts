import { NextResponse } from "next/server";
import {
  buildMessageAad,
  buildThreadTitleAad,
  decryptForUser,
  encryptForUser,
} from "@/lib/chat-crypto";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import {
  appendChatMessage,
  createChatThread,
  getChatThread,
  listChatMessages,
} from "@/lib/convex-chat-store";

export const runtime = "nodejs";

const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = process.env.OPENROUTER_MODEL ?? "google/gemma-3-12b-it:free";
const SYSTEM_PROMPT =
  "You are Kora AI, a practical assistant. Answer clearly and concisely, and ask clarifying questions only when needed.";
const MAX_CONTEXT_MESSAGES = 30;
const MAX_USER_MESSAGE_LENGTH = 4_000;
const FALLBACK_FREE_MODELS = [
  "google/gemma-3-12b-it:free",
  "qwen/qwen3-coder:free",
  "meta-llama/llama-3.3-70b-instruct:free",
] as const;

type ChatRequestPayload = {
  threadId?: string;
  message?: string;
  model?: string;
};

function getOpenRouterApiKey() {
  const key = process.env.OPENROUTER_FREE_API_KEY ?? process.env.OPENROUTER_API_KEY;
  if (!key) {
    throw new Error("OPENROUTER_FREE_API_KEY (or OPENROUTER_API_KEY) is not configured.");
  }
  return key;
}

function normalizeMessage(input: unknown) {
  if (typeof input !== "string") {
    return "";
  }
  return input.trim();
}

function normalizeOptionalModel(input: unknown) {
  if (typeof input !== "string") {
    return null;
  }
  const value = input.trim();
  if (!value) {
    return null;
  }
  if (!/^[a-zA-Z0-9._:/-]+$/.test(value)) {
    return null;
  }
  return value;
}

function toThreadTitle(input: string) {
  const compact = input.replace(/\s+/g, " ").trim();
  if (!compact) {
    return "New chat";
  }
  return compact.length > 70 ? `${compact.slice(0, 67)}...` : compact;
}

function parseUpstreamSseChunk(
  chunk: string,
  onToken: (token: string) => void
) {
  const line = chunk.trim();
  if (!line.startsWith("data:")) {
    return;
  }

  const raw = line.slice(5).trim();
  if (!raw || raw === "[DONE]") {
    return;
  }

  try {
    const payload = JSON.parse(raw) as {
      choices?: Array<{
        delta?: { content?: string };
      }>;
    };

    const token = payload.choices?.[0]?.delta?.content;
    if (typeof token === "string" && token.length > 0) {
      onToken(token);
    }
  } catch {
    // Ignore malformed chunks from upstream and continue streaming.
  }
}

type OpenRouterErrorPayload = {
  error?: {
    message?: string;
    code?: string | number;
  };
};

function extractOpenRouterErrorText(raw: string) {
  try {
    const parsed = JSON.parse(raw) as OpenRouterErrorPayload;
    const code = parsed.error?.code;
    const message = parsed.error?.message;
    if (typeof code !== "undefined" && typeof message === "string") {
      return `${code}: ${message}`;
    }
    if (typeof message === "string") {
      return message;
    }
  } catch {
    // Non-JSON errors are returned as-is below.
  }

  return raw.slice(0, 400);
}

function shouldRetryWithFallback(status: number, raw: string) {
  const text = raw.toLowerCase();
  if (status === 404 && text.includes("no endpoints found")) {
    return true;
  }
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  return false;
}

function buildModelCandidates(preferredModel: string) {
  const candidates = [preferredModel, ...FALLBACK_FREE_MODELS];
  return Array.from(new Set(candidates));
}

export async function POST(request: Request) {
  const authUser = await getAuthenticatedChatUser();
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: ChatRequestPayload;
  try {
    payload = (await request.json()) as ChatRequestPayload;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const userMessage = normalizeMessage(payload.message);
  if (!userMessage) {
    return NextResponse.json({ error: "Message is required." }, { status: 400 });
  }

  if (userMessage.length > MAX_USER_MESSAGE_LENGTH) {
    return NextResponse.json(
      { error: `Message is too long. Max ${MAX_USER_MESSAGE_LENGTH} characters.` },
      { status: 400 }
    );
  }

  const model = normalizeOptionalModel(payload.model) ?? DEFAULT_MODEL;
  const now = Date.now();

  let threadId = typeof payload.threadId === "string" ? payload.threadId.trim() : "";
  let isNewThread = false;

  if (threadId) {
    const thread = await getChatThread(authUser.userId, threadId);
    if (!thread) {
      return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    }
  } else {
    const titleCiphertext = encryptForUser(
      authUser.userId,
      toThreadTitle(userMessage),
      buildThreadTitleAad(authUser.userId)
    );

    const created = await createChatThread({
      userId: authUser.userId,
      titleCiphertext,
      createdAt: now,
    });

    threadId = created.threadId;
    isNewThread = true;
  }

  const encryptedUserMessage = encryptForUser(
    authUser.userId,
    userMessage,
    buildMessageAad(threadId, "user")
  );

  await appendChatMessage({
    userId: authUser.userId,
    threadId,
    role: "user",
    ciphertext: encryptedUserMessage,
    createdAt: now,
  });

  const storedMessages = await listChatMessages(authUser.userId, threadId, MAX_CONTEXT_MESSAGES);
  const openRouterMessages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...storedMessages
      .map((message) => {
        try {
          return {
            role: message.role,
            content: decryptForUser(
              authUser.userId,
              message.ciphertext,
              buildMessageAad(threadId, message.role)
            ),
          };
        } catch {
          return null;
        }
      })
      .filter(
        (
          value
        ): value is { role: "user" | "assistant" | "system"; content: string } =>
          value !== null
      ),
  ];

  const modelCandidates = buildModelCandidates(model);
  let selectedModel = modelCandidates[0]!;
  let upstream: Response | null = null;
  let lastErrorStatus = 502;
  let lastErrorDetail = "OpenRouter request failed.";

  for (const candidateModel of modelCandidates) {
    selectedModel = candidateModel;

    let attemptResponse: Response;
    try {
      attemptResponse = await fetch(OPENROUTER_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${getOpenRouterApiKey()}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.NEXTAUTH_URL ?? "http://localhost:3000",
          "X-Title": "Kora AI",
        },
        body: JSON.stringify({
          model: candidateModel,
          stream: true,
          messages: openRouterMessages,
        }),
        cache: "no-store",
      });
    } catch {
      lastErrorStatus = 502;
      lastErrorDetail = "Failed to reach OpenRouter.";
      continue;
    }

    if (attemptResponse.ok && attemptResponse.body) {
      upstream = attemptResponse;
      break;
    }

    const rawError = await attemptResponse.text().catch(() => "");
    lastErrorStatus = attemptResponse.status || 502;
    lastErrorDetail = extractOpenRouterErrorText(rawError);

    const shouldRetry =
      shouldRetryWithFallback(attemptResponse.status, rawError) &&
      candidateModel !== modelCandidates[modelCandidates.length - 1];

    if (!shouldRetry) {
      return NextResponse.json(
        {
          error: "OpenRouter request failed.",
          details: lastErrorDetail,
          model: candidateModel,
        },
        { status: attemptResponse.status || 502 }
      );
    }
  }

  if (!upstream) {
    return NextResponse.json(
      {
        error: "OpenRouter request failed.",
        details: lastErrorDetail,
        model: selectedModel,
      },
      { status: lastErrorStatus }
    );
  }

  if (!upstream.body) {
    return NextResponse.json(
      {
        error: "OpenRouter returned an empty response body.",
        model: selectedModel,
      },
      { status: 502 }
    );
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const upstreamReader = upstream.body.getReader();
  let assistantText = "";

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (data: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      if (isNewThread) {
        send({ type: "thread_created", threadId });
      }
      send({ type: "model", model: selectedModel });

      try {
        let buffer = "";

        while (true) {
          const { done, value } = await upstreamReader.read();
          if (done) {
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            parseUpstreamSseChunk(line, (token) => {
              assistantText += token;
              send({ type: "token", token });
            });
          }
        }

        if (buffer.trim()) {
          parseUpstreamSseChunk(buffer, (token) => {
            assistantText += token;
            send({ type: "token", token });
          });
        }

        const finalAssistantMessage =
          assistantText.trim() || "I could not generate a response right now. Please retry.";

        const encryptedAssistantMessage = encryptForUser(
          authUser.userId,
          finalAssistantMessage,
          buildMessageAad(threadId, "assistant")
        );

        const savedAssistant = await appendChatMessage({
          userId: authUser.userId,
          threadId,
          role: "assistant",
          ciphertext: encryptedAssistantMessage,
          createdAt: Date.now(),
        });

        send({
          type: "done",
          threadId,
          assistantMessageId: savedAssistant.messageId,
          createdAt: savedAssistant.createdAt,
        });
      } catch {
        if (assistantText.trim()) {
          try {
            const encryptedAssistantMessage = encryptForUser(
              authUser.userId,
              assistantText,
              buildMessageAad(threadId, "assistant")
            );

            await appendChatMessage({
              userId: authUser.userId,
              threadId,
              role: "assistant",
              ciphertext: encryptedAssistantMessage,
              createdAt: Date.now(),
            });
          } catch {
            // Ignore persistence errors during stream failure handling.
          }
        }

        send({
          type: "error",
          message: "The model stream was interrupted. Please retry.",
        });
      } finally {
        try {
          await upstreamReader.cancel();
        } catch {
          // Ignore cancellation errors.
        }
        controller.close();
      }
    },
    async cancel() {
      try {
        await upstreamReader.cancel();
      } catch {
        // Ignore cancellation errors.
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
