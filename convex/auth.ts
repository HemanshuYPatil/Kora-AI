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

    return {
      id: user._id,
      email: user.email,
      passwordHash: user.passwordHash,
      name: user.name,
      image: user.image,
      provider: user.provider,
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

    await ctx.db.patch(args.userId, {
      lastLoginAt: now,
      updatedAt: now,
    });

    return { ok: true };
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
      await ctx.db.patch(byProvider._id, {
        email,
        name: args.name ?? byProvider.name,
        image: args.image ?? byProvider.image,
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
      await ctx.db.patch(byEmail._id, {
        provider: args.provider,
        providerAccountId: args.providerAccountId,
        name: args.name ?? byEmail.name,
        image: args.image ?? byEmail.image,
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
