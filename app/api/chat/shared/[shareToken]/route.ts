import { NextResponse } from "next/server";
import { buildMessageAad, buildThreadTitleAad, decryptForUser } from "@/lib/chat-crypto";
import {
  getActiveChatThreadShareByTokenHash,
  getChatThread,
  listChatMessages,
} from "@/lib/convex-chat-store";
import { hashShareToken, normalizeShareToken } from "@/lib/chat-share";

export const runtime = "nodejs";

function normalizeTitle(value: string) {
  const compact = value.replace(/\s+/g, " ").trim();
  return compact.length > 0 ? compact : "Untitled chat";
}

export async function GET(
  _request: Request,
  context: {
    params: Promise<{ shareToken: string }>;
  }
) {
  try {
    const { shareToken: rawToken } = await context.params;
    const shareToken = normalizeShareToken(rawToken);
    if (!shareToken) {
      return NextResponse.json({ error: "Invalid or expired share link." }, { status: 404 });
    }

    const tokenHash = hashShareToken(shareToken);
    const share = await getActiveChatThreadShareByTokenHash({
      tokenHash,
      now: Date.now(),
    });

    if (!share) {
      return NextResponse.json({ error: "Invalid or expired share link." }, { status: 404 });
    }

    const thread = await getChatThread(share.userId, share.threadId);
    if (!thread) {
      return NextResponse.json({ error: "Shared chat no longer exists." }, { status: 404 });
    }

    const aad = buildThreadTitleAad(share.userId);
    let title = "Untitled chat";
    try {
      title = normalizeTitle(decryptForUser(share.userId, thread.titleCiphertext, aad));
    } catch {
      title = "Untitled chat";
    }

    const rows = await listChatMessages(share.userId, thread.id, 500);
    const messages = rows
      .map((message) => {
        try {
          return {
            id: message.id,
            role: message.role,
            content: decryptForUser(
              share.userId,
              message.ciphertext,
              buildMessageAad(thread.id, message.role)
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
          title,
          updatedAt: thread.updatedAt,
          createdAt: thread.createdAt,
        },
        share: {
          createdAt: share.createdAt,
          expiresAt: share.expiresAt,
        },
        messages,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/chat/shared/[shareToken] failed", error);
    return NextResponse.json({ error: "Failed to load shared chat." }, { status: 500 });
  }
}
