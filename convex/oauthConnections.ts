import { mutationGeneric, queryGeneric } from "convex/server";
import { v } from "convex/values";

const providerIdValidator = v.literal("gmail");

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

function normalizeScope(scope: string | undefined) {
  if (!scope) {
    return undefined;
  }
  const normalized = scope
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (normalized.length === 0) {
    return undefined;
  }
  return Array.from(new Set(normalized)).sort().join(" ");
}

export const getUserOauthConnectionByProvider = queryGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    providerId: providerIdValidator,
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    return await ctx.db
      .query("userOauthConnections")
      .withIndex("by_user_provider", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("providerId"), args.providerId))
      .first();
  },
});

export const upsertUserOauthConnection = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    providerId: providerIdValidator,
    providerAccountId: v.string(),
    email: v.string(),
    scope: v.optional(v.string()),
    accessTokenCiphertext: v.string(),
    refreshTokenCiphertext: v.optional(v.union(v.string(), v.null())),
    tokenType: v.optional(v.string()),
    accessTokenExpiresAt: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const now = Date.now();
    const normalizedEmail = args.email.trim().toLowerCase();
    if (!normalizedEmail) {
      throw new Error("Email is required.");
    }

    const providerAccountId = args.providerAccountId.trim();
    if (!providerAccountId) {
      throw new Error("providerAccountId is required.");
    }

    const scope = normalizeScope(args.scope);
    const tokenType = args.tokenType?.trim() || undefined;
    const accessTokenExpiresAt =
      typeof args.accessTokenExpiresAt === "number" ? Math.floor(args.accessTokenExpiresAt) : undefined;
    const refreshTokenCiphertext =
      args.refreshTokenCiphertext === null
        ? undefined
        : typeof args.refreshTokenCiphertext === "string"
          ? args.refreshTokenCiphertext
          : undefined;

    const accountOwner = await ctx.db
      .query("userOauthConnections")
      .withIndex("by_provider_account", (q) => q.eq("providerId", args.providerId))
      .filter((q) => q.eq(q.field("providerAccountId"), providerAccountId))
      .first();
    if (accountOwner && accountOwner.userId !== args.userId) {
      throw new Error("This Gmail account is already connected to another user.");
    }

    const existing = await ctx.db
      .query("userOauthConnections")
      .withIndex("by_user_provider", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("providerId"), args.providerId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        providerAccountId,
        email: normalizedEmail,
        scope,
        accessTokenCiphertext: args.accessTokenCiphertext,
        ...(args.refreshTokenCiphertext === null
          ? { refreshTokenCiphertext: undefined }
          : typeof refreshTokenCiphertext === "string"
            ? { refreshTokenCiphertext }
            : {}),
        tokenType,
        accessTokenExpiresAt,
        updatedAt: now,
      });
      return { id: existing._id, created: false as const };
    }

    const id = await ctx.db.insert("userOauthConnections", {
      userId: args.userId,
      providerId: args.providerId,
      providerAccountId,
      email: normalizedEmail,
      scope,
      accessTokenCiphertext: args.accessTokenCiphertext,
      ...(typeof refreshTokenCiphertext === "string" ? { refreshTokenCiphertext } : {}),
      tokenType,
      accessTokenExpiresAt,
      createdAt: now,
      updatedAt: now,
    });

    return { id, created: true as const };
  },
});

export const clearUserOauthConnection = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    providerId: providerIdValidator,
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const existing = await ctx.db
      .query("userOauthConnections")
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
