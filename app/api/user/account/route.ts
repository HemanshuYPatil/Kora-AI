import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import {
  deleteAuthAccountAndPurgeData,
  getAuthUserByIdForAccount,
  hashSessionToken,
  listActiveAuthSessionsForUser,
  updateAuthUserProfile,
} from "@/lib/convex-auth-store";

export const runtime = "nodejs";

function normalizeName(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/\s+/g, " ").trim();
}

function normalizeOptionalText(value: unknown) {
  if (typeof value !== "string") {
    return undefined;
  }
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > 0 ? normalized : undefined;
}

function parseBoolean(value: unknown, fallback = false) {
  return typeof value === "boolean" ? value : fallback;
}

async function parseJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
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

export async function GET(request: NextRequest) {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [profile, sessions, currentSessionTokenHash] = await Promise.all([
      getAuthUserByIdForAccount(authUser.userId),
      listActiveAuthSessionsForUser(authUser.userId, Date.now()),
      getCurrentSessionTokenHash(request),
    ]);

    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(
      {
        profile: {
          userId: profile.id,
          email: profile.email,
          name: profile.name ?? "",
          preferredName: profile.preferredName ?? "",
          workFunction: profile.workFunction ?? "",
          responsePreference: profile.responsePreference ?? "",
          notifyOnCompletion: profile.notifyOnCompletion ?? false,
          marketingEmails: profile.marketingEmails ?? true,
          productUpdates: profile.productUpdates ?? true,
          provider: profile.provider,
          createdAt: profile.createdAt,
          updatedAt: profile.updatedAt,
          lastLoginAt: profile.lastLoginAt,
        },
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
    console.error("GET /api/user/account failed", error);
    return NextResponse.json({ error: "Failed to load account settings." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const name = normalizeName(body.name);
    const preferredName = normalizeName(body.preferredName);
    const workFunction = normalizeOptionalText(body.workFunction);
    const responsePreference = normalizeOptionalText(body.responsePreference);
    const notifyOnCompletion = parseBoolean(body.notifyOnCompletion, false);
    const marketingEmails = parseBoolean(body.marketingEmails, true);
    const productUpdates = parseBoolean(body.productUpdates, true);

    if (!name) {
      return NextResponse.json({ error: "Name is required." }, { status: 400 });
    }
    if (name.length > 120) {
      return NextResponse.json({ error: "Name is too long." }, { status: 400 });
    }
    if (!preferredName) {
      return NextResponse.json({ error: "Preferred name is required." }, { status: 400 });
    }
    if (preferredName.length > 80) {
      return NextResponse.json({ error: "Preferred name is too long." }, { status: 400 });
    }
    if (typeof workFunction === "string" && workFunction.length > 80) {
      return NextResponse.json({ error: "Work function is too long." }, { status: 400 });
    }
    if (typeof responsePreference === "string" && responsePreference.length > 1200) {
      return NextResponse.json({ error: "Response preferences are too long." }, { status: 400 });
    }

    await updateAuthUserProfile({
      userId: authUser.userId,
      name,
      preferredName,
      workFunction,
      responsePreference,
      notifyOnCompletion,
      marketingEmails,
      productUpdates,
    });
    const profile = await getAuthUserByIdForAccount(authUser.userId);
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(
      {
        profile: {
          userId: profile.id,
          email: profile.email,
          name: profile.name ?? "",
          preferredName: profile.preferredName ?? "",
          workFunction: profile.workFunction ?? "",
          responsePreference: profile.responsePreference ?? "",
          notifyOnCompletion: profile.notifyOnCompletion ?? false,
          marketingEmails: profile.marketingEmails ?? true,
          productUpdates: profile.productUpdates ?? true,
          provider: profile.provider,
          createdAt: profile.createdAt,
          updatedAt: profile.updatedAt,
          lastLoginAt: profile.lastLoginAt,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("PATCH /api/user/account failed", error);
    return NextResponse.json({ error: "Failed to update account profile." }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await deleteAuthAccountAndPurgeData(authUser.userId);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("DELETE /api/user/account failed", error);
    return NextResponse.json({ error: "Failed to delete account." }, { status: 500 });
  }
}
