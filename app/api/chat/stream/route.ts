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
  updateChatThreadTitle,
} from "@/lib/convex-chat-store";
import { DEFAULT_FREE_MODEL_ID } from "@/lib/free-provider-models";

export const runtime = "nodejs";

const DEFAULT_NVIDIA_COMPLETIONS_ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";

function toChatCompletionsEndpoint(input: string) {
  const trimmed = input.trim();
  if (!trimmed) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const normalizedPath = parsed.pathname.replace(/\/+$/, "");
    const lowerPath = normalizedPath.toLowerCase();

    if (lowerPath.endsWith("/chat/completions") || lowerPath.endsWith("/completions")) {
      return parsed.toString();
    }

    if (lowerPath.endsWith("/api/v1") || lowerPath.endsWith("/v1")) {
      parsed.pathname = `${normalizedPath}/chat/completions`;
      return parsed.toString();
    }

    if (!normalizedPath || normalizedPath === "/") {
      parsed.pathname = parsed.hostname.toLowerCase().includes("openrouter.ai")
        ? "/api/v1/chat/completions"
        : "/v1/chat/completions";
      return parsed.toString();
    }

    parsed.pathname = `${normalizedPath}/chat/completions`;
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

const MODEL_COMPLETIONS_ENDPOINT = toChatCompletionsEndpoint(
  process.env.NVIDIA_COMPLETIONS_ENDPOINT ??
    process.env.OPENROUTER_ENDPOINT ??
    process.env.OPENROUTER_BASE_URL ??
    DEFAULT_NVIDIA_COMPLETIONS_ENDPOINT
);
const AGENT_SERVER_BASE_URL = (process.env.AGENT_SERVER_BASE_URL ?? "").trim();
const DEFAULT_MODEL = process.env.NVIDIA_MODEL ?? process.env.OPENROUTER_MODEL ?? DEFAULT_FREE_MODEL_ID;
const CHAT_NAME_MODEL = process.env.NVIDIA_CHAT_NAME_MODEL ?? process.env.OPENROUTER_CHAT_NAME_MODEL ?? DEFAULT_MODEL;
const MODEL_MAX_TOKENS = 16_384;
const MODEL_TEMPERATURE = 1;
const MODEL_TOP_P = 1;
const MODEL_CHAT_TEMPLATE_KWARGS = { thinking: true };
const SYSTEM_PROMPT = `
You are Kora AI, a practical assistant.

Rules:
- Answer clearly and concisely.
- Do not claim capabilities or tools you do not actually have.
- Do not claim web browsing, calendar control, email sending, file management, image generation, or device actions unless explicitly provided by the runtime.
- If a requested capability is unavailable, say it is unavailable and offer the closest alternative.
- Ask clarifying questions only when needed.
`.trim();
const CHAT_TITLE_SYSTEM_PROMPT =
  "You create short and accurate chat titles from the user's first message. Return only the title, 3 to 8 words, plain text, no quotes, no markdown.";
const MAX_CONTEXT_MESSAGES = 30;
const MAX_USER_MESSAGE_LENGTH = 20_000;
const MAX_TITLE_LENGTH = 70;
const TITLE_GENERATION_MAX_TOKENS = 120;
const TITLE_GENERATION_TIMEOUT_MS = 8_000;
const TITLE_UPDATE_RETRY_ATTEMPTS = 3;
const FALLBACK_FREE_MODELS = [
  DEFAULT_FREE_MODEL_ID,
] as const;
const TITLE_STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "how",
  "i",
  "if",
  "in",
  "is",
  "it",
  "me",
  "my",
  "of",
  "on",
  "or",
  "our",
  "that",
  "the",
  "this",
  "to",
  "we",
  "with",
  "you",
  "your",
]);

type ChatRequestPayload = {
  threadId?: string;
  message?: string;
  model?: string;
};

type AgentHistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

type AgentStreamStatusEvent = {
  type: "status";
  message: string;
};

