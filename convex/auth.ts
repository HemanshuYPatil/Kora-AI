import { mutationGeneric, queryGeneric } from "convex/server";
import { v } from "convex/values";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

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

export const getUserByEmailForAuth = queryGeneric({
  args: {
    serverSecret: v.string(),
    email: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);
    const email = normalizeEmail(args.email);

    const user = await ctx.db
      .query("authUsers")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();

    if (!user) {
      return null;
    }
    if (typeof user.deletedAt === "number") {
      return null;
    }

    return {
      id: user._id,
      email: user.email,
      passwordHash: user.passwordHash,
      name: user.name,
      preferredName: user.preferredName,
      workFunction: user.workFunction,
      responsePreference: user.responsePreference,
      notifyOnCompletion: user.notifyOnCompletion,
      marketingEmails: user.marketingEmails,
      productUpdates: user.productUpdates,
      image: user.image,
      provider: user.provider,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      lastLoginAt: user.lastLoginAt,
    };
  },
});

export const getUserByIdForAccount = queryGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const user = await ctx.db.get(args.userId);
    if (!user || typeof user.deletedAt === "number") {
      return null;
    }

    return {
      id: user._id,
      email: user.email,
      name: user.name,
      preferredName: user.preferredName,
      workFunction: user.workFunction,
      responsePreference: user.responsePreference,
      notifyOnCompletion: user.notifyOnCompletion,
      marketingEmails: user.marketingEmails,
      productUpdates: user.productUpdates,
      image: user.image,
      provider: user.provider,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      lastLoginAt: user.lastLoginAt,
    };
  },
});

export const createCredentialsUser = mutationGeneric({
  args: {
    serverSecret: v.string(),
    email: v.string(),
    passwordHash: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);
    const email = normalizeEmail(args.email);
    const now = Date.now();

    const existing = await ctx.db
      .query("authUsers")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();

    if (existing) {
      return { created: false as const, userId: existing._id };
    }

    const userId = await ctx.db.insert("authUsers", {
      email,
      passwordHash: args.passwordHash,
      provider: "credentials",
      name: email.split("@")[0] || "user",
      preferredName: email.split("@")[0] || "user",
      notifyOnCompletion: false,
      marketingEmails: true,
      productUpdates: true,
      createdAt: now,
      updatedAt: now,
    });

    return { created: true as const, userId };
  },
});

export const markCredentialsLogin = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);
    const now = Date.now();
    const user = await ctx.db.get(args.userId);
    if (!user || typeof user.deletedAt === "number") {
      throw new Error("Unauthorized.");
    }

    await ctx.db.patch(args.userId, {
      lastLoginAt: now,
      updatedAt: now,
    });

    return { ok: true };
  },
});

export const updateUserProfile = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    name: v.string(),
    preferredName: v.string(),
    workFunction: v.optional(v.string()),
    responsePreference: v.optional(v.string()),
    notifyOnCompletion: v.boolean(),
    marketingEmails: v.boolean(),
    productUpdates: v.boolean(),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const user = await ctx.db.get(args.userId);
    if (!user || typeof user.deletedAt === "number") {
      throw new Error("Unauthorized.");
    }

    const normalizedName = args.name.trim();
    if (!normalizedName) {
      throw new Error("Name is required.");
    }
    const normalizedPreferredName = args.preferredName.trim();
    if (!normalizedPreferredName) {
      throw new Error("Preferred name is required.");
    }

    const now = Date.now();
    await ctx.db.patch(args.userId, {
      name: normalizedName,
      preferredName: normalizedPreferredName,
      workFunction: args.workFunction?.trim() || undefined,
      responsePreference: args.responsePreference?.trim() || undefined,
      notifyOnCompletion: args.notifyOnCompletion,
      marketingEmails: args.marketingEmails,
      productUpdates: args.productUpdates,
      updatedAt: now,
    });

    return {
      updatedAt: now,
      name: normalizedName,
      preferredName: normalizedPreferredName,
      workFunction: args.workFunction?.trim() || undefined,
      responsePreference: args.responsePreference?.trim() || undefined,
      notifyOnCompletion: args.notifyOnCompletion,
      marketingEmails: args.marketingEmails,
      productUpdates: args.productUpdates,
    };
  },
});

