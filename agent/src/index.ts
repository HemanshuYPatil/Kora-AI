import http from "node:http";
import path from "node:path";

import { AgentOrchestrator } from "./agent/orchestrator";
import type { AgentHistoryMessage } from "./agent/types";
import { loadConfig } from "./config";
import { OpenRouterClient } from "./model/openrouter";
import { appendLine, ensureDataLayout } from "./storage/files";
import { ToolRegistry } from "./tools/registry";

interface RunPayload {
  userId?: string;
  message?: string;
  history?: AgentHistoryMessage[];
}

function getOrchestrator() {
  const config = loadConfig();
  if (!config.openRouterApiKey) {
    throw new Error(
      "Missing OPENROUTER_FREE_API_KEY (or OPENROUTER_API_KEY) environment variable.",
    );
  }

  const client = new OpenRouterClient({
    apiKey: config.openRouterApiKey,
    model: config.openRouterModel,
    baseUrl: config.openRouterBaseUrl,
  });

  const tools = new ToolRegistry();
  const orchestrator = new AgentOrchestrator({
    modelClient: client,
    toolRegistry: tools,
    dataDir: config.dataDir,
    maxSteps: config.maxSteps,
    toolTimeoutMs: config.toolTimeoutMs,
  });

  return { config, orchestrator };
}

async function auditEvent(
  dataDir: string,
  event: Record<string, unknown>,
): Promise<void> {
  const logPath = path.join(dataDir, "agent-events.log");
  await appendLine(logPath, JSON.stringify(event));
}

async function runOnce(prompt: string, userId: string): Promise<void> {
  const { config, orchestrator } = getOrchestrator();
  await ensureDataLayout(config.dataDir);

  const start = Date.now();
  const result = await orchestrator.run({
    userId,
    message: prompt,
  });
  const elapsedMs = Date.now() - start;

  await auditEvent(config.dataDir, {
    timestamp: new Date().toISOString(),
    userId,
    prompt,
    elapsedMs,
    traceCount: result.traces.length,
  });

  // Minimal CLI output for quick local use.
  // eslint-disable-next-line no-console
  console.log(result.finalResponse);
  // eslint-disable-next-line no-console
  console.log("\nTool traces:");
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(result.traces, null, 2));
}

function writeJson(
  response: http.ServerResponse,
  status: number,
  payload: unknown,
): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(payload));
}

function writeSse(response: http.ServerResponse, payload: unknown): void {
  response.write(`data: ${JSON.stringify(payload)}\n\n`);
}

async function startServer(): Promise<void> {
  const { config, orchestrator } = getOrchestrator();
  await ensureDataLayout(config.dataDir);

  const server = http.createServer(async (request, response) => {
    const isRunRequest = request.method === "POST" && request.url === "/agent/run";
    const isStreamRequest = request.method === "POST" && request.url === "/agent/stream";

    if (!isRunRequest && !isStreamRequest) {
      writeJson(response, 404, { ok: false, error: "Not found" });
      return;
    }

    let body = "";
    request.on("data", (chunk) => {
      body += chunk.toString();
    });

    request.on("end", async () => {
      try {
        const payload = JSON.parse(body) as RunPayload;
        const message = payload.message?.trim();
        const userId = payload.userId?.trim() || "u_local";
        const history = Array.isArray(payload.history) ? payload.history : undefined;

        if (!message) {
          if (isStreamRequest) {
            response.writeHead(400, { "Content-Type": "application/json" });
            response.end(
              JSON.stringify({
                ok: false,
                error: "Request body must include a non-empty 'message'.",
              }),
            );
          } else {
            writeJson(response, 400, {
              ok: false,
              error: "Request body must include a non-empty 'message'.",
            });
          }
          return;
        }

        if (isStreamRequest) {
          response.writeHead(200, {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
          });

          let connectionClosed = false;
          const markClosed = () => {
            connectionClosed = true;
          };
          response.on("close", markClosed);
          response.on("error", markClosed);

          writeSse(response, {
            type: "agent_status",
            message: "Agent request accepted.",
          });

          const start = Date.now();
          const result = await orchestrator.run({
            userId,
            message,
            history,
            onEvent: (event) => {
              if (connectionClosed) {
                return;
              }
              writeSse(response, {
                type: "agent_event",
                event,
              });
            },
          });
          const elapsedMs = Date.now() - start;

          await auditEvent(config.dataDir, {
            timestamp: new Date().toISOString(),
            source: "http_stream",
            userId,
            message,
            elapsedMs,
            traceCount: result.traces.length,
          });

          if (!connectionClosed) {
            writeSse(response, {
              type: "agent_done",
              elapsedMs,
              result,
            });
          }

          response.end();
          return;
        }

        const start = Date.now();
        const result = await orchestrator.run({
          userId,
          message,
          history,
        });
        const elapsedMs = Date.now() - start;

        await auditEvent(config.dataDir, {
          timestamp: new Date().toISOString(),
          source: "http",
          userId,
          message,
          elapsedMs,
          traceCount: result.traces.length,
        });

        writeJson(response, 200, {
          ok: true,
          elapsedMs,
          result,
        });
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unexpected server error.";
        if (isStreamRequest) {
          writeSse(response, {
            type: "agent_error",
            message: errorMessage,
          });
          response.end();
        } else {
          writeJson(response, 500, { ok: false, error: errorMessage });
        }
      }
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(config.port, () => {
      // eslint-disable-next-line no-console
      console.log(`Kora Agent server listening on http://localhost:${config.port}`);
      resolve();
    });
  });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const serve = args.includes("--serve");
  const filteredArgs = args.filter(
    (value) => value !== "--serve" && value !== "--",
  );

  if (serve) {
    await startServer();
    return;
  }

  const prompt = filteredArgs.join(" ").trim();
  if (!prompt) {
    // eslint-disable-next-line no-console
    console.error(
      "Usage:\n  pnpm dev -- \"Create an MCP server for ...\"\n  pnpm dev -- --serve",
    );
    process.exitCode = 1;
    return;
  }

  const userId = process.env.AGENT_USER_ID ?? "u_local";
  await runOnce(prompt, userId);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Unexpected error.";
  // eslint-disable-next-line no-console
  console.error(message);
  process.exitCode = 1;
});