type AgentStreamToolStartEvent = {
  type: "tool_start";
  step: number;
  toolCallId: string;
  toolName: string;
  toolDisplayName?: string;
  args: Record<string, unknown>;
};

type AgentStreamToolResultEvent = {
  type: "tool_result";
  step: number;
  toolCallId: string;
  toolName: string;
  toolDisplayName?: string;
  ok: boolean;
  result: unknown;
  durationMs: number;
};

type AgentRunEvent =
  | AgentStreamStatusEvent
  | AgentStreamToolStartEvent
  | AgentStreamToolResultEvent;

type AgentServerStreamEvent =
  | { type: "agent_status"; message?: string }
  | { type: "agent_event"; event?: AgentRunEvent }
  | {
      type: "agent_done";
      elapsedMs?: number;
      result?: {
        finalResponse?: string;
      };
    }
  | { type: "agent_error"; message?: string };

function getModelApiKey() {
  const key =
    process.env.NVIDIA_API_KEY ??
    process.env.OPENROUTER_FREE_API_KEY ??
    process.env.OPENROUTER_API_KEY;
  if (!key) {
    throw new Error("NVIDIA_API_KEY (or OPENROUTER_FREE_API_KEY / OPENROUTER_API_KEY) is not configured.");
  }
  return key;
}

function getChatNameApiKey() {
  const key =
    process.env.NVIDIA_CHAT_NAME_API_KEY ??
    process.env.OPENROUTER_CHAT_NAME_API_KEY ??
    process.env.NVIDIA_API_KEY ??
    process.env.OPENROUTER_FREE_API_KEY ??
    process.env.OPENROUTER_API_KEY;
  if (!key) {
    throw new Error(
      "NVIDIA_CHAT_NAME_API_KEY (or OPENROUTER_CHAT_NAME_API_KEY / NVIDIA_API_KEY) is not configured."
    );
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
  return compact.length > MAX_TITLE_LENGTH
    ? `${compact.slice(0, Math.max(MAX_TITLE_LENGTH - 3, 1))}...`
    : compact;
}

function toTitleCaseToken(token: string) {
  if (!token) {
    return token;
  }
  return token[0]!.toUpperCase() + token.slice(1).toLowerCase();
}

function deriveTitleFromMessage(input: string) {
  const compact = input
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[`~!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!compact) {
    return "New chat";
  }

  const words = compact.split(" ").filter(Boolean);
  const keywords = words.filter((word) => {
    const lower = word.toLowerCase();
    return lower.length > 2 && !TITLE_STOPWORDS.has(lower);
  });

  const selected = (keywords.length >= 3 ? keywords : words).slice(0, 6).map(toTitleCaseToken);
  const built = selected.join(" ").trim();
  if (!built) {
    return "New chat";
  }

  return toThreadTitle(built);
}

function extractTitleCandidateFromReasoning(reasoningText: string) {
  if (!reasoningText.trim()) {
    return "";
  }

  const quotedCandidates = Array.from(reasoningText.matchAll(/["“]([^"”\n]{4,90})["”]/g)).map((match) =>
    match[1].trim()
  );
  for (const candidate of quotedCandidates) {
    if (candidate.split(/\s+/).length >= 3) {
      return candidate;
    }
  }

  const bulletCandidates = Array.from(reasoningText.matchAll(/(?:^|\n)\s*(?:[-*]|\d+\.)\s*([^\n]{4,90})/g)).map(
    (match) => match[1].trim()
  );
  for (const candidate of bulletCandidates) {
    if (candidate.split(/\s+/).length >= 3) {
      return candidate.replace(/^["“]|["”]$/g, "");
    }
  }

  return "";
}

function normalizeGeneratedTitle(raw: string, fallback: string) {
  const compact = raw
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^["'`#\-\s]+|["'`]+$/g, "")
    .trim();

  if (!compact) {
    return fallback;
  }

  const singleLine = compact.split(/[.!?]\s/)[0]?.trim() ?? compact;
  if (!singleLine) {
    return fallback;
  }

  const capped =
    singleLine.length > MAX_TITLE_LENGTH
      ? `${singleLine.slice(0, Math.max(MAX_TITLE_LENGTH - 3, 1))}...`
      : singleLine;

  return capped || fallback;
}

type OpenRouterTitleResponse = {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
      reasoning?: string;
      reasoning_details?: Array<{ text?: string }>;
    };
  }>;
};

