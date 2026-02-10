# Kora Agent

Pretrained-model agent runtime with server-side tool execution.

## What this module provides

- Tool-calling orchestrator loop (`plan -> call tool -> observe -> respond`)
- OpenRouter model adapter (OpenAI-compatible chat + tool calls)
- Safe tool registry with allowlist + argument validation + timeout guards
- Executable tools for:
  - MCP scaffold generation
  - Generated code safety validation
  - Server listing and health checks
  - Read-only JSON database querying
  - OAuth connection metadata persistence

## Folder structure

```text
agent/
  data/
  src/
    agent/
    model/
    storage/
    tools/
  RESEARCH.md
```

## Environment

Copy `.env.example` to `.env` (or set env vars in shell):

- `OPENROUTER_FREE_API_KEY` (required)
- `OPENROUTER_MODEL` (optional, default is set)
- `AGENT_MAX_STEPS` (optional)
- `AGENT_TOOL_TIMEOUT_MS` (optional)

## Run

From `agent/`:

```bash
pnpm install
pnpm build
pnpm ask -- "Create a GitHub issues MCP server with list and create tools"
```

Development mode (TypeScript directly):

```bash
pnpm dev:ts -- "Create a GitHub issues MCP server with list and create tools"
```

Serve HTTP endpoint:

```bash
pnpm start
```

Then call:

```bash
curl -X POST http://localhost:8787/agent/run \
  -H "Content-Type: application/json" \
  -d "{\"message\":\"Create an MCP server for Gmail labels\",\"userId\":\"u_123\"}"
```

## Notes

- This is a safe starter runtime, not full production deploy orchestration yet.
- Tool execution is local and allowlisted by registry design.
