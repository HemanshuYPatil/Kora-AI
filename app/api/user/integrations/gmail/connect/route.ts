import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import {
  buildGmailSettingsRedirect,
  buildGoogleOauthAuthorizeUrl,
  createGoogleOauthState,
  GOOGLE_OAUTH_STATE_COOKIE,
} from "@/lib/google-oauth";

export const runtime = "nodejs";

const OAUTH_STATE_COOKIE_MAX_AGE_SECONDS = 10 * 60;

export async function GET(request: NextRequest) {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.redirect(new URL(buildGmailSettingsRedirect("error", "unauthorized"), request.url));
    }

    const { state, codeChallenge, signedCookieValue } = createGoogleOauthState(authUser.userId);
    const authorizeUrl = buildGoogleOauthAuthorizeUrl({
      requestOrigin: request.nextUrl.origin,
      state,
      codeChallenge,
      loginHint: authUser.email,
    });

    const response = NextResponse.redirect(authorizeUrl);
    response.cookies.set({
      name: GOOGLE_OAUTH_STATE_COOKIE,
      value: signedCookieValue,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/user/integrations/gmail",
      maxAge: OAUTH_STATE_COOKIE_MAX_AGE_SECONDS,
    });
    return response;
  } catch (error) {
    console.error("GET /api/user/integrations/gmail/connect failed", error);
    return NextResponse.redirect(new URL(buildGmailSettingsRedirect("error", "config"), request.url));
  }
}
