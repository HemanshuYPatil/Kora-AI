import "server-only";

import crypto from "node:crypto";

export type ShareExpirationOption = "1d" | "3d" | "7d" | "30d" | "never";

const SHARE_TOKEN_BYTES = 24;
const SHARE_EXPIRY_MS_MAP: Record<Exclude<ShareExpirationOption, "never">, number> = {
  "1d": 24 * 60 * 60 * 1000,
  "3d": 3 * 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

export function normalizeShareToken(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }

  const compact = value.trim();
  if (!compact) {
    return "";
  }

  return /^[A-Za-z0-9_-]{24,140}$/.test(compact) ? compact : "";
}

export function isShareExpirationOption(value: unknown): value is ShareExpirationOption {
  return value === "1d" || value === "3d" || value === "7d" || value === "30d" || value === "never";
}

export function toShareExpiresAt(option: ShareExpirationOption, now = Date.now()) {
  if (option === "never") {
    return null;
  }
  return now + SHARE_EXPIRY_MS_MAP[option];
}

export function generateShareToken() {
  return crypto.randomBytes(SHARE_TOKEN_BYTES).toString("base64url");
}

export function hashShareToken(token: string) {
  return crypto.createHash("sha256").update(`kora-share:${token}`).digest("hex");
}
