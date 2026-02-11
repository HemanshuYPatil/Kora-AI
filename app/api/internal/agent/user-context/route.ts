import { NextResponse } from "next/server";
import {
  getAuthUserByIdForAccount,
  listActiveAuthSessionsForUser,
} from "@/lib/convex-auth-store";

export const runtime = "nodejs";

type AgentUserContextPayload = {
  userId?: unknown;
};

function normalizeString(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim();
}

function getExpectedAgentSecret(): string {
  return (
    process.env.AGENT_INTERNAL_API_SECRET?.trim() ??
    process.env.CONVEX_SERVER_MUTATION_SECRET?.trim() ??
    ""
  );
}

function buildDisplayName(user: {
  preferredName?: string;
  name?: string;
  email: string;
}): string {
  const preferred = normalizeString(user.preferredName);
  if (preferred) {
    return preferred;
  }

  const name = normalizeString(user.name);
  if (name) {
    return name;
  }

  const emailPrefix = user.email.split("@")[0]?.trim();
  return emailPrefix || "User";
}

export async function POST(request: Request) {
  const expectedSecret = getExpectedAgentSecret();
  if (!expectedSecret) {
    return NextResponse.json(
      { ok: false, error: "Agent internal secret is not configured." },
      { status: 500 },
    );
  }

  const receivedSecret = normalizeString(
    request.headers.get("x-kora-agent-secret"),
  );
  if (!receivedSecret || receivedSecret !== expectedSecret) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized." },
      { status: 401 },
    );
  }

  let payload: AgentUserContextPayload;
  try {
    payload = (await request.json()) as AgentUserContextPayload;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request body." },
      { status: 400 },
    );
  }

  const userId = normalizeString(payload.userId);
  if (!userId) {
    return NextResponse.json(
      { ok: false, error: "userId is required." },
      { status: 400 },
    );
  }

  const user = await getAuthUserByIdForAccount(userId);
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "User not found." },
      { status: 404 },
    );
  }

  const now = Date.now();
  const sessions = await listActiveAuthSessionsForUser(userId, now);
  const records = sessions.map((session) => ({
    id: session.id,
    provider: session.provider,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    expiresAt: session.expiresAt,
    expiresInMs: Math.max(0, session.expiresAt - now),
  }));

  return NextResponse.json(
    {
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        provider: user.provider,
        name: user.name,
        preferredName: user.preferredName,
        displayName: buildDisplayName(user),
        lastLoginAt: user.lastLoginAt,
      },
      sessions: {
        activeCount: records.length,
        records,
      },
      generatedAt: new Date(now).toISOString(),
    },
    { status: 200 },
  );
}
