import "server-only";

import crypto from "node:crypto";
import { GMAIL_OAUTH_SCOPES, normalizeScopeString } from "@/lib/oauth-connections";

const GOOGLE_OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
export const GOOGLE_OAUTH_STATE_COOKIE = "kora_gmail_oauth_state";

type GoogleOauthStatePayload = {
  state: string;
  userId: string;
  codeVerifier: string;
  createdAt: number;
};

function requireEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is not configured.`);
  }
  return value;
}

function getGoogleClientId() {
  return requireEnv("AUTH_GOOGLE_ID");
}

function getGoogleClientSecret() {
  return requireEnv("AUTH_GOOGLE_SECRET");
}

function getBaseUrl(requestOrigin?: string) {
  const configured = process.env.NEXTAUTH_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (requestOrigin?.trim()) {
    return requestOrigin.replace(/\/+$/, "");
  }
  throw new Error("NEXTAUTH_URL is not configured.");
}

function getOauthStateSecret() {
  return process.env.OAUTH_STATE_SECRET?.trim() ?? requireEnv("NEXTAUTH_SECRET");
}

function buildOauthRedirectUri(requestOrigin?: string) {
  return `${getBaseUrl(requestOrigin)}/api/user/integrations/gmail/callback`;
}

function base64UrlEncode(input: Buffer | string) {
  return Buffer.from(input).toString("base64url");
}

function base64UrlDecode(input: string) {
  return Buffer.from(input, "base64url").toString("utf8");
}

function signPayload(payload: string) {
  return crypto.createHmac("sha256", getOauthStateSecret()).update(payload).digest("base64url");
}

export function createGoogleOauthState(userId: string) {
  const state = crypto.randomBytes(24).toString("base64url");
  const codeVerifier = crypto.randomBytes(64).toString("base64url");
  const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");

  const payload: GoogleOauthStatePayload = {
    state,
    userId,
    codeVerifier,
    createdAt: Date.now(),
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const signature = signPayload(encoded);

  return {
    state,
    codeChallenge,
    signedCookieValue: `${encoded}.${signature}`,
  };
}

export function verifyGoogleOauthStateCookie(
  signedCookieValue: string | undefined,
  expectedState: string
): GoogleOauthStatePayload | null {
  if (!signedCookieValue) {
    return null;
  }
  const [encoded, signature] = signedCookieValue.split(".");
  if (!encoded || !signature) {
    return null;
  }

  const expectedSignature = signPayload(encoded);
  if (signature.length !== expectedSignature.length) {
    return null;
  }
  const validSignature = crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
  if (!validSignature) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(encoded)) as GoogleOauthStatePayload;
    if (!payload || typeof payload !== "object") {
      return null;
    }
    if (payload.state !== expectedState) {
      return null;
    }
    if (!payload.userId || !payload.codeVerifier || typeof payload.createdAt !== "number") {
      return null;
    }
    if (Date.now() - payload.createdAt > GOOGLE_OAUTH_STATE_TTL_MS) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function buildGoogleOauthAuthorizeUrl(params: {
  requestOrigin?: string;
  state: string;
  codeChallenge: string;
  loginHint?: string;
}) {
  const query = new URLSearchParams({
    client_id: getGoogleClientId(),
    redirect_uri: buildOauthRedirectUri(params.requestOrigin),
    response_type: "code",
    scope: GMAIL_OAUTH_SCOPES.join(" "),
    state: params.state,
    code_challenge: params.codeChallenge,
    code_challenge_method: "S256",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
  });
  if (params.loginHint) {
    query.set("login_hint", params.loginHint);
  }
  return `https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`;
}

type GoogleTokenResponse = {
  access_token: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
};

export async function exchangeGoogleOauthCode(params: {
  requestOrigin?: string;
  code: string;
  codeVerifier: string;
}) {
  const body = new URLSearchParams({
    code: params.code,
    client_id: getGoogleClientId(),
    client_secret: getGoogleClientSecret(),
    redirect_uri: buildOauthRedirectUri(params.requestOrigin),
    grant_type: "authorization_code",
    code_verifier: params.codeVerifier,
  });

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });

  const payload = (await response.json().catch(() => null)) as GoogleTokenResponse | null;
  if (!response.ok || !payload?.access_token) {
    throw new Error("Google token exchange failed.");
  }

  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token?.trim() || undefined,
    scope: normalizeScopeString(payload.scope),
    tokenType: payload.token_type?.trim() || "Bearer",
    accessTokenExpiresAt:
      typeof payload.expires_in === "number" && Number.isFinite(payload.expires_in)
        ? Date.now() + Math.max(0, payload.expires_in) * 1000
        : null,
  };
}

type GoogleRefreshTokenResponse = {
  access_token: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  refresh_token?: string;
};

export async function refreshGoogleOauthAccessToken(refreshToken: string) {
  const normalizedRefreshToken = refreshToken.trim();
  if (!normalizedRefreshToken) {
    throw new Error("Refresh token is required.");
  }

  const body = new URLSearchParams({
    refresh_token: normalizedRefreshToken,
    client_id: getGoogleClientId(),
    client_secret: getGoogleClientSecret(),
    grant_type: "refresh_token",
  });

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });

  const payload = (await response.json().catch(() => null)) as GoogleRefreshTokenResponse | null;
  if (!response.ok || !payload?.access_token) {
    throw new Error("Google token refresh failed.");
  }

  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token?.trim() || undefined,
    scope: normalizeScopeString(payload.scope),
    tokenType: payload.token_type?.trim() || "Bearer",
    accessTokenExpiresAt:
      typeof payload.expires_in === "number" && Number.isFinite(payload.expires_in)
        ? Date.now() + Math.max(0, payload.expires_in) * 1000
        : null,
  };
}

type GoogleUserInfoResponse = {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
};

export async function fetchGoogleUserInfo(accessToken: string) {
  const response = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => null)) as GoogleUserInfoResponse | null;
  if (!response.ok || !payload?.sub || !payload?.email) {
    throw new Error("Failed to load Google user profile.");
  }

  return {
    accountId: payload.sub,
    email: payload.email.trim().toLowerCase(),
    emailVerified: payload.email_verified === true,
    name: payload.name ?? "",
    image: payload.picture ?? "",
  };
}

export function buildGmailSettingsRedirect(
  status: "connected" | "error" | "cancelled" | "disconnected",
  reason?: string
) {
  const query = new URLSearchParams({
    section: "connectors",
    integration: "gmail",
    status,
  });
  if (reason) {
    query.set("reason", reason);
  }
  return `/settings?${query.toString()}`;
}
