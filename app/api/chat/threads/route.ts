import { NextResponse } from "next/server";
import { decryptForUser, encryptForUser, buildThreadTitleAad } from "@/lib/chat-crypto";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import { toRouteErrorResponse } from "@/lib/api-error-response";
import {
  deleteAllChatThreadsForUser,
  deleteChatThread,
  getChatThread,
  listChatThreads,
  updateChatThreadTitle,
} from "@/lib/convex-chat-store";

export const runtime = "nodejs";

function normalizeLimit(value: string | null) {
  if (!value) {
    return 40;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) {
    return 40;
  }
  return Math.min(Math.max(parsed, 1), 100);
}

function normalizeTitle(value: string) {
  const compact = value.replace(/\s+/g, " ").trim();
  return compact.length > 0 ? compact : "Untitled chat";
}

const MAX_TITLE_LENGTH = 70;

function normalizeSubmittedTitle(input: unknown) {
  if (typeof input !== "string") {
    return null;
  }

  const compact = input.replace(/\s+/g, " ").trim();
  if (!compact) {
    return null;
  }

  return compact.length > MAX_TITLE_LENGTH
    ? `${compact.slice(0, Math.max(MAX_TITLE_LENGTH - 3, 1))}...`
    : compact;
}

function normalizeThreadId(input: unknown) {
  if (typeof input !== "string") {
    return "";
  }
  return input.trim();
}

async function parseJsonBody(request: Request) {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const limit = normalizeLimit(searchParams.get("limit"));

    const threads = await listChatThreads(authUser.userId, limit);
    const aad = buildThreadTitleAad(authUser.userId);

    const payload = threads.map((thread) => {
      let title = "Untitled chat";
      try {
        title = normalizeTitle(decryptForUser(authUser.userId, thread.titleCiphertext, aad));
      } catch {
        title = "Untitled chat";
      }

      return {
        id: thread.id,
        title,
        createdAt: thread.createdAt,
        updatedAt: thread.updatedAt,
        lastMessageAt: thread.lastMessageAt,
      };
    });

    return NextResponse.json({ threads: payload }, { status: 200 });
  } catch (error) {
    console.error("GET /api/chat/threads failed", error);
    return toRouteErrorResponse(error, "Failed to load chats.");
  }
}

export async function PATCH(request: Request) {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const payload = await parseJsonBody(request);
    if (!payload) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const threadId = normalizeThreadId(payload.threadId);
    if (!threadId) {
      return NextResponse.json({ error: "threadId is required." }, { status: 400 });
    }

    const nextTitle = normalizeSubmittedTitle(payload.title);
    if (!nextTitle) {
      return NextResponse.json({ error: "title is required." }, { status: 400 });
    }

    const thread = await getChatThread(authUser.userId, threadId);
    if (!thread) {
      return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    }

    const aad = buildThreadTitleAad(authUser.userId);
    const titleCiphertext = encryptForUser(authUser.userId, nextTitle, aad);
    const updated = await updateChatThreadTitle({
      userId: authUser.userId,
      threadId,
      titleCiphertext,
      updatedAt: Date.now(),
    });

    return NextResponse.json(
      {
        thread: {
          id: thread.id,
          title: nextTitle,
          createdAt: thread.createdAt,
          updatedAt: updated.updatedAt,
          lastMessageAt: thread.lastMessageAt,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("PATCH /api/chat/threads failed", error);
    return toRouteErrorResponse(error, "Failed to rename chat.");
  }
}

export async function DELETE(request: Request) {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const payload = await parseJsonBody(request);
    if (payload?.all === true) {
      const deleted = await deleteAllChatThreadsForUser(authUser.userId);
      return NextResponse.json({ ok: true, ...deleted }, { status: 200 });
    }

    if (!payload) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const threadId = normalizeThreadId(payload.threadId);
    if (!threadId) {
      return NextResponse.json({ error: "threadId is required." }, { status: 400 });
    }

    const thread = await getChatThread(authUser.userId, threadId);
    if (!thread) {
      return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    }

    await deleteChatThread({
      userId: authUser.userId,
      threadId,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("DELETE /api/chat/threads failed", error);
    return toRouteErrorResponse(error, "Failed to delete chat.");
  }
}
