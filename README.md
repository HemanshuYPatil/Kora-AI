# Kora Web

Kora web app built with Next.js. Authentication is handled with NextAuth (credentials + optional GitHub OAuth). Waitlist and chat data persistence are handled by Convex.

## Prerequisites

- Node.js 20+
- pnpm
- Convex account/project

## Local Setup

1. Install dependencies:

```bash
pnpm install
```

2. Create your local env file:

```bash
cp .env.example .env.local
```

3. Fill auth, Convex, OpenRouter, and encryption values in `.env.local`:
- `NEXTAUTH_URL`
- `NEXTAUTH_SECRET`
- `CONVEX_SERVER_MUTATION_SECRET`
- `NEXT_PUBLIC_CONVEX_URL`
- `AUTH_GOOGLE_ID` (required for Gmail connect)
- `AUTH_GOOGLE_SECRET` (required for Gmail connect)
- `OAUTH_STATE_SECRET` (optional, falls back to `NEXTAUTH_SECRET`)
- `OAUTH_CONNECTION_ENCRYPTION_KEY` (optional, falls back to `CHAT_ENCRYPTION_KEY` / `NEXTAUTH_SECRET`)
- `OPENROUTER_FREE_API_KEY`
- `OPENROUTER_MODEL` (optional)
- `CHAT_ENCRYPTION_KEY`
- `NODE_DNS_RESULT_ORDER=ipv4first` (recommended if Node `fetch` times out reaching Convex on dual-stack networks)

4. Generate secure secrets if needed:

```bash
openssl rand -hex 32
```

5. Mirror `CONVEX_SERVER_MUTATION_SECRET` into Convex env:

```bash
pnpm convex env set CONVEX_SERVER_MUTATION_SECRET <same-secret-from-.env.local>
```

6. Start Convex (first run will ask you to login/configure):

```bash
pnpm convex:dev
```

7. In another terminal, start Next.js:

```bash
pnpm dev
```

## Convex Data Model

- `waitlistEntries`
  - `email`
  - `mode` (`login` or `signup`)
  - `source` (`auth_modal`)
  - `createdAt`
  - `updatedAt`
- `authUsers`
  - `email`
  - `passwordHash` (credentials users only)
  - `provider` (`credentials` or `github`)
  - `providerAccountId`
  - `name`
  - `image`
  - `lastLoginAt`
- `authSessions`
  - `userId`
  - `sessionTokenHash`
  - `expiresAt`
  - `revokedAt`
  - `provider`
- `userOauthConnections`
  - `userId`
  - `providerId` (`gmail`)
  - `providerAccountId`
  - `email`
  - `scope`
  - `accessTokenCiphertext`
  - `refreshTokenCiphertext`
  - `tokenType`
  - `accessTokenExpiresAt`
  - `createdAt`
  - `updatedAt`
- `chatThreads`
  - `userId`
  - `titleCiphertext`
  - `createdAt`
  - `updatedAt`
  - `lastMessageAt`
- `chatMessages`
  - `threadId`
  - `userId`
  - `role`
  - `ciphertext`
  - `createdAt`

## Auth Notes

- Email/password users are stored in Convex as bcrypt hashes.
- Session records are stored in Convex as SHA-256 token hashes (raw session token is never persisted).
- Auth mutations/queries are gated by `CONVEX_SERVER_MUTATION_SECRET` and only called from server routes/callbacks.
- GitHub sign-in is optional and enabled only when `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, and `NEXT_PUBLIC_AUTH_GITHUB_ENABLED=true` are set.
- Gmail connect flow is optional and enabled only when `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` are set.
- The landing `AuthModal` records login/signup intent in Convex before authenticating.
- Gmail OAuth state is signed and short-lived (HttpOnly cookie) and Gmail tokens are encrypted at rest before persistence.

## Google OAuth Setup (Gmail Connect)

In Google Cloud Console:

- Create OAuth 2.0 credentials for a Web application.
- Add authorized redirect URIs:
  - `http://localhost:3000/api/user/integrations/gmail/callback` (local)
  - `https://<your-domain>/api/user/integrations/gmail/callback` (production)
- Grant Gmail API scopes used by the app:
  - `https://www.googleapis.com/auth/gmail.readonly`
  - `https://www.googleapis.com/auth/gmail.send`

### Send Reply API

After Gmail is connected, your app can send direct replies with:

- `POST /api/user/integrations/gmail/reply`
- JSON body:
  - `to` (string, required)
  - `subject` (string, required)
  - `body` (string, required)
  - `threadId` (string, optional)
  - `inReplyTo` (string, optional, Message-ID format)
  - `references` (string or string[], optional)

## Chat Notes

- Dashboard chat uses OpenRouter via server route (`/api/chat/stream`) with live SSE token streaming.
- Optional agent-mode integration: set `AGENT_SERVER_BASE_URL` (for example, `http://localhost:8787`) to route chat execution through the local agent server and stream live tool events into chat.
- Chat rows in Convex are encrypted at rest with AES-256-GCM before insert.
- Encryption keys are derived per user from `CHAT_ENCRYPTION_KEY`, so each user gets isolated message encryption.
- Thread/message API routes enforce authenticated user ownership before decrypting or returning data.