export const upsertOAuthUser = mutationGeneric({
  args: {
    serverSecret: v.string(),
    provider: v.union(v.literal("github")),
    providerAccountId: v.string(),
    email: v.string(),
    name: v.optional(v.string()),
    image: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);
    const email = normalizeEmail(args.email);
    const now = Date.now();

    const byProvider = await ctx.db
      .query("authUsers")
      .withIndex("by_provider_account", (q) => q.eq("provider", args.provider))
      .filter((q) => q.eq(q.field("providerAccountId"), args.providerAccountId))
      .first();

    if (byProvider) {
      if (typeof byProvider.deletedAt === "number") {
        throw new Error("Account deleted.");
      }
      await ctx.db.patch(byProvider._id, {
        email,
        name: args.name ?? byProvider.name,
        preferredName: byProvider.preferredName ?? args.name ?? byProvider.name,
        image: args.image ?? byProvider.image,
        notifyOnCompletion: byProvider.notifyOnCompletion ?? false,
        marketingEmails: byProvider.marketingEmails ?? true,
        productUpdates: byProvider.productUpdates ?? true,
        lastLoginAt: now,
        updatedAt: now,
      });

      return { userId: byProvider._id, email };
    }

    const byEmail = await ctx.db
      .query("authUsers")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();

    if (byEmail) {
      if (typeof byEmail.deletedAt === "number") {
        throw new Error("Account deleted.");
      }
      await ctx.db.patch(byEmail._id, {
        provider: args.provider,
        providerAccountId: args.providerAccountId,
        name: args.name ?? byEmail.name,
        preferredName: byEmail.preferredName ?? args.name ?? byEmail.name,
        image: args.image ?? byEmail.image,
        notifyOnCompletion: byEmail.notifyOnCompletion ?? false,
        marketingEmails: byEmail.marketingEmails ?? true,
        productUpdates: byEmail.productUpdates ?? true,
        lastLoginAt: now,
        updatedAt: now,
      });

      return { userId: byEmail._id, email };
    }

    const userId = await ctx.db.insert("authUsers", {
      email,
      provider: args.provider,
      providerAccountId: args.providerAccountId,
      name: args.name,
      preferredName: args.name,
      notifyOnCompletion: false,
      marketingEmails: true,
      productUpdates: true,
      image: args.image,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    });

    return { userId, email };
  },
});

export const upsertAuthSession = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    sessionTokenHash: v.string(),
    provider: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);
    const now = Date.now();
    const user = await ctx.db.get(args.userId);
    if (!user || typeof user.deletedAt === "number") {
      throw new Error("Unauthorized.");
    }

    const existing = await ctx.db
      .query("authSessions")
      .withIndex("by_session_token_hash", (q) => q.eq("sessionTokenHash", args.sessionTokenHash))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        userId: args.userId,
        provider: args.provider,
        expiresAt: args.expiresAt,
        revokedAt: undefined,
        updatedAt: now,
      });

      return { id: existing._id, created: false as const };
    }

    const id = await ctx.db.insert("authSessions", {
      userId: args.userId,
      sessionTokenHash: args.sessionTokenHash,
      provider: args.provider,
      createdAt: now,
      updatedAt: now,
      expiresAt: args.expiresAt,
    });

    return { id, created: true as const };
  },
});

export const revokeAuthSession = mutationGeneric({
  args: {
    serverSecret: v.string(),
    sessionTokenHash: v.string(),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const existing = await ctx.db
      .query("authSessions")
      .withIndex("by_session_token_hash", (q) => q.eq("sessionTokenHash", args.sessionTokenHash))
      .first();

    if (!existing) {
      return { revoked: false as const };
    }

    await ctx.db.patch(existing._id, {
      revokedAt: Date.now(),
      updatedAt: Date.now(),
    });

    return { revoked: true as const };
  },
});