function extractTitleFromResponse(raw: string) {
  try {
    const parsed = JSON.parse(raw) as OpenRouterTitleResponse;
    const content = parsed.choices?.[0]?.message?.content;
    if (typeof content === "string") {
      return content;
    }
    if (Array.isArray(content)) {
      const joined = content
        .map((part) => (typeof part?.text === "string" ? part.text : ""))
        .join(" ")
        .trim();
      if (joined) {
        return joined;
      }
    }

    const reasoningSources = [
      typeof parsed.choices?.[0]?.message?.reasoning === "string" ? parsed.choices?.[0]?.message?.reasoning : "",
      ...(parsed.choices?.[0]?.message?.reasoning_details ?? [])
        .map((detail) => (typeof detail?.text === "string" ? detail.text : ""))
        .filter(Boolean),
    ].join("\n");

    return extractTitleCandidateFromReasoning(reasoningSources);
  } catch {
    return "";
  }
}

async function generateThreadTitleFromFirstMessage(firstMessage: string) {
  const fallback = deriveTitleFromMessage(firstMessage);

  let apiKey: string;
  try {
    apiKey = getChatNameApiKey();
  } catch (error) {
    console.warn("Chat title generation key is missing; using fallback title.", error);
    return fallback;
  }

  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TITLE_GENERATION_TIMEOUT_MS);
  try {
    response = await fetch(MODEL_COMPLETIONS_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.NEXTAUTH_URL ?? "http://localhost:3000",
        "X-Title": "Kora AI Chat Titles",
      },
      body: JSON.stringify({
        model: CHAT_NAME_MODEL,
        stream: false,
        temperature: 0.1,
        max_tokens: TITLE_GENERATION_MAX_TOKENS,
        messages: [
          { role: "system", content: CHAT_TITLE_SYSTEM_PROMPT },
          { role: "user", content: `First user message:\n${firstMessage}` },
        ],
      }),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    console.warn("Chat title generation request failed; using fallback title.", error);
    return fallback;
  } finally {
    clearTimeout(timeout);
  }

  const raw = await response.text().catch(() => "");
  if (!response.ok) {
    console.warn("Chat title generation upstream error; using fallback title.", {
      status: response.status,
      endpoint: MODEL_COMPLETIONS_ENDPOINT,
      detail: extractOpenRouterErrorText(raw),
    });
    return fallback;
  }

  const generated = extractTitleFromResponse(raw);
  return normalizeGeneratedTitle(generated, fallback);
}

