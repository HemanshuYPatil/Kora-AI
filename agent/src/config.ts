import fs from "node:fs";
import path from "node:path";

export interface AgentConfig {
  openRouterApiKey: string;
  openRouterModel: string;
  openRouterBaseUrl: string;
  dataDir: string;
  maxSteps: number;
  toolTimeoutMs: number;
  port: number;
}

function parseInteger(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function loadEnvFileIfPresent(filePath: string): void {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const contents = fs.readFileSync(filePath, "utf-8");
  const lines = contents.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function bootstrapEnvFiles(): void {
  const cwd = process.cwd();
  loadEnvFileIfPresent(path.join(cwd, ".env"));
  loadEnvFileIfPresent(path.join(cwd, ".env.local"));

  // Allow agent runtime to reuse the main web app environment in local dev.
  const parent = path.resolve(cwd, "..");
  loadEnvFileIfPresent(path.join(parent, ".env"));
  loadEnvFileIfPresent(path.join(parent, ".env.local"));
}

export function loadConfig(): AgentConfig {
  bootstrapEnvFiles();

  const openRouterApiKey =
    process.env.OPENROUTER_FREE_API_KEY ?? process.env.OPENROUTER_API_KEY ?? "";
  const openRouterModel =
    process.env.OPENROUTER_MODEL ?? "google/gemini-2.0-flash-001";
  const openRouterBaseUrl =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  const dataDir =
    process.env.AGENT_DATA_DIR ?? path.resolve(process.cwd(), "data");

  return {
    openRouterApiKey,
    openRouterModel,
    openRouterBaseUrl,
    dataDir,
    maxSteps: parseInteger(process.env.AGENT_MAX_STEPS, 6),
    toolTimeoutMs: parseInteger(process.env.AGENT_TOOL_TIMEOUT_MS, 15_000),
    port: parseInteger(process.env.AGENT_PORT, 8787),
  };
}
