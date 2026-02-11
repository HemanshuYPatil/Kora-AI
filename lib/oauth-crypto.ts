import "server-only";

import crypto from "node:crypto";
import type { OauthProviderId } from "@/lib/oauth-connections";

const ENCRYPTION_VERSION = "v1";
const IV_BYTES = 12;

function getEncryptionSecret() {
  const value =
    process.env.OAUTH_CONNECTION_ENCRYPTION_KEY ??
    process.env.CHAT_ENCRYPTION_KEY ??
    process.env.NEXTAUTH_SECRET;
  if (!value) {
    throw new Error(
      "OAUTH_CONNECTION_ENCRYPTION_KEY (or CHAT_ENCRYPTION_KEY/NEXTAUTH_SECRET fallback) is not configured."
    );
  }
  return value.trim();
}

function getMasterKey() {
  const secret = getEncryptionSecret();

  if (/^[0-9a-fA-F]{64}$/.test(secret)) {
    return Buffer.from(secret, "hex");
  }

  try {
    const decoded = Buffer.from(secret, "base64");
    if (decoded.length === 32) {
      return decoded;
    }
  } catch {
    // Non-base64 values are hashed below.
  }

  return crypto.createHash("sha256").update(secret).digest();
}

function deriveProviderKey(userId: string, providerId: OauthProviderId) {
  return crypto
    .createHmac("sha256", getMasterKey())
    .update(`kora-oauth-key:${providerId}:${userId}`)
    .digest();
}

function encodeBase64Url(buffer: Buffer) {
  return buffer.toString("base64url");
}

function decodeBase64Url(value: string) {
  return Buffer.from(value, "base64url");
}

function buildAad(userId: string, providerId: OauthProviderId, field: "access" | "refresh") {
  return `oauth-token:${providerId}:${userId}:${field}`;
}

function encrypt(userId: string, providerId: OauthProviderId, plaintext: string, field: "access" | "refresh") {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", deriveProviderKey(userId, providerId), iv);
  cipher.setAAD(Buffer.from(buildAad(userId, providerId, field), "utf8"));

  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${ENCRYPTION_VERSION}.${encodeBase64Url(iv)}.${encodeBase64Url(tag)}.${encodeBase64Url(encrypted)}`;
}

function decrypt(
  userId: string,
  providerId: OauthProviderId,
  ciphertext: string,
  field: "access" | "refresh"
) {
  const [version, ivB64, tagB64, dataB64] = ciphertext.split(".");
  if (version !== ENCRYPTION_VERSION || !ivB64 || !tagB64 || !dataB64) {
    throw new Error("Invalid OAuth ciphertext format.");
  }

  const iv = decodeBase64Url(ivB64);
  const tag = decodeBase64Url(tagB64);
  const encrypted = decodeBase64Url(dataB64);

  const decipher = crypto.createDecipheriv("aes-256-gcm", deriveProviderKey(userId, providerId), iv);
  decipher.setAAD(Buffer.from(buildAad(userId, providerId, field), "utf8"));
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

export function encryptOauthAccessToken(userId: string, providerId: OauthProviderId, accessToken: string) {
  return encrypt(userId, providerId, accessToken, "access");
}

export function encryptOauthRefreshToken(userId: string, providerId: OauthProviderId, refreshToken: string) {
  return encrypt(userId, providerId, refreshToken, "refresh");
}

export function decryptOauthAccessToken(userId: string, providerId: OauthProviderId, ciphertext: string) {
  return decrypt(userId, providerId, ciphertext, "access");
}

export function decryptOauthRefreshToken(userId: string, providerId: OauthProviderId, ciphertext: string) {
  return decrypt(userId, providerId, ciphertext, "refresh");
}
