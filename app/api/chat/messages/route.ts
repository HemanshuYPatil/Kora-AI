import { NextResponse } from "next/server";
import { buildMessageAad, decryptForUser } from "@/lib/chat-crypto";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import { getChatThread, listChatMessages } from "@/lib/convex-chat-store";

export const runtime = "nodejs";

function normalizeLimit(value: string | null) {
  if (!value) {
    return 120;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) {
    return 120;
  }
  return Math.min(Math.max(parsed, 1), 200);
}

export async function GET(request: Request) {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const threadId = searchParams.get("threadId");

    if (!threadId) {
      return NextResponse.json({ error: "threadId is required." }, { status: 400 });
    }

    const thread = await getChatThread(authUser.userId, threadId);
    if (!thread) {
      return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    }

    const rows = await listChatMessages(
      authUser.userId,
      threadId,
      normalizeLimit(searchParams.get("limit"))
    );

    const messages = rows
      .map((message) => {
        try {
          return {
            id: message.id,
            role: message.role,
            content: decryptForUser(
              authUser.userId,
              message.ciphertext,
              buildMessageAad(threadId, message.role)
            ),
            createdAt: message.createdAt,
          };
        } catch {
          return null;
        }
      })
      .filter((value): value is NonNullable<typeof value> => value !== null);

    return NextResponse.json(
      {
        thread: {
          id: thread.id,
          createdAt: thread.createdAt,
          updatedAt: thread.updatedAt,
        },
        messages,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/chat/messages failed", error);
    return NextResponse.json({ error: "Failed to load chat messages." }, { status: 500 });
  }
}
