import { NextResponse } from "next/server";
import { decryptForUser, buildThreadTitleAad } from "@/lib/chat-crypto";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import { listChatThreads } from "@/lib/convex-chat-store";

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
    return NextResponse.json({ error: "Failed to load chats." }, { status: 500 });
  }
}
