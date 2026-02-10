import { NextResponse } from "next/server";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import { createChatThreadShare, getChatThread } from "@/lib/convex-chat-store";
import {
  generateShareToken,
  hashShareToken,
  isShareExpirationOption,
  toShareExpiresAt,
  type ShareExpirationOption,
} from "@/lib/chat-share";

export const runtime = "nodejs";

type ShareRequestPayload = {
  threadId?: unknown;
  expiration?: unknown;
};

function normalizeThreadId(input: unknown) {
  if (typeof input !== "string") {
    return "";
  }
  return input.trim();
}

async function parsePayload(request: Request): Promise<ShareRequestPayload | null> {
  try {
    return (await request.json()) as ShareRequestPayload;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const payload = await parsePayload(request);
    if (!payload) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const threadId = normalizeThreadId(payload.threadId);
    if (!threadId) {
      return NextResponse.json({ error: "threadId is required." }, { status: 400 });
    }

    const expirationInput = payload.expiration;
    if (!isShareExpirationOption(expirationInput)) {
      return NextResponse.json({ error: "Invalid expiration option." }, { status: 400 });
    }
    const expiration = expirationInput as ShareExpirationOption;

    const thread = await getChatThread(authUser.userId, threadId);
    if (!thread) {
      return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    }

    const token = generateShareToken();
    const tokenHash = hashShareToken(token);
    const now = Date.now();
    const expiresAt = toShareExpiresAt(expiration, now);

    await createChatThreadShare({
      userId: authUser.userId,
      threadId,
      tokenHash,
      expiresAt,
      createdAt: now,
    });

    const origin = new URL(request.url).origin;
    const shareUrl = `${origin}/share/${token}`;

    return NextResponse.json(
      {
        shareUrl,
        expiresAt,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/chat/shares failed", error);
    return NextResponse.json({ error: "Failed to create share link." }, { status: 500 });
  }
}
