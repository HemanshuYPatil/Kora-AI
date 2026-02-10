import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import {
  hashSessionToken,
  listActiveAuthSessionsForUser,
  revokeAllAuthSessionsForUser,
  revokeAuthSessionByIdForUser,
} from "@/lib/convex-auth-store";

export const runtime = "nodejs";

async function parseJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function normalizeSessionId(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim();
}

async function getCurrentSessionTokenHash(request: NextRequest) {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) {
    return null;
  }

  const token = (await getToken({ req: request, secret })) as { sessionTokenId?: unknown } | null;
  if (!token || typeof token.sessionTokenId !== "string" || token.sessionTokenId.trim().length === 0) {
    return null;
  }

  return hashSessionToken(token.sessionTokenId);
}

export async function DELETE(request: NextRequest) {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    if (body.all === true) {
      await revokeAllAuthSessionsForUser(authUser.userId);
    } else {
      const sessionId = normalizeSessionId(body.sessionId);
      if (!sessionId) {
        return NextResponse.json({ error: "sessionId is required." }, { status: 400 });
      }
      await revokeAuthSessionByIdForUser(authUser.userId, sessionId);
    }

    const currentSessionTokenHash = await getCurrentSessionTokenHash(request);
    const sessions = await listActiveAuthSessionsForUser(authUser.userId, Date.now());

    return NextResponse.json(
      {
        sessions: sessions.map((session) => ({
          id: session.id,
          provider: session.provider,
          createdAt: session.createdAt,
          updatedAt: session.updatedAt,
          expiresAt: session.expiresAt,
          isCurrent:
            currentSessionTokenHash !== null &&
            session.sessionTokenHash === currentSessionTokenHash,
        })),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("DELETE /api/user/sessions failed", error);
    return NextResponse.json({ error: "Failed to update sessions." }, { status: 500 });
  }
}
