import { NextResponse } from "next/server";
import { toRouteErrorResponse } from "@/lib/api-error-response";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import {
  getUserOauthConnectionByProvider,
  upsertUserOauthConnection,
} from "@/lib/convex-oauth-connections-store";
import { refreshGoogleOauthAccessToken } from "@/lib/google-oauth";
import { GMAIL_PROVIDER_ID, normalizeScopeString } from "@/lib/oauth-connections";
import {
  decryptOauthAccessToken,
  decryptOauthRefreshToken,
  encryptOauthAccessToken,
  encryptOauthRefreshToken,
} from "@/lib/oauth-crypto";

export const runtime = "nodejs";

type ReplyRequestBody = {
  to?: unknown;
  subject?: unknown;
  body?: unknown;
  threadId?: unknown;
  inReplyTo?: unknown;
  references?: unknown;
};

function sanitizeHeader(value: unknown, maxLength: number) {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/[\r\n]+/g, " ").trim().slice(0, maxLength);
}

function normalizeBody(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/\r\n/g, "\n").trim().slice(0, 25000);
}

function normalizeThreadId(value: unknown) {
  if (typeof value !== "string") {
    return undefined;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
}

function normalizeMessageIdHeader(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }
  const normalized = value.replace(/[\r\n]+/g, " ").trim();
  if (!normalized) {
    return "";
  }
  if (normalized.startsWith("<") && normalized.endsWith(">")) {
    return normalized;
  }
  if (!normalized.includes(" ")) {
    return `<${normalized}>`;
  }
  return "";
}

function normalizeReferencesHeader(value: unknown) {
  const messageIds: string[] = [];
  if (typeof value === "string") {
    const normalized = normalizeMessageIdHeader(value);
    if (normalized) {
      messageIds.push(normalized);
    }
  } else if (Array.isArray(value)) {
    for (const token of value) {
      const normalized = normalizeMessageIdHeader(token);
      if (normalized) {
        messageIds.push(normalized);
      }
    }
  }
  if (messageIds.length === 0) {
    return "";
  }
  return Array.from(new Set(messageIds)).join(" ");
}

function isEmailAddress(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function parseJsonBody(body: ReplyRequestBody) {
  const to = sanitizeHeader(body.to, 320);
  const subject = sanitizeHeader(body.subject, 400);
  const messageBody = normalizeBody(body.body);
  const threadId = normalizeThreadId(body.threadId);
  const inReplyTo = normalizeMessageIdHeader(body.inReplyTo);
  const references = normalizeReferencesHeader(body.references);

  if (!to || !isEmailAddress(to)) {
    return { error: "A valid recipient email is required." };
  }
  if (!subject) {
    return { error: "Subject is required." };
  }
  if (!messageBody) {
    return { error: "Reply body is required." };
  }

  return {
    to,
    subject,
    messageBody,
    threadId,
    inReplyTo,
    references,
  };
}

function buildReplyMimeMessage(params: {
  to: string;
  subject: string;
  messageBody: string;
  inReplyTo?: string;
  references?: string;
}) {
  const headers = [
    `To: ${params.to}`,
    `Subject: ${params.subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
  ];
  if (params.inReplyTo) {
    headers.push(`In-Reply-To: ${params.inReplyTo}`);
  }
  if (params.references) {
    headers.push(`References: ${params.references}`);
  }

  return `${headers.join("\r\n")}\r\n\r\n${params.messageBody}`;
}

async function sendGmailMessage(params: {
  accessToken: string;
  rawMimeMessage: string;
  threadId?: string;
}) {
  const raw = Buffer.from(params.rawMimeMessage, "utf8").toString("base64url");

  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.accessToken}`,
    },
    body: JSON.stringify({
      raw,
      threadId: params.threadId,
    }),
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => null)) as
    | {
        id?: string;
        threadId?: string;
        error?: { message?: string };
      }
    | null;

  return { response, payload };
}

export async function POST(request: Request) {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as ReplyRequestBody | null;
    if (!body) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const parsedBody = parseJsonBody(body);
    if ("error" in parsedBody) {
      return NextResponse.json({ error: parsedBody.error }, { status: 400 });
    }

    const connection = await getUserOauthConnectionByProvider(authUser.userId, GMAIL_PROVIDER_ID);
    if (!connection) {
      return NextResponse.json({ error: "Gmail is not connected." }, { status: 400 });
    }

    const rawMimeMessage = buildReplyMimeMessage({
      to: parsedBody.to,
      subject: parsedBody.subject,
      messageBody: parsedBody.messageBody,
      inReplyTo: parsedBody.inReplyTo,
      references: parsedBody.references,
    });

    let accessToken = decryptOauthAccessToken(
      authUser.userId,
      GMAIL_PROVIDER_ID,
      connection.accessTokenCiphertext
    );
    let sendAttempt = await sendGmailMessage({
      accessToken,
      rawMimeMessage,
      threadId: parsedBody.threadId,
    });

    if (sendAttempt.response.status === 401 && connection.refreshTokenCiphertext) {
      const refreshToken = decryptOauthRefreshToken(
        authUser.userId,
        GMAIL_PROVIDER_ID,
        connection.refreshTokenCiphertext
      );
      const refreshed = await refreshGoogleOauthAccessToken(refreshToken);
      accessToken = refreshed.accessToken;

      await upsertUserOauthConnection({
        userId: authUser.userId,
        providerId: GMAIL_PROVIDER_ID,
        providerAccountId: connection.providerAccountId,
        email: connection.email,
        scope: normalizeScopeString(refreshed.scope || connection.scope),
        accessTokenCiphertext: encryptOauthAccessToken(
          authUser.userId,
          GMAIL_PROVIDER_ID,
          refreshed.accessToken
        ),
        refreshTokenCiphertext: refreshed.refreshToken
          ? encryptOauthRefreshToken(authUser.userId, GMAIL_PROVIDER_ID, refreshed.refreshToken)
          : connection.refreshTokenCiphertext ?? undefined,
        tokenType: refreshed.tokenType || connection.tokenType || "Bearer",
        accessTokenExpiresAt: refreshed.accessTokenExpiresAt,
      });

      sendAttempt = await sendGmailMessage({
        accessToken,
        rawMimeMessage,
        threadId: parsedBody.threadId,
      });
    }

    if (!sendAttempt.response.ok || !sendAttempt.payload?.id) {
      const providerMessage = sendAttempt.payload?.error?.message?.trim();
      return NextResponse.json(
        { error: providerMessage || "Failed to send Gmail reply." },
        { status: sendAttempt.response.status >= 400 ? sendAttempt.response.status : 500 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        messageId: sendAttempt.payload.id,
        threadId: sendAttempt.payload.threadId ?? parsedBody.threadId ?? null,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /api/user/integrations/gmail/reply failed", error);
    return toRouteErrorResponse(error, "Failed to send Gmail reply.");
  }
}