function parseUpstreamSseChunk(
  chunk: string,
  onToken: (token: string) => void
) {
  const line = chunk.trim();
  if (!line) {
    return;
  }

  const asRecord = (value: unknown): Record<string, unknown> | null => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }
    return value as Record<string, unknown>;
  };

  const textFromContentValue = (value: unknown): string => {
    if (typeof value === "string") {
      return value;
    }

    if (!Array.isArray(value)) {
      return "";
    }

    const segments = value
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }
        const part = asRecord(item);
        if (!part) {
          return "";
        }

        if (typeof part.text === "string") {
          return part.text;
        }
        if (typeof part.content === "string") {
          return part.content;
        }
        if (typeof part.value === "string") {
          return part.value;
        }
        return "";
      })
      .filter(Boolean);

    return segments.join("");
  };

  const extractTokenFromPayload = (payload: unknown): string => {
    const record = asRecord(payload);
    if (!record) {
      return "";
    }

    const choices = Array.isArray(record.choices) ? record.choices : [];
    const choice = asRecord(choices[0]);
    const delta = asRecord(choice?.delta);
    const message = asRecord(choice?.message);

    const primaryCandidates = [
      delta?.content,
      message?.content,
      choice?.text,
      record.output_text,
    ];

    for (const candidate of primaryCandidates) {
      const text = textFromContentValue(candidate);
      if (text) {
        return text;
      }
      if (typeof candidate === "string" && candidate.length > 0) {
        return candidate;
      }
    }

    const responseRecord = asRecord(record.response);
    const nestedOutputText = textFromContentValue(responseRecord?.output_text);
    if (nestedOutputText) {
      return nestedOutputText;
    }

    const outputItems = Array.isArray(responseRecord?.output) ? responseRecord.output : [];
    for (const outputItem of outputItems) {
      const outputRecord = asRecord(outputItem);
      const contentItems = Array.isArray(outputRecord?.content) ? outputRecord.content : [];
      for (const contentItem of contentItems) {
        const contentRecord = asRecord(contentItem);
        if (typeof contentRecord?.text === "string" && contentRecord.text.length > 0) {
          return contentRecord.text;
        }
      }
    }

    return "";
  };

  const parsePayload = (raw: string) => {
    if (!raw || raw === "[DONE]") {
      return;
    }
    try {
      const payload = JSON.parse(raw);
      const token = extractTokenFromPayload(payload);
      if (token) {
        onToken(token);
      }
    } catch {
      // Ignore malformed chunks from upstream and continue streaming.
    }
  };

  if (line.startsWith("data:")) {
    parsePayload(line.slice(5).trim());
    return;
  }

  // Some providers can return plain JSON even when stream=true; parse that too.
  parsePayload(line);
}

function parseSseDataLines(block: string) {
  const lines = block
    .split(/\r?\n/)
    .map((line) => line.trimStart())
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart());

  if (lines.length === 0) {
    return [] as AgentServerStreamEvent[];
  }

  const parsedEvents: AgentServerStreamEvent[] = [];
  const parsePayload = (payload: string) => {
    try {
      parsedEvents.push(JSON.parse(payload) as AgentServerStreamEvent);
      return true;
    } catch {
      return false;
    }
  };

  if (!parsePayload(lines.join("\n"))) {
    for (const line of lines) {
      parsePayload(line);
    }
  }

  return parsedEvents;
}

function toAgentHistoryMessages(
  messages: Array<{ role: "user" | "assistant" | "system"; content: string }>
): AgentHistoryMessage[] {
  return messages
    .filter(
      (
        message
      ): message is {
        role: "user" | "assistant";
        content: string;
      } => message.role === "user" || message.role === "assistant"
    )
    .map((message) => ({ role: message.role, content: message.content }))
    .filter((message) => message.content.trim().length > 0);
}

function buildAgentStreamUrl(baseUrl: string) {
  const trimmedBase = baseUrl.trim().replace(/\/+$/, "");
  if (!trimmedBase) {
    return "";
  }
  return `${trimmedBase}/agent/stream`;
}