export const listActiveSessionsForUser = queryGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    now: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);
    const now = args.now ?? Date.now();

    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("by_user_id", (q) => q.eq("userId", args.userId))
      .collect();

    return sessions
      .filter((session) => {
        if (typeof session.revokedAt === "number") {
          return false;
        }
        return session.expiresAt > now;
      })
      .sort((left, right) => right.updatedAt - left.updatedAt);
  },
});

export const revokeAuthSessionByIdForUser = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    sessionId: v.id("authSessions"),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const session = await ctx.db.get(args.sessionId);
    if (!session || session.userId !== args.userId) {
      throw new Error("Unauthorized.");
    }

    if (typeof session.revokedAt === "number") {
      return { revoked: false as const };
    }

    const now = Date.now();
    await ctx.db.patch(args.sessionId, {
      revokedAt: now,
      updatedAt: now,
    });

    return { revoked: true as const };
  },
});

export const revokeAllAuthSessionsForUser = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    exceptSessionTokenHash: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);
    const now = Date.now();

    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("by_user_id", (q) => q.eq("userId", args.userId))
      .collect();

    let revokedCount = 0;
    for (const session of sessions) {
      if (
        args.exceptSessionTokenHash &&
        session.sessionTokenHash === args.exceptSessionTokenHash
      ) {
        continue;
      }
      if (typeof session.revokedAt === "number") {
        continue;
      }

      await ctx.db.patch(session._id, {
        revokedAt: now,
        updatedAt: now,
      });
      revokedCount += 1;
    }

    return { revokedCount };
  },
});

export const deleteAccountAndPurgeData = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const user = await ctx.db.get(args.userId);
    if (!user) {
      throw new Error("Unauthorized.");
    }
    if (typeof user.deletedAt === "number") {
      return { deleted: false as const };
    }

    const now = Date.now();

    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("by_user_id", (q) => q.eq("userId", args.userId))
      .collect();
    for (const session of sessions) {
      if (typeof session.revokedAt === "number") {
        continue;
      }
      await ctx.db.patch(session._id, {
        revokedAt: now,
        updatedAt: now,
      });
    }

    const apiKeys = await ctx.db
      .query("userApiProviderKeys")
      .withIndex("by_user_updated", (q) => q.eq("userId", args.userId))
      .collect();
    for (const apiKey of apiKeys) {
      await ctx.db.delete(apiKey._id);
    }

    const oauthConnections = await ctx.db
      .query("userOauthConnections")
      .withIndex("by_user_updated", (q) => q.eq("userId", args.userId))
      .collect();
    for (const oauthConnection of oauthConnections) {
      await ctx.db.delete(oauthConnection._id);
    }

    const shares = await ctx.db
      .query("chatThreadShares")
      .withIndex("by_user_created", (q) => q.eq("userId", args.userId))
      .collect();
    for (const share of shares) {
      await ctx.db.delete(share._id);
    }

    const messages = await ctx.db
      .query("chatMessages")
      .withIndex("by_user_created", (q) => q.eq("userId", args.userId))
      .collect();
    for (const message of messages) {
      await ctx.db.delete(message._id);
    }

    const threads = await ctx.db
      .query("chatThreads")
      .withIndex("by_user_updated", (q) => q.eq("userId", args.userId))
      .collect();
    for (const thread of threads) {
      await ctx.db.delete(thread._id);
    }

    await ctx.db.patch(args.userId, {
      name: "Deleted user",
      preferredName: undefined,
      workFunction: undefined,
      responsePreference: undefined,
      notifyOnCompletion: undefined,
      marketingEmails: undefined,
      productUpdates: undefined,
      image: undefined,
      passwordHash: undefined,
      providerAccountId: undefined,
      lastLoginAt: undefined,
      deletedAt: now,
      updatedAt: now,
    });

    return { deleted: true as const };
  },
});
