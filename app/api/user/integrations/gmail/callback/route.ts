import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import {
  getUserOauthConnectionByProvider,
  upsertUserOauthConnection,
} from "@/lib/convex-oauth-connections-store";
import {
  buildGmailSettingsRedirect,
  exchangeGoogleOauthCode,
  fetchGoogleUserInfo,
  GOOGLE_OAUTH_STATE_COOKIE,
  verifyGoogleOauthStateCookie,
} from "@/lib/google-oauth";
import { GMAIL_PROVIDER_ID, normalizeScopeString } from "@/lib/oauth-connections";
import { encryptOauthAccessToken, encryptOauthRefreshToken } from "@/lib/oauth-crypto";

export const runtime = "nodejs";

function redirectToSettings(
  request: NextRequest,
  status: "connected" | "error" | "cancelled",
  reason?: string
) {
  const response = NextResponse.redirect(
    new URL(buildGmailSettingsRedirect(status, reason), request.url)
  );
  response.cookies.set({
    name: GOOGLE_OAUTH_STATE_COOKIE,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/user/integrations/gmail",
    maxAge: 0,
  });
  return response;
}

function normalizeErrorReason(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("already connected")) {
    return "already-linked";
  }
  if (message.includes("token exchange")) {
    return "token-exchange";
  }
  if (message.includes("profile")) {
    return "profile";
  }
  return "failed";
}

export async function GET(request: NextRequest) {
  const providerError = request.nextUrl.searchParams.get("error");
  if (providerError) {
    if (providerError === "access_denied") {
      return redirectToSettings(request, "cancelled", "access-denied");
    }
    return redirectToSettings(request, "error", "provider");
  }

  const code = request.nextUrl.searchParams.get("code")?.trim();
  const state = request.nextUrl.searchParams.get("state")?.trim();
  if (!code || !state) {
    return redirectToSettings(request, "error", "missing-code");
  }

  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return redirectToSettings(request, "error", "unauthorized");
    }

    const signedStateCookie = request.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
    const statePayload = verifyGoogleOauthStateCookie(signedStateCookie, state);
    if (!statePayload || statePayload.userId !== authUser.userId) {
      return redirectToSettings(request, "error", "state");
    }

    const oauthTokens = await exchangeGoogleOauthCode({
      requestOrigin: request.nextUrl.origin,
      code,
      codeVerifier: statePayload.codeVerifier,
    });
    const googleProfile = await fetchGoogleUserInfo(oauthTokens.accessToken);
    const existingConnection = await getUserOauthConnectionByProvider(
      authUser.userId,
      GMAIL_PROVIDER_ID
    );

    await upsertUserOauthConnection({
      userId: authUser.userId,
      providerId: GMAIL_PROVIDER_ID,
      providerAccountId: googleProfile.accountId,
      email: googleProfile.email,
      scope: normalizeScopeString(oauthTokens.scope),
      accessTokenCiphertext: encryptOauthAccessToken(
        authUser.userId,
        GMAIL_PROVIDER_ID,
        oauthTokens.accessToken
      ),
      refreshTokenCiphertext: oauthTokens.refreshToken
        ? encryptOauthRefreshToken(authUser.userId, GMAIL_PROVIDER_ID, oauthTokens.refreshToken)
        : existingConnection?.refreshTokenCiphertext ?? undefined,
      tokenType: oauthTokens.tokenType,
      accessTokenExpiresAt: oauthTokens.accessTokenExpiresAt,
    });

    return redirectToSettings(request, "connected");
  } catch (error) {
    console.error("GET /api/user/integrations/gmail/callback failed", error);
    return redirectToSettings(request, "error", normalizeErrorReason(error));
  }
}
