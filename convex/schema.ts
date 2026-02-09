import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  waitlistEntries: defineTable({
    email: v.string(),
    mode: v.union(v.literal("login"), v.literal("signup")),
    source: v.literal("auth_modal"),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_email", ["email"]),
  authUsers: defineTable({
    email: v.string(),
    passwordHash: v.optional(v.string()),
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    provider: v.union(v.literal("credentials"), v.literal("github")),
    providerAccountId: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    lastLoginAt: v.optional(v.number()),
    emailVerified: v.optional(v.number()),
  })
    .index("by_email", ["email"])
    .index("by_provider_account", ["provider", "providerAccountId"]),
  authSessions: defineTable({
    userId: v.id("authUsers"),
    sessionTokenHash: v.string(),
    provider: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    expiresAt: v.number(),
    revokedAt: v.optional(v.number()),
  })
    .index("by_session_token_hash", ["sessionTokenHash"])
    .index("by_user_id", ["userId"]),
  chatThreads: defineTable({
    userId: v.id("authUsers"),
    titleCiphertext: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    lastMessageAt: v.number(),
  }).index("by_user_updated", ["userId", "updatedAt"]),
  chatMessages: defineTable({
    threadId: v.id("chatThreads"),
    userId: v.id("authUsers"),
    role: v.union(v.literal("user"), v.literal("assistant"), v.literal("system")),
    ciphertext: v.string(),
    createdAt: v.number(),
  })
    .index("by_thread_created", ["threadId", "createdAt"])
    .index("by_user_created", ["userId", "createdAt"]),
});