async function runAgentServerStream(params: {
  agentServerBaseUrl: string;
  userId: string;
  message: string;
  history: AgentHistoryMessage[];
  onEvent: (event: AgentServerStreamEvent) => void;
}) {
  const url = buildAgentStreamUrl(params.agentServerBaseUrl);
  if (!url) {
    throw new Error("AGENT_SERVER_BASE_URL is not configured.");
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      userId: params.userId,
      message: params.message,
      history: params.history,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Agent server stream request failed (${response.status}): ${detail.slice(0, 400) || "Unknown error."}`
    );
  }

  if (!response.body) {
    throw new Error("Agent server response body is missing.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completed = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        completed = true;
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";

      for (const block of blocks) {
        const parsedEvents = parseSseDataLines(block);
        for (const parsed of parsedEvents) {
          params.onEvent(parsed);
        }
      }
    }

    if (buffer.trim()) {
      const parsedEvents = parseSseDataLines(buffer);
      for (const parsed of parsedEvents) {
        params.onEvent(parsed);
      }
    }
  } finally {
    if (!completed) {
      try {
        await reader.cancel();
      } catch {
        // Ignore cancellation errors.
      }
    }
    reader.releaseLock();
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

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function persistThreadTitleWithRetry(params: {
  userId: string;
  threadId: string;
  titleCiphertext: string;
}) {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= TITLE_UPDATE_RETRY_ATTEMPTS; attempt += 1) {
    try {
      await updateChatThreadTitle({
        userId: params.userId,
        threadId: params.threadId,
        titleCiphertext: params.titleCiphertext,
        updatedAt: Date.now(),
      });
      return;
    } catch (error) {
      lastError = error;
      if (attempt < TITLE_UPDATE_RETRY_ATTEMPTS) {
        await wait(160 * attempt);
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Failed to persist generated thread title.");
}

export async function POST(request: Request) {
  const authUser = await getAuthenticatedChatUser();
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: ChatRequestPayload;
  try {
    const rawBody = await request.text();
    if (!rawBody.trim()) {
      return NextResponse.json(
        { error: "Request body is empty.", code: "EMPTY_REQUEST_BODY" },
        { status: 400 }
      );
    }
    payload = JSON.parse(rawBody) as ChatRequestPayload;
  } catch (error) {
    console.error("POST /api/chat/stream invalid payload", error);
    return NextResponse.json(
      { error: "Invalid request payload.", code: "INVALID_REQUEST_PAYLOAD" },
      { status: 400 }
    );
  }

  const userMessage = normalizeMessage(payload.message);
  if (!userMessage) {
    return NextResponse.json(
      { error: "Message is required.", code: "EMPTY_MESSAGE" },
      { status: 400 }
    );
  }

  if (userMessage.length > MAX_USER_MESSAGE_LENGTH) {
    return NextResponse.json(
      {
        error: `Message is too long. Max ${MAX_USER_MESSAGE_LENGTH} characters.`,
        code: "MESSAGE_TOO_LONG",
      },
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
      "New chat",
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

  let titleUpdatePromise: Promise<void> = Promise.resolve();
  if (isNewThread) {
    titleUpdatePromise = (async () => {
      const generatedTitle = await generateThreadTitleFromFirstMessage(userMessage);
      const titleCiphertext = encryptForUser(
        authUser.userId,
        generatedTitle,
        buildThreadTitleAad(authUser.userId)
      );
      await persistThreadTitleWithRetry({
        userId: authUser.userId,
        threadId,
        titleCiphertext,
      });
    })().catch((error) => {
      console.error("Failed to generate or persist chat title.", error);
    });
  }

  const storedMessages = await listChatMessages(authUser.userId, threadId, MAX_CONTEXT_MESSAGES);
  const openRouterMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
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

  const encoder = new TextEncoder();
  const useAgentServer = AGENT_SERVER_BASE_URL.length > 0;

  let selectedModel = model;
  let upstream: Response | null = null;
  let upstreamReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let decoder: TextDecoder | null = null;

  if (!useAgentServer) {
    const modelCandidates = buildModelCandidates(model);
    selectedModel = modelCandidates[0]!;
    let lastErrorStatus = 502;
    let lastErrorDetail = "Model request failed.";

    for (const candidateModel of modelCandidates) {
      selectedModel = candidateModel;

      let attemptResponse: Response;
      try {
        attemptResponse = await fetch(MODEL_COMPLETIONS_ENDPOINT, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${getModelApiKey()}`,
            "Content-Type": "application/json",
            "HTTP-Referer": process.env.NEXTAUTH_URL ?? "http://localhost:3000",
            "X-Title": "Kora AI",
          },
          body: JSON.stringify({
            model: candidateModel,
            stream: true,
            max_tokens: MODEL_MAX_TOKENS,
            temperature: MODEL_TEMPERATURE,
            top_p: MODEL_TOP_P,
            chat_template_kwargs: MODEL_CHAT_TEMPLATE_KWARGS,
            messages: openRouterMessages,
          }),
          cache: "no-store",
        });
      } catch {
        lastErrorStatus = 502;
        lastErrorDetail = "Failed to reach the upstream model provider.";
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
            error: "Model request failed.",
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
          error: "Model request failed.",
          details: lastErrorDetail,
          model: selectedModel,
        },
        { status: lastErrorStatus }
      );
    }

    if (!upstream.body) {
      return NextResponse.json(
        {
          error: "Model provider returned an empty response body.",
          model: selectedModel,
        },
        { status: 502 }
      );
    }

    decoder = new TextDecoder();
    upstreamReader = upstream.body.getReader();
  }

  const streamOpenRouterTokens = async (onToken: (token: string) => void) => {
    let emittedTokenCount = 0;
    const emitToken = (token: string) => {
      if (!token) {
        return;
      }
      emittedTokenCount += 1;
      onToken(token);
    };

    const requestCompletionRaw = async (candidateModel: string) => {
      const response = await fetch(MODEL_COMPLETIONS_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${getModelApiKey()}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.NEXTAUTH_URL ?? "http://localhost:3000",
          "X-Title": "Kora AI",
        },
        body: JSON.stringify({
          model: candidateModel,
          stream: false,
          max_tokens: MODEL_MAX_TOKENS,
          temperature: MODEL_TEMPERATURE,
          top_p: MODEL_TOP_P,
          chat_template_kwargs: MODEL_CHAT_TEMPLATE_KWARGS,
          messages: openRouterMessages,
        }),
        cache: "no-store",
      });
      return response;
    };

    const ensureProducedText = async (candidateModel: string, tokenCountBefore: number) => {
      if (emittedTokenCount > tokenCountBefore) {
        return true;
      }

      try {
        const completionResponse = await requestCompletionRaw(candidateModel);
        if (!completionResponse.ok) {
          return false;
        }
        const raw = await completionResponse.text().catch(() => "");
        if (raw.trim()) {
          parseUpstreamSseChunk(raw, emitToken);
        }
      } catch {
        return false;
      }

      return emittedTokenCount > tokenCountBefore;
    };

    const consumeReader = async (
      reader: ReadableStreamDefaultReader<Uint8Array>,
      activeDecoder: TextDecoder
    ) => {
      let buffer = "";
      let completed = false;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            completed = true;
            break;
          }

          buffer += activeDecoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            parseUpstreamSseChunk(line, emitToken);
          }
        }

        if (buffer.trim()) {
          parseUpstreamSseChunk(buffer, emitToken);
        }
      } finally {
        if (!completed) {
          try {
            await reader.cancel();
          } catch {
            // Ignore cancellation errors.
          }
        }
        reader.releaseLock();
      }
    };

    if (upstreamReader && decoder) {
      const existingReader = upstreamReader;
      const existingDecoder = decoder;
      upstreamReader = null;
      decoder = null;
      const tokensBeforeRead = emittedTokenCount;
      await consumeReader(existingReader, existingDecoder);
      if (!(await ensureProducedText(selectedModel, tokensBeforeRead))) {
        throw new Error("OpenRouter response did not contain text output.");
      }
      return;
    }

    const modelCandidates = buildModelCandidates(model);
    let lastErrorStatus = 502;
    let lastErrorDetail = "Model request failed.";

    for (const candidateModel of modelCandidates) {
      selectedModel = candidateModel;

      let attemptResponse: Response;
      try {
        attemptResponse = await fetch(MODEL_COMPLETIONS_ENDPOINT, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${getModelApiKey()}`,
            "Content-Type": "application/json",
            "HTTP-Referer": process.env.NEXTAUTH_URL ?? "http://localhost:3000",
            "X-Title": "Kora AI",
          },
          body: JSON.stringify({
            model: candidateModel,
            stream: true,
            max_tokens: MODEL_MAX_TOKENS,
            temperature: MODEL_TEMPERATURE,
            top_p: MODEL_TOP_P,
            chat_template_kwargs: MODEL_CHAT_TEMPLATE_KWARGS,
            messages: openRouterMessages,
          }),
          cache: "no-store",
        });
      } catch {
        lastErrorStatus = 502;
        lastErrorDetail = "Failed to reach the upstream model provider.";
        continue;
      }

      if (attemptResponse.ok && attemptResponse.body) {
        const tokensBeforeRead = emittedTokenCount;
        await consumeReader(attemptResponse.body.getReader(), new TextDecoder());
        if (await ensureProducedText(candidateModel, tokensBeforeRead)) {
          return;
        }

        lastErrorStatus = 502;
        lastErrorDetail = "Model provider response did not contain text output.";
        continue;
      }

      if (attemptResponse.ok && !attemptResponse.body) {
        lastErrorStatus = 502;
        lastErrorDetail = "Model provider returned an empty response body.";
      } else {
        const rawError = await attemptResponse.text().catch(() => "");
        lastErrorStatus = attemptResponse.status || 502;
        lastErrorDetail = extractOpenRouterErrorText(rawError);

        const shouldRetry =
          shouldRetryWithFallback(attemptResponse.status, rawError) &&
          candidateModel !== modelCandidates[modelCandidates.length - 1];

        if (!shouldRetry) {
          break;
        }
      }
    }

    throw new Error(`${lastErrorDetail} (status ${lastErrorStatus}).`);
  };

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
      if (useAgentServer) {
        send({ type: "agent_mode", provider: "agent_server" });
      }

      try {
        if (useAgentServer) {
          const history = toAgentHistoryMessages(openRouterMessages);
          let agentDone = false;

          try {
            await runAgentServerStream({
              agentServerBaseUrl: AGENT_SERVER_BASE_URL,
              userId: authUser.userId,
              message: userMessage,
              history,
              onEvent: (event) => {
                if (event.type === "agent_status" && typeof event.message === "string") {
                  send({ type: "agent_status", message: event.message });
                  return;
                }

                if (event.type === "agent_event" && event.event) {
                  send({ type: "agent_event", event: event.event });
                  return;
                }

                if (event.type === "agent_done") {
                  agentDone = true;
                  const finalResponse = event.result?.finalResponse;
                  if (typeof finalResponse === "string") {
                    assistantText = finalResponse;
                    send({ type: "token", token: finalResponse });
                  }
                  return;
                }

                if (event.type === "agent_error") {
                  throw new Error(event.message ?? "Agent server execution failed.");
                }
              },
            });

            if (!agentDone) {
              throw new Error("Agent stream ended without completion.");
            }
          } catch (error) {
            const detail = error instanceof Error ? error.message : "Unknown agent stream failure.";
            console.warn("Agent stream failed; falling back to OpenRouter stream.", detail);
            send({
              type: "agent_status",
              message: "Agent server unavailable. Falling back to direct model response.",
            });
            await streamOpenRouterTokens((token) => {
              assistantText += token;
              send({ type: "token", token });
            });
          }
        } else {
          await streamOpenRouterTokens((token) => {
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
          message: finalAssistantMessage,
        });
      } catch (error) {
        const streamErrorMessage =
          error instanceof Error ? error.message : "The model stream was interrupted. Please retry.";
        console.error("POST /api/chat/stream streaming failed", error);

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
          message: streamErrorMessage,
        });
      } finally {
        await titleUpdatePromise;
        try {
          await upstreamReader?.cancel();
        } catch {
          // Ignore cancellation errors.
        }
        controller.close();
      }
    },
    async cancel() {
      try {
        await upstreamReader?.cancel();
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
