# Agent Research Notes

Date: 2026-02-10
Project: Kora
Scope: Build a pretrained-model agent that can execute tools and interact with data safely.

## Objective

Create an `agent` module that uses a pretrained LLM, supports tool calling, and executes tools through a controlled backend runtime.

## Why Pretrained Model First

- Faster to ship than training a base model from scratch.
- Better quality/cost tradeoff for early product stages.
- Lets us collect real tool-call traces before any fine-tuning.

## Recommended Runtime

- Runtime: Node.js (matches current web stack)
- Language: TypeScript (shared types across API, tools, and validation)
- Model Gateway: OpenRouter (already present in project environment)

## Agent Architecture

1. Orchestrator loop:
   - Accept user input.
   - Send messages and tool schema to model.
   - Execute requested tool only if allowlisted and validated.
   - Return tool result to model.
   - Repeat until final assistant response or max steps reached.
2. Tool registry:
   - Central source of truth for tool definitions, permissions, and validators.
3. Tool executor:
   - Runs tool handlers with timeout and safe error shaping.
4. Audit trail:
   - Persist requests, tool calls, and outcomes for debugging and future tuning.

## Tooling Plan for Initial Version

- `create_mcp_server_from_prompt`
  - Generate server scaffold from natural language prompt.
- `validate_generated_code`
  - Static denylist checks before any deployment.
- `list_generated_servers`
  - Read generated projects.
- `get_server_health`
  - Validate local presence and optional remote endpoint reachability.
- `query_local_json_db_readonly`
  - Safe read-only data query (placeholder for Convex/Postgres adapter).
- `save_oauth_connection`
  - Store provider connection metadata in controlled format.

## Security Requirements

- Server-side tool execution only.
- Tool allowlist by explicit registry.
- Argument validation before execution.
- Timeout and max-steps guardrails.
- Denylist for dangerous code patterns (`child_process`, `eval`, shell execution patterns).
- Data access defaults to read-only in early phase.
- Never store raw secrets in logs or plain files.

## Data/Storage Approach (Phase 1)

- Use local JSON files inside `agent/data` as development-safe storage:
  - `db.json`
  - `oauth_connections.json`
  - `agent-events.log`
- Keep the interface abstract so Convex integration can replace storage adapter later.

## Model Interaction Design

- Use OpenAI-compatible tool-call format over OpenRouter API.
- Keep system prompt strict:
  - Prefer tool usage when external action is needed.
  - Provide concise final responses.
  - Do not fabricate tool results.

## Non-Goals (Current Iteration)

- Full production deployment to Puter workers.
- Full managed OAuth flow implementation.
- Training/fine-tuning custom model weights.

## Implementation Sequence

1. Create `agent` module structure and docs.
2. Implement typed tool registry and executor.
3. Implement orchestrator loop with max-steps and timeout guards.
4. Implement OpenRouter client adapter.
5. Add local runner API (`src/index.ts`) for quick testing.
6. Add sample data and usage docs.
7. Verify with TypeScript type check and a smoke run.

## Future Upgrades

- Replace JSON DB tool with Convex read adapters.
- Add role-based authorization per tool.
- Add deploy adapter for generated MCP servers.
- Add evaluation suite with replayed transcripts.
- Fine-tune smaller routing model after sufficient trace data.
