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
  feedbackEntries: defineTable({
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    feedbackType: v.union(
      v.literal("bug"),
      v.literal("feature_request"),
      v.literal("ux"),
      v.literal("performance"),
      v.literal("integration"),
      v.literal("general")
    ),
    improvementArea: v.union(
      v.literal("onboarding"),
      v.literal("tool_generation"),
      v.literal("deployment"),
      v.literal("agent_sync"),
      v.literal("dashboard"),
      v.literal("other")
    ),
    rating: v.number(),
    impactScore: v.number(),
    urgencyScore: v.number(),
    improvementPriority: v.union(v.literal("low"), v.literal("medium"), v.literal("high")),
    requestedFeature: v.optional(v.string()),
    message: v.string(),
    source: v.union(v.literal("landing_feedback_modal"), v.literal("chat_workspace_feedback_modal")),
    status: v.union(v.literal("new"), v.literal("reviewed"), v.literal("planned"), v.literal("closed")),
    pagePath: v.optional(v.string()),
    sessionState: v.union(v.literal("guest"), v.literal("authenticated")),
    userAgent: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_created_at", ["createdAt"])
    .index("by_priority_created", ["improvementPriority", "createdAt"]),
  authUsers: defineTable({
    email: v.string(),
    passwordHash: v.optional(v.string()),
    name: v.optional(v.string()),
    preferredName: v.optional(v.string()),
    workFunction: v.optional(v.string()),
    responsePreference: v.optional(v.string()),
    notifyOnCompletion: v.optional(v.boolean()),
    marketingEmails: v.optional(v.boolean()),
    productUpdates: v.optional(v.boolean()),
    image: v.optional(v.string()),
    provider: v.union(v.literal("credentials"), v.literal("github")),
    providerAccountId: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    lastLoginAt: v.optional(v.number()),
    emailVerified: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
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
  userApiProviderKeys: defineTable({
    userId: v.id("authUsers"),
    providerId: v.union(
      v.literal("free-model"),
      v.literal("openai"),
      v.literal("claude"),
      v.literal("openrouter"),
      v.literal("gemini")
    ),
    apiKeySha256: v.string(),
    apiKeyExpiresAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user_provider", ["userId", "providerId"])
    .index("by_user_updated", ["userId", "updatedAt"]),
  userOauthConnections: defineTable({
    userId: v.id("authUsers"),
    providerId: v.literal("gmail"),
    providerAccountId: v.string(),
    email: v.string(),
    scope: v.optional(v.string()),
    accessTokenCiphertext: v.string(),
    refreshTokenCiphertext: v.optional(v.string()),
    tokenType: v.optional(v.string()),
    accessTokenExpiresAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user_provider", ["userId", "providerId"])
    .index("by_provider_account", ["providerId", "providerAccountId"])
    .index("by_user_updated", ["userId", "updatedAt"]),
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
  chatThreadShares: defineTable({
    userId: v.id("authUsers"),
    threadId: v.id("chatThreads"),
    tokenHash: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    expiresAt: v.optional(v.number()),
    revokedAt: v.optional(v.number()),
  })
    .index("by_token_hash", ["tokenHash"])
    .index("by_thread_created", ["threadId", "createdAt"])
    .index("by_user_created", ["userId", "createdAt"]),
});
