import "server-only";

import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import type { OauthProviderId } from "@/lib/oauth-connections";

const getUserOauthConnectionByProviderRef = makeFunctionReference<"query">(
  "oauthConnections:getUserOauthConnectionByProvider"
);
const upsertUserOauthConnectionRef = makeFunctionReference<"mutation">(
  "oauthConnections:upsertUserOauthConnection"
);
const clearUserOauthConnectionRef = makeFunctionReference<"mutation">(
  "oauthConnections:clearUserOauthConnection"
);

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

export type UserOauthConnectionRecord = {
  id: string;
  userId: string;
  providerId: OauthProviderId;
  providerAccountId: string;
  email: string;
  scope: string;
  accessTokenCiphertext: string;
  refreshTokenCiphertext: string | null;
  tokenType: string | null;
  accessTokenExpiresAt: number | null;
  createdAt: number;
  updatedAt: number;
};

function mapConnection(
  row: {
    _id: string;
    userId: string;
    providerId: OauthProviderId;
    providerAccountId: string;
    email: string;
    scope?: string;
    accessTokenCiphertext: string;
    refreshTokenCiphertext?: string;
    tokenType?: string;
    accessTokenExpiresAt?: number;
    createdAt: number;
    updatedAt: number;
  } | null
): UserOauthConnectionRecord | null {
  if (!row) {
    return null;
  }
  return {
    id: row._id,
    userId: row.userId,
    providerId: row.providerId,
    providerAccountId: row.providerAccountId,
    email: row.email,
    scope: row.scope ?? "",
    accessTokenCiphertext: row.accessTokenCiphertext,
    refreshTokenCiphertext:
      typeof row.refreshTokenCiphertext === "string" ? row.refreshTokenCiphertext : null,
    tokenType: typeof row.tokenType === "string" ? row.tokenType : null,
    accessTokenExpiresAt:
      typeof row.accessTokenExpiresAt === "number" ? row.accessTokenExpiresAt : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getUserOauthConnectionByProvider(
  userId: string,
  providerId: OauthProviderId
) {
  const client = getConvexClient();
  const row = (await client.query(getUserOauthConnectionByProviderRef, {
    serverSecret: getServerSecret(),
    userId,
    providerId,
  })) as
    | {
        _id: string;
        userId: string;
        providerId: OauthProviderId;
        providerAccountId: string;
        email: string;
        scope?: string;
        accessTokenCiphertext: string;
        refreshTokenCiphertext?: string;
        tokenType?: string;
        accessTokenExpiresAt?: number;
        createdAt: number;
        updatedAt: number;
      }
    | null;

  return mapConnection(row);
}

export async function upsertUserOauthConnection(params: {
  userId: string;
  providerId: OauthProviderId;
  providerAccountId: string;
  email: string;
  scope?: string;
  accessTokenCiphertext: string;
  refreshTokenCiphertext?: string;
  tokenType?: string;
  accessTokenExpiresAt?: number | null;
}) {
  const client = getConvexClient();
  await client.mutation(upsertUserOauthConnectionRef, {
    serverSecret: getServerSecret(),
    userId: params.userId,
    providerId: params.providerId,
    providerAccountId: params.providerAccountId,
    email: params.email,
    scope: params.scope,
    accessTokenCiphertext: params.accessTokenCiphertext,
    refreshTokenCiphertext: params.refreshTokenCiphertext,
    tokenType: params.tokenType,
    accessTokenExpiresAt: params.accessTokenExpiresAt,
  });
}

export async function clearUserOauthConnection(params: {
  userId: string;
  providerId: OauthProviderId;
}) {
  const client = getConvexClient();
  await client.mutation(clearUserOauthConnectionRef, {
    serverSecret: getServerSecret(),
    userId: params.userId,
    providerId: params.providerId,
  });
}
