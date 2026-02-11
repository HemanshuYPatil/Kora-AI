import { mutationGeneric, queryGeneric } from "convex/server";
import { v } from "convex/values";

const providerIdValidator = v.union(
  v.literal("free-model"),
  v.literal("openai"),
  v.literal("claude"),
  v.literal("openrouter"),
  v.literal("gemini")
);

function getServerSecret() {
  const serverSecret = process.env.CONVEX_SERVER_MUTATION_SECRET;
  if (!serverSecret) {
    throw new Error("CONVEX_SERVER_MUTATION_SECRET is not configured.");
  }
  return serverSecret;
}

function assertServerAccess(secret: string) {
  if (secret !== getServerSecret()) {
    throw new Error("Unauthorized.");
  }
}

function normalizeSha256Digest(input: string) {
  const normalized = input.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalized)) {
    throw new Error("Invalid API key hash format.");
  }
  return normalized;
}

export const listUserApiProviderKeys = queryGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    return ctx.db
      .query("userApiProviderKeys")
      .withIndex("by_user_updated", (q) => q.eq("userId", args.userId))
      .order("desc")
      .collect();
  },
});

export const upsertUserApiProviderKey = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    providerId: providerIdValidator,
    apiKeySha256: v.string(),
    apiKeyExpiresAt: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const now = Date.now();
    const apiKeySha256 = normalizeSha256Digest(args.apiKeySha256);
    const apiKeyExpiresAt = typeof args.apiKeyExpiresAt === "number" ? args.apiKeyExpiresAt : undefined;

    const existing = await ctx.db
      .query("userApiProviderKeys")
      .withIndex("by_user_provider", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("providerId"), args.providerId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        apiKeySha256,
        apiKeyExpiresAt,
        updatedAt: now,
      });
      return { id: existing._id, created: false as const };
    }

    const id = await ctx.db.insert("userApiProviderKeys", {
      userId: args.userId,
      providerId: args.providerId,
      apiKeySha256,
      ...(typeof apiKeyExpiresAt === "number" ? { apiKeyExpiresAt } : {}),
      createdAt: now,
      updatedAt: now,
    });
    return { id, created: true as const };
  },
});

export const clearUserApiProviderKey = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    providerId: providerIdValidator,
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const existing = await ctx.db
      .query("userApiProviderKeys")
      .withIndex("by_user_provider", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("providerId"), args.providerId))
      .first();

    if (!existing) {
      return { cleared: false as const };
    }

    await ctx.db.delete(existing._id);
    return { cleared: true as const };
  },
});
