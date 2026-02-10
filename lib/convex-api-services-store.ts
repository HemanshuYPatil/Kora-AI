import "server-only";

import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import type { ApiProviderId } from "@/lib/api-services";

const listUserApiProviderKeysRef = makeFunctionReference<"query">("apiServices:listUserApiProviderKeys");
const upsertUserApiProviderKeyRef = makeFunctionReference<"mutation">("apiServices:upsertUserApiProviderKey");
const clearUserApiProviderKeyRef = makeFunctionReference<"mutation">("apiServices:clearUserApiProviderKey");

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

function getServerSecret() {
  return requireEnv("CONVEX_SERVER_MUTATION_SECRET");
}

export type UserApiProviderKeyRecord = {
  id: string;
  providerId: ApiProviderId;
  apiKeySha256: string;
  apiKeyExpiresAt: number | null;
  createdAt: number;
  updatedAt: number;
};

function mapUserApiProviderKey(
  row: {
    _id: string;
    providerId: ApiProviderId;
    apiKeySha256: string;
    apiKeyExpiresAt?: number;
    createdAt: number;
    updatedAt: number;
  }
): UserApiProviderKeyRecord {
  return {
    id: row._id,
    providerId: row.providerId,
    apiKeySha256: row.apiKeySha256,
    apiKeyExpiresAt: typeof row.apiKeyExpiresAt === "number" ? row.apiKeyExpiresAt : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listUserApiProviderKeys(userId: string) {
  const client = getConvexClient();
  const rows = (await client.query(listUserApiProviderKeysRef, {
    serverSecret: getServerSecret(),
    userId,
  })) as Array<{
    _id: string;
    providerId: ApiProviderId;
    apiKeySha256: string;
    apiKeyExpiresAt?: number;
    createdAt: number;
    updatedAt: number;
  }>;
  return rows.map(mapUserApiProviderKey);
}

export async function upsertUserApiProviderKey(params: {
  userId: string;
  providerId: ApiProviderId;
  apiKeySha256: string;
  apiKeyExpiresAt: number | null;
}) {
  const client = getConvexClient();
  await client.mutation(upsertUserApiProviderKeyRef, {
    serverSecret: getServerSecret(),
    userId: params.userId,
    providerId: params.providerId,
    apiKeySha256: params.apiKeySha256,
    apiKeyExpiresAt: params.apiKeyExpiresAt,
  });
}

export async function clearUserApiProviderKey(params: { userId: string; providerId: ApiProviderId }) {
  const client = getConvexClient();
  await client.mutation(clearUserApiProviderKeyRef, {
    serverSecret: getServerSecret(),
    userId: params.userId,
    providerId: params.providerId,
  });
}
