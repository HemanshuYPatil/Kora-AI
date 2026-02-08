import "server-only";

import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import crypto from "node:crypto";

export type AuthUserRecord = {
  id: string;
  email: string;
  passwordHash?: string;
  name?: string;
  image?: string;
  provider: "credentials" | "github";
};

const getUserByEmailForAuthRef = makeFunctionReference<"query">("auth:getUserByEmailForAuth");
const createCredentialsUserRef = makeFunctionReference<"mutation">("auth:createCredentialsUser");
const markCredentialsLoginRef = makeFunctionReference<"mutation">("auth:markCredentialsLogin");
const upsertOAuthUserRef = makeFunctionReference<"mutation">("auth:upsertOAuthUser");
const upsertAuthSessionRef = makeFunctionReference<"mutation">("auth:upsertAuthSession");
const revokeAuthSessionRef = makeFunctionReference<"mutation">("auth:revokeAuthSession");

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not configured.`);
  }
  return value;
}

function getConvexClient() {
  const convexUrl = requireEnv("NEXT_PUBLIC_CONVEX_URL");
  return new ConvexHttpClient(convexUrl);
}

function getConvexServerSecret() {
  return requireEnv("CONVEX_SERVER_MUTATION_SECRET");
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function hashSessionToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function getAuthUserByEmail(email: string): Promise<AuthUserRecord | null> {
  const client = getConvexClient();
  const result = (await client.query(getUserByEmailForAuthRef, {
    serverSecret: getConvexServerSecret(),
    email: normalizeEmail(email),
  })) as AuthUserRecord | null;
  return result;
}

export async function createCredentialsAuthUser(email: string, passwordHash: string) {
  const client = getConvexClient();
  return (await client.mutation(createCredentialsUserRef, {
    serverSecret: getConvexServerSecret(),
    email: normalizeEmail(email),
    passwordHash,
  })) as { created: boolean; userId: string };
}

export async function markCredentialsLogin(userId: string) {
  const client = getConvexClient();
  await client.mutation(markCredentialsLoginRef, {
    serverSecret: getConvexServerSecret(),
    userId,
  });
}

export async function upsertOAuthUser(params: {
  provider: "github";
  providerAccountId: string;
  email: string;
  name?: string | null;
  image?: string | null;
}) {
  const client = getConvexClient();
  return (await client.mutation(upsertOAuthUserRef, {
    serverSecret: getConvexServerSecret(),
    provider: params.provider,
    providerAccountId: params.providerAccountId,
    email: normalizeEmail(params.email),
    name: params.name ?? undefined,
    image: params.image ?? undefined,
  })) as { userId: string; email: string };
}

export async function upsertAuthSession(params: {
  userId: string;
  sessionTokenHash: string;
  provider: string;
  expiresAt: number;
}) {
  const client = getConvexClient();
  await client.mutation(upsertAuthSessionRef, {
    serverSecret: getConvexServerSecret(),
    userId: params.userId,
    sessionTokenHash: params.sessionTokenHash,
    provider: params.provider,
    expiresAt: params.expiresAt,
  });
}

export async function revokeAuthSession(sessionTokenHash: string) {
  const client = getConvexClient();
  await client.mutation(revokeAuthSessionRef, {
    serverSecret: getConvexServerSecret(),
    sessionTokenHash,
  });
}
