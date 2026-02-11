export type OauthProviderId = "gmail";

export const GMAIL_PROVIDER_ID: OauthProviderId = "gmail";

export const GMAIL_OAUTH_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
] as const;

export function normalizeScopeString(scope: string | null | undefined) {
  if (!scope) {
    return "";
  }
  const normalized = scope
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (normalized.length === 0) {
    return "";
  }
  return Array.from(new Set(normalized)).sort().join(" ");
}
