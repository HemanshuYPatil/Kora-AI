import { NextResponse } from "next/server";
import { toRouteErrorResponse } from "@/lib/api-error-response";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import {
  clearUserOauthConnection,
  getUserOauthConnectionByProvider,
} from "@/lib/convex-oauth-connections-store";
import { GMAIL_PROVIDER_ID } from "@/lib/oauth-connections";

export const runtime = "nodejs";

export async function GET() {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const connection = await getUserOauthConnectionByProvider(authUser.userId, GMAIL_PROVIDER_ID);
    if (!connection) {
      return NextResponse.json({ connection: null }, { status: 200 });
    }

    const isExpired =
      typeof connection.accessTokenExpiresAt === "number" &&
      Number.isFinite(connection.accessTokenExpiresAt) &&
      connection.accessTokenExpiresAt <= Date.now();

    return NextResponse.json(
      {
        connection: {
          providerId: connection.providerId,
          email: connection.email,
          scope: connection.scope,
          createdAt: connection.createdAt,
          updatedAt: connection.updatedAt,
          accessTokenExpiresAt: connection.accessTokenExpiresAt,
          hasRefreshToken: typeof connection.refreshTokenCiphertext === "string",
          status: isExpired ? "expired" : "connected",
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/user/integrations/gmail failed", error);
    return toRouteErrorResponse(error, "Failed to load Gmail connection.");
  }
}

export async function DELETE() {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await clearUserOauthConnection({
      userId: authUser.userId,
      providerId: GMAIL_PROVIDER_ID,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("DELETE /api/user/integrations/gmail failed", error);
    return toRouteErrorResponse(error, "Failed to disconnect Gmail.");
  }
}
