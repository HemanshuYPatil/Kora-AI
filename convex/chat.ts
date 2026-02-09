import { mutationGeneric, queryGeneric } from "convex/server";
import { v } from "convex/values";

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

export const createThread = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    titleCiphertext: v.string(),
    createdAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const now = args.createdAt ?? Date.now();

    const threadId = await ctx.db.insert("chatThreads", {
      userId: args.userId,
      titleCiphertext: args.titleCiphertext,
      createdAt: now,
      updatedAt: now,
      lastMessageAt: now,
    });

    return { threadId };
  },
});

export const listThreadsForUser = queryGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const limit = Math.min(Math.max(args.limit ?? 50, 1), 100);

    const rows = await ctx.db
      .query("chatThreads")
      .withIndex("by_user_updated", (q) => q.eq("userId", args.userId))
      .order("desc")
      .take(limit);

    return rows;
  },
});

export const getThreadForUser = queryGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    threadId: v.id("chatThreads"),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const thread = await ctx.db.get(args.threadId);
    if (!thread || thread.userId !== args.userId) {
      return null;
    }

    return thread;
  },
});

export const listMessagesForThread = queryGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    threadId: v.id("chatThreads"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);
    const thread = await ctx.db.get(args.threadId);
    if (!thread || thread.userId !== args.userId) {
      throw new Error("Unauthorized.");
    }

    const limit = Math.min(Math.max(args.limit ?? 80, 1), 200);

    const rows = await ctx.db
      .query("chatMessages")
      .withIndex("by_thread_created", (q) => q.eq("threadId", args.threadId))
      .order("desc")
      .take(limit);

    return rows.reverse();
  },
});

export const appendMessage = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    threadId: v.id("chatThreads"),
    role: v.union(v.literal("user"), v.literal("assistant"), v.literal("system")),
    ciphertext: v.string(),
    createdAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);
    const thread = await ctx.db.get(args.threadId);
    if (!thread || thread.userId !== args.userId) {
      throw new Error("Unauthorized.");
    }

    const createdAt = args.createdAt ?? Date.now();

    const messageId = await ctx.db.insert("chatMessages", {
      threadId: args.threadId,
      userId: args.userId,
      role: args.role,
      ciphertext: args.ciphertext,
      createdAt,
    });

    await ctx.db.patch(args.threadId, {
      updatedAt: createdAt,
      lastMessageAt: createdAt,
    });

    return { messageId, createdAt };
  },
});

export const updateThreadTitle = mutationGeneric({
  args: {
    serverSecret: v.string(),
    userId: v.id("authUsers"),
    threadId: v.id("chatThreads"),
    titleCiphertext: v.string(),
    updatedAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertServerAccess(args.serverSecret);

    const thread = await ctx.db.get(args.threadId);
    if (!thread || thread.userId !== args.userId) {
      throw new Error("Unauthorized.");
    }

    const updatedAt = args.updatedAt ?? Date.now();
    await ctx.db.patch(args.threadId, {
      titleCiphertext: args.titleCiphertext,
      updatedAt,
    });

    return { updatedAt };
  },
});
