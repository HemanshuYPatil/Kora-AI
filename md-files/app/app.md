# Kora - Master Context

## Last Updated
- February 10, 2026

## Project Status
- Phase 1 Design Specification (2026)
- Core model: Kora AI (Gemini 2.0 Flash)
- Target: zero-cost, one-click, no-code MCP server infrastructure

## Primary Directive
Before starting any task, read and update this `app.md` file. It is the long-term memory and product source of truth for Kora.

## Product Vision
Kora is the "Wix of MCP." Users describe tools in natural language (Gmail, GitHub, custom CRM, etc.), and Kora generates, hosts, and syncs private MCP servers to local AI coding agents.

## Product Pillars
- Chat-to-Server: generate MCP server code (Python/TypeScript) from natural language.
- One-Click Sync: `npx kora` updates local AI agent configs automatically.
- No-Cost Infrastructure: Puter.com Cloud VFS + Convex free tier.
- Managed OAuth: Kora handles OAuth complexity (for example Gmail) behind a proxy.
- Remix Community: users can fork and adapt community MCP servers.

## Technical Architecture
| Layer | Technology | Role |
|---|---|---|
| Frontend | React + Puter.js | Kora Chat UI and Hub |
| AI Logic | Gemini 2.0 Flash | Generate MCP logic, sanitize requests |
| Storage | Puter Cloud VFS | Persistent workspaces for generated scripts |
| Database | Convex (free tier) | Profiles, OAuth tokens, Hub metadata |
| Protocol | JSON-RPC 2.0 + SSE | Host <-> MCP communication |

## System Workflow
1. Generation: user chats with Kora; Kora writes `server.py` (FastMCP pattern).
2. Hosting: script is saved to a Puter Worker endpoint (`https://[uid].kora.site/mcp`).
3. Bridge: user runs `npx kora connect [slug]`.
4. Local Sync: CLI finds local apps (Claude/Cursor/Windsurf/etc.) and injects SSE endpoint config.

## Core Features
### No-Code Generator
- Context-aware API logic generation for services like Google, Slack, Notion.
- Live browser sandbox to test tools before deploy.

### Kora Auth Proxy
- Problem: users should not manage provider Client IDs for complex OAuth apps.
- Flow: user clicks Connect -> Kora stores token -> MCP server uses secure proxy URL.

### Kora Hub
- Public/private toggle for servers.
- Remix workflow for forking and extending community servers with side chat.

## CLI Contract (`kora-cli`)
- `kora login`: link local machine with Kora web account.
- `kora connect [name]`: attach a server to all detected local AI agents.
- `kora list`: show active connections and server health.
- `kora sync`: rescan installed agents and refresh configs.

## Security and Governance
- OAuth 2.1 with PKCE for remote auth flows.
- AI-generated code sanitization before save/deploy (block shell injection and unsafe execution).
- Optional local-only mode: run generated servers on user machine for max privacy.

## 2026 Roadmap
- Q1: launch Kora Web (Puter.js) + Kora CLI.
- Q2: managed OAuth for top SaaS (Gmail, Slack, GitHub, Jira).
- Q3: launch public Kora Hub with remixing.
- Q4: enterprise "Private Kora" for team-shared MCP servers.

## Phase 1 Execution Priorities
- Build chat-to-server flow end to end (prompt -> code -> deployable endpoint).
- Build CLI connect/sync path for Claude, Cursor, and Windsurf configs.
- Implement auth proxy scaffolding for Gmail as first managed OAuth provider.
- Build basic server visibility in Hub (private default, optional publish).

## Non-Negotiables
- Keep onboarding no-code and one-click.
- Default to private and secure behavior.
- Optimize for free-tier cost envelope in architecture decisions.
- Prefer reliable, minimal infrastructure over complex custom orchestration.

## Recent Implemented Updates
- Replaced the default Next.js starter view with a reusable, Framer-inspired landing component.
- Added typed, reusable content models so the landing structure can be re-used with different copy.
- Updated global typography and style tokens for a production-ready responsive landing page aesthetic.
- Refined the landing page to follow `monoai.framer.website` UI/layout reference (hero, media, marquee, feature rails, workflow, FAQ, and CTA flow).
- Added Convex as the primary application database with a waitlist intent mutation wired from the Auth modal flow.
- Added an `agent/` module scaffold for pretrained-model orchestration with tool calling, safe tool execution, local data adapters, and CLI/HTTP runtime entrypoints.
