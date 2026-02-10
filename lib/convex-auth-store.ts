import "server-only";

import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import crypto from "node:crypto";

export type AuthUserRecord = {
  id: string;
  email: string;
  passwordHash?: string;
  name?: string;
  preferredName?: string;
  workFunction?: string;
  responsePreference?: string;
  notifyOnCompletion?: boolean;
  marketingEmails?: boolean;
  productUpdates?: boolean;
  image?: string;
  provider: "credentials" | "github";
  createdAt?: number;
  updatedAt?: number;
  lastLoginAt?: number;
};

export type AuthUserAccountProfile = {
  id: string;
  email: string;
  name?: string;
  preferredName?: string;
  workFunction?: string;
  responsePreference?: string;
  notifyOnCompletion?: boolean;
  marketingEmails?: boolean;
  productUpdates?: boolean;
  image?: string;
  provider: "credentials" | "github";
  createdAt: number;
  updatedAt: number;
  lastLoginAt: number | null;
};

export type AuthSessionRecord = {
  id: string;
  userId: string;
  provider: string;
  sessionTokenHash: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
  revokedAt: number | null;
};

const getUserByEmailForAuthRef = makeFunctionReference<"query">("auth:getUserByEmailForAuth");
const getUserByIdForAccountRef = makeFunctionReference<"query">("auth:getUserByIdForAccount");
const createCredentialsUserRef = makeFunctionReference<"mutation">("auth:createCredentialsUser");
const markCredentialsLoginRef = makeFunctionReference<"mutation">("auth:markCredentialsLogin");
const updateUserProfileRef = makeFunctionReference<"mutation">("auth:updateUserProfile");
const upsertOAuthUserRef = makeFunctionReference<"mutation">("auth:upsertOAuthUser");
const upsertAuthSessionRef = makeFunctionReference<"mutation">("auth:upsertAuthSession");
const revokeAuthSessionRef = makeFunctionReference<"mutation">("auth:revokeAuthSession");
const listActiveSessionsForUserRef = makeFunctionReference<"query">("auth:listActiveSessionsForUser");
const revokeAuthSessionByIdForUserRef = makeFunctionReference<"mutation">("auth:revokeAuthSessionByIdForUser");
const revokeAllAuthSessionsForUserRef = makeFunctionReference<"mutation">("auth:revokeAllAuthSessionsForUser");
const deleteAccountAndPurgeDataRef = makeFunctionReference<"mutation">("auth:deleteAccountAndPurgeData");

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

export async function getAuthUserByIdForAccount(userId: string): Promise<AuthUserAccountProfile | null> {
  const client = getConvexClient();
  const result = (await client.query(getUserByIdForAccountRef, {
    serverSecret: getConvexServerSecret(),
    userId,
  })) as
    | {
        id: string;
        email: string;
        name?: string;
        preferredName?: string;
        workFunction?: string;
        responsePreference?: string;
        notifyOnCompletion?: boolean;
        marketingEmails?: boolean;
        productUpdates?: boolean;
        image?: string;
        provider: "credentials" | "github";
        createdAt: number;
        updatedAt: number;
        lastLoginAt?: number;
      }
    | null;

  if (!result) {
    return null;
  }

  return {
    ...result,
    lastLoginAt: typeof result.lastLoginAt === "number" ? result.lastLoginAt : null,
  };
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

export async function updateAuthUserProfile(params: {
  userId: string;
  name: string;
  preferredName: string;
  workFunction?: string;
  responsePreference?: string;
  notifyOnCompletion: boolean;
  marketingEmails: boolean;
  productUpdates: boolean;
}) {
  const client = getConvexClient();
  await client.mutation(updateUserProfileRef, {
    serverSecret: getConvexServerSecret(),
    userId: params.userId,
    name: params.name,
    preferredName: params.preferredName,
    workFunction: params.workFunction,
    responsePreference: params.responsePreference,
    notifyOnCompletion: params.notifyOnCompletion,
    marketingEmails: params.marketingEmails,
    productUpdates: params.productUpdates,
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

export async function listActiveAuthSessionsForUser(userId: string, now = Date.now()): Promise<AuthSessionRecord[]> {
  const client = getConvexClient();
  const rows = (await client.query(listActiveSessionsForUserRef, {
    serverSecret: getConvexServerSecret(),
    userId,
    now,
  })) as Array<{
    _id: string;
    userId: string;
    provider: string;
    sessionTokenHash: string;
    createdAt: number;
    updatedAt: number;
    expiresAt: number;
    revokedAt?: number;
  }>;

  return rows.map((row) => ({
    id: row._id,
    userId: row.userId,
    provider: row.provider,
    sessionTokenHash: row.sessionTokenHash,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    expiresAt: row.expiresAt,
    revokedAt: typeof row.revokedAt === "number" ? row.revokedAt : null,
  }));
}

export async function revokeAuthSessionByIdForUser(userId: string, sessionId: string) {
  const client = getConvexClient();
  await client.mutation(revokeAuthSessionByIdForUserRef, {
    serverSecret: getConvexServerSecret(),
    userId,
    sessionId,
  });
}

export async function revokeAllAuthSessionsForUser(userId: string, exceptSessionTokenHash?: string) {
  const client = getConvexClient();
  await client.mutation(revokeAllAuthSessionsForUserRef, {
    serverSecret: getConvexServerSecret(),
    userId,
    exceptSessionTokenHash,
  });
}

export async function deleteAuthAccountAndPurgeData(userId: string) {
  const client = getConvexClient();
  await client.mutation(deleteAccountAndPurgeDataRef, {
    serverSecret: getConvexServerSecret(),
    userId,
  });
}
