# Kora Web

Kora web app built with Next.js. Authentication is handled with NextAuth (credentials + optional GitHub OAuth), and waitlist intent persistence is handled by Convex.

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

3. Fill auth and Convex values in `.env.local`:
- `NEXTAUTH_URL`
- `NEXTAUTH_SECRET`
- `CONVEX_SERVER_MUTATION_SECRET`
- `NEXT_PUBLIC_CONVEX_URL`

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

## Auth Notes

- Email/password users are stored in Convex as bcrypt hashes.
- Session records are stored in Convex as SHA-256 token hashes (raw session token is never persisted).
- Auth mutations/queries are gated by `CONVEX_SERVER_MUTATION_SECRET` and only called from server routes/callbacks.
- GitHub sign-in is optional and enabled only when `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, and `NEXT_PUBLIC_AUTH_GITHUB_ENABLED=true` are set.
- The landing `AuthModal` records login/signup intent in Convex before authenticating.
