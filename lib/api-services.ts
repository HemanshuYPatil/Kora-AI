import { FREE_PROVIDER_MODEL_IDS } from "@/lib/free-provider-models";

export type ApiProviderId = "free-model" | "openai" | "claude" | "openrouter" | "gemini";

export type ApiProviderStoredConfig = {
  apiKeySha256?: string;
  apiKeyExpiresAt?: number | null;
};

export type ApiServicesStoragePayload = {
  providers?: Partial<Record<ApiProviderId, ApiProviderStoredConfig>>;
};

export const API_PROVIDER_CATALOG: ReadonlyArray<{
  id: ApiProviderId;
  label: string;
  models: readonly string[];
}> = [
  {
    id: "free-model",
    label: "Free Model",
    models: FREE_PROVIDER_MODEL_IDS,
  },
  {
    id: "openai",
    label: "OpenAI",
    models: [
      "gpt-5.2",
      "gpt-5",
      "gpt-5-mini",
      "gpt-5-nano",
      "gpt-5-codex",
      "gpt-4.1",
      "gpt-4.1-mini",
      "gpt-4.1-nano",
      "gpt-4o",
      "gpt-4o-mini",
      "o3",
      "o3-mini",
      "o4-mini",
    ],
  },
  {
    id: "claude",
    label: "Claude (Anthropic)",
    models: [
      "claude-opus-4-1-20250805",
      "claude-opus-4-20250514",
      "claude-sonnet-4-5-20250929",
      "claude-sonnet-4-20250514",
      "claude-3-7-sonnet-latest",
      "claude-3-5-sonnet-latest",
      "claude-3-5-haiku-latest",
      "claude-3-opus-latest",
      "claude-3-haiku-latest",
    ],
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    models: [
      "openrouter/auto",
      "openai/gpt-5",
      "anthropic/claude-sonnet-4.5",
      "google/gemini-2.5-pro",
      "meta-llama/llama-3.3-70b-instruct",
      "qwen/qwen3-coder",
      "deepseek/deepseek-chat-v3.1",
    ],
  },
  {
    id: "gemini",
    label: "Gemini (Google)",
    models: [
      "gemini-3-pro-preview",
      "gemini-3-flash-preview",
      "gemini-2.5-pro",
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
      "gemini-2.0-flash",
      "gemini-2.0-flash-lite",
      "gemini-1.5-pro",
      "gemini-1.5-flash",
    ],
  },
] as const;

export function getDefaultModelForProvider(providerId: ApiProviderId) {
  return API_PROVIDER_CATALOG.find((provider) => provider.id === providerId)?.models[0] ?? "";
}

export function getConfiguredProviderIds(payload: ApiServicesStoragePayload | null): ApiProviderId[] {
  if (!payload?.providers) return [];
  return (Object.keys(payload.providers) as ApiProviderId[]).filter((providerId) =>
    Boolean(payload.providers?.[providerId]?.apiKeySha256?.trim())
  );
}
