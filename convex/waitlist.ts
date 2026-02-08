import { mutationGeneric } from "convex/server";
import { v } from "convex/values";

export const upsertInterest = mutationGeneric({
  args: {
    email: v.string(),
    mode: v.union(v.literal("login"), v.literal("signup")),
    source: v.literal("auth_modal"),
  },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();

    if (!email) {
      throw new Error("Email is required.");
    }

    const existing = await ctx.db
      .query("waitlistEntries")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        mode: args.mode,
        source: args.source,
        updatedAt: now,
      });
      return { id: existing._id, created: false };
    }

    const id = await ctx.db.insert("waitlistEntries", {
      email,
      mode: args.mode,
      source: args.source,
      createdAt: now,
      updatedAt: now,
    });

    return { id, created: true };
  },
});
