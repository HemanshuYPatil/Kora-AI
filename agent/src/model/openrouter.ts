import type { ChatMessage, ModelToolSpec } from "../agent/types";

interface OpenRouterChoiceMessage {
  content?: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

interface OpenRouterResponse {
  choices?: Array<{
    message?: OpenRouterChoiceMessage;
  }>;
}

export interface OpenRouterClientOptions {
  apiKey: string;
  model: string;
  baseUrl: string;
}

function normalizeContent(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    const parts = content
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          return "";
        }

        const record = item as Record<string, unknown>;
        if (typeof record.text === "string") {
          return record.text;
        }
        if (typeof record.content === "string") {
          return record.content;
        }
        return "";
      })
      .filter(Boolean);
    return parts.join("");
  }

  return "";
}

export class OpenRouterClient {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;

  constructor(options: OpenRouterClientOptions) {
    this.apiKey = options.apiKey;
    this.model = options.model;
    this.baseUrl = options.baseUrl;
  }

  async complete(messages: ChatMessage[], tools: ModelToolSpec[]): Promise<ChatMessage> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        tools,
        tool_choice: "auto",
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`OpenRouter request failed (${response.status}): ${errorBody}`);
    }

    const payload = (await response.json()) as OpenRouterResponse;
    const message = payload.choices?.[0]?.message;

    if (!message) {
      throw new Error("OpenRouter response missing assistant message.");
    }

    return {
      role: "assistant",
      content: normalizeContent(message.content),
      tool_calls: message.tool_calls ?? [],
    };
  }
}
