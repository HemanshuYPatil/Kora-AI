import { mutationGeneric, queryGeneric } from "convex/server";
import { v } from "convex/values";

const feedbackTypeValidator = v.union(
  v.literal("bug"),
  v.literal("feature_request"),
  v.literal("ux"),
  v.literal("performance"),
  v.literal("integration"),
  v.literal("general")
);

const improvementAreaValidator = v.union(
  v.literal("onboarding"),
  v.literal("tool_generation"),
  v.literal("deployment"),
  v.literal("agent_sync"),
  v.literal("dashboard"),
  v.literal("other")
);

const priorityValidator = v.union(v.literal("low"), v.literal("medium"), v.literal("high"));

const sessionStateValidator = v.union(v.literal("guest"), v.literal("authenticated"));
const sourceValidator = v.union(v.literal("landing_feedback_modal"), v.literal("chat_workspace_feedback_modal"));

function normalizeOptionalString(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function validateScore(name: string, value: number) {
  if (!Number.isInteger(value) || value < 1 || value > 5) {
    throw new Error(`${name} must be an integer between 1 and 5.`);
  }
}

function validateOptionalEmail(email: string | undefined) {
  if (!email) return;
  const normalized = email.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error("Please provide a valid email address.");
  }
}

function computePriority(rating: number, impactScore: number, urgencyScore: number): "low" | "medium" | "high" {
  const priorityScore = impactScore * 0.45 + urgencyScore * 0.35 + (6 - rating) * 0.2;

  if (priorityScore >= 4) {
    return "high";
  }

  if (priorityScore >= 2.9) {
    return "medium";
  }

  return "low";
}

export const submitFeedback = mutationGeneric({
  args: {
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    feedbackType: feedbackTypeValidator,
    improvementArea: improvementAreaValidator,
    rating: v.number(),
    impactScore: v.number(),
    urgencyScore: v.number(),
    requestedFeature: v.optional(v.string()),
    message: v.string(),
    source: sourceValidator,
    pagePath: v.optional(v.string()),
    sessionState: sessionStateValidator,
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const name = normalizeOptionalString(args.name);
    const email = normalizeOptionalString(args.email)?.toLowerCase();
    const message = args.message.trim();
    const requestedFeature = normalizeOptionalString(args.requestedFeature);
    const pagePath = normalizeOptionalString(args.pagePath);
    const userAgent = normalizeOptionalString(args.userAgent);

    validateOptionalEmail(email);
    validateScore("Rating", args.rating);
    validateScore("Impact score", args.impactScore);
    validateScore("Urgency score", args.urgencyScore);

    if (name && name.length > 100) {
      throw new Error("Name must be 100 characters or less.");
    }

    if (email && email.length > 120) {
      throw new Error("Email must be 120 characters or less.");
    }

    if (!message) {
      throw new Error("Feedback details are required.");
    }

    if (message.length < 12) {
      throw new Error("Please share a bit more detail so we can improve effectively.");
    }

    if (message.length > 2000) {
      throw new Error("Feedback message must be 2000 characters or less.");
    }

    if (requestedFeature && requestedFeature.length > 140) {
      throw new Error("Suggested feature must be 140 characters or less.");
    }

    if (
      args.source === "chat_workspace_feedback_modal" &&
      args.feedbackType === "feature_request" &&
      !requestedFeature
    ) {
      throw new Error("Please include the feature you want us to build.");
    }

    const improvementPriority = computePriority(args.rating, args.impactScore, args.urgencyScore);
    const now = Date.now();

    const id = await ctx.db.insert("feedbackEntries", {
      name,
      email,
      feedbackType: args.feedbackType,
      improvementArea: args.improvementArea,
      rating: args.rating,
      impactScore: args.impactScore,
      urgencyScore: args.urgencyScore,
      improvementPriority,
      requestedFeature,
      message,
      source: args.source,
      status: "new",
      pagePath,
      sessionState: args.sessionState,
      userAgent,
      createdAt: now,
      updatedAt: now,
    });

    return { id, improvementPriority };
  },
});

export const listImprovementBacklog = queryGeneric({
  args: {
    limit: v.optional(v.number()),
    priority: v.optional(priorityValidator),
  },
  handler: async (ctx, args) => {
    const limit = Math.max(1, Math.min(args.limit ?? 25, 100));

    if (args.priority) {
      return ctx.db
        .query("feedbackEntries")
        .withIndex("by_priority_created", (q) => q.eq("improvementPriority", args.priority!))
        .order("desc")
        .take(limit);
    }

    return ctx.db.query("feedbackEntries").withIndex("by_created_at").order("desc").take(limit);
  },
});
