import "server-only";

import crypto from "node:crypto";

const ENCRYPTION_VERSION = "v1";
const IV_BYTES = 12;

function getEncryptionSecret() {
  const value = process.env.CHAT_ENCRYPTION_KEY ?? process.env.NEXTAUTH_SECRET;
  if (!value) {
    throw new Error("CHAT_ENCRYPTION_KEY (or NEXTAUTH_SECRET fallback) is not configured.");
  }
  return value;
}

function getMasterKey() {
  const secret = getEncryptionSecret().trim();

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

function deriveUserKey(userId: string) {
  return crypto.createHmac("sha256", getMasterKey()).update(`kora-chat-key:${userId}`).digest();
}

function encodeBase64Url(buffer: Buffer) {
  return buffer.toString("base64url");
}

function decodeBase64Url(value: string) {
  return Buffer.from(value, "base64url");
}

function assertAad(aad: string) {
  if (!aad.trim()) {
    throw new Error("AAD is required for chat encryption.");
  }
}

export function encryptForUser(userId: string, plaintext: string, aad: string) {
  assertAad(aad);

  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", deriveUserKey(userId), iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));

  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${ENCRYPTION_VERSION}.${encodeBase64Url(iv)}.${encodeBase64Url(tag)}.${encodeBase64Url(
    encrypted
  )}`;
}

export function decryptForUser(userId: string, ciphertext: string, aad: string) {
  assertAad(aad);

  const [version, ivB64, tagB64, dataB64] = ciphertext.split(".");
  if (version !== ENCRYPTION_VERSION || !ivB64 || !tagB64 || !dataB64) {
    throw new Error("Invalid ciphertext format.");
  }

  const iv = decodeBase64Url(ivB64);
  const tag = decodeBase64Url(tagB64);
  const encrypted = decodeBase64Url(dataB64);

  const decipher = crypto.createDecipheriv("aes-256-gcm", deriveUserKey(userId), iv);
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

export function buildMessageAad(threadId: string, role: "user" | "assistant" | "system") {
  return `chat-message:${threadId}:${role}`;
}

export function buildThreadTitleAad(userId: string) {
  return `chat-thread-title:${userId}`;
}
