import "server-only";

import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";

export type ChatRole = "user" | "assistant" | "system";

export type ChatThreadRecord = {
  id: string;
  userId: string;
  titleCiphertext: string;
  createdAt: number;
  updatedAt: number;
  lastMessageAt: number;
};

export type ChatMessageRecord = {
  id: string;
  threadId: string;
  userId: string;
  role: ChatRole;
  ciphertext: string;
  createdAt: number;
};

export type ChatThreadShareRecord = {
  id: string;
  userId: string;
  threadId: string;
  tokenHash: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number | null;
  revokedAt: number | null;
};

const createThreadRef = makeFunctionReference<"mutation">("chat:createThread");
const listThreadsForUserRef = makeFunctionReference<"query">("chat:listThreadsForUser");
const getThreadForUserRef = makeFunctionReference<"query">("chat:getThreadForUser");
const listMessagesForThreadRef = makeFunctionReference<"query">("chat:listMessagesForThread");
const appendMessageRef = makeFunctionReference<"mutation">("chat:appendMessage");
const updateThreadTitleRef = makeFunctionReference<"mutation">("chat:updateThreadTitle");
const deleteThreadRef = makeFunctionReference<"mutation">("chat:deleteThread");
const deleteAllThreadsForUserRef = makeFunctionReference<"mutation">("chat:deleteAllThreadsForUser");
const createThreadShareRef = makeFunctionReference<"mutation">("chat:createThreadShare");
const getActiveThreadShareByTokenHashRef = makeFunctionReference<"query">(
  "chat:getActiveThreadShareByTokenHash"
);

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not configured.`);
  }
  return value;
}

function getConvexClient() {
  const convexUrl = requireEnv("NEXT_PUBLIC_CONVEX_URL");
  return new ConvexHttpClient(convexUrl);
}

function getServerSecret() {
  return requireEnv("CONVEX_SERVER_MUTATION_SECRET");
}

function mapThread(
  doc: {
    _id: string;
    userId: string;
    titleCiphertext: string;
    createdAt: number;
    updatedAt: number;
    lastMessageAt: number;
  }
): ChatThreadRecord {
  return {
    id: doc._id,
    userId: doc.userId,
    titleCiphertext: doc.titleCiphertext,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    lastMessageAt: doc.lastMessageAt,
  };
}

function mapMessage(
  doc: {
    _id: string;
    threadId: string;
    userId: string;
    role: ChatRole;
    ciphertext: string;
    createdAt: number;
  }
): ChatMessageRecord {
  return {
    id: doc._id,
    threadId: doc.threadId,
    userId: doc.userId,
    role: doc.role,
    ciphertext: doc.ciphertext,
    createdAt: doc.createdAt,
  };
}

function mapThreadShare(
  doc: {
    _id: string;
    userId: string;
    threadId: string;
    tokenHash: string;
    createdAt: number;
    updatedAt: number;
    expiresAt?: number;
    revokedAt?: number;
  }
): ChatThreadShareRecord {
  return {
    id: doc._id,
    userId: doc.userId,
    threadId: doc.threadId,
    tokenHash: doc.tokenHash,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    expiresAt: doc.expiresAt ?? null,
    revokedAt: doc.revokedAt ?? null,
  };
}

export async function createChatThread(params: {
  userId: string;
  titleCiphertext: string;
  createdAt?: number;
}) {
  const client = getConvexClient();
  return (await client.mutation(createThreadRef, {
    serverSecret: getServerSecret(),
    userId: params.userId,
    titleCiphertext: params.titleCiphertext,
    createdAt: params.createdAt,
  })) as { threadId: string };
}

export async function listChatThreads(userId: string, limit?: number) {
  const client = getConvexClient();
  const rows = (await client.query(listThreadsForUserRef, {
    serverSecret: getServerSecret(),
    userId,
    limit,
  })) as Array<{
    _id: string;
    userId: string;
    titleCiphertext: string;
    createdAt: number;
    updatedAt: number;
    lastMessageAt: number;
  }>;
  return rows.map(mapThread);
}

export async function getChatThread(userId: string, threadId: string) {
  const client = getConvexClient();
  const row = (await client.query(getThreadForUserRef, {
    serverSecret: getServerSecret(),
    userId,
    threadId,
  })) as
    | {
        _id: string;
        userId: string;
        titleCiphertext: string;
        createdAt: number;
        updatedAt: number;
        lastMessageAt: number;
      }
    | null;
  if (!row) {
    return null;
  }
  return mapThread(row);
}

export async function listChatMessages(userId: string, threadId: string, limit?: number) {
  const client = getConvexClient();
  const rows = (await client.query(listMessagesForThreadRef, {
    serverSecret: getServerSecret(),
    userId,
    threadId,
    limit,
  })) as Array<{
    _id: string;
    threadId: string;
    userId: string;
    role: ChatRole;
    ciphertext: string;
    createdAt: number;
  }>;
  return rows.map(mapMessage);
}

export async function appendChatMessage(params: {
  userId: string;
  threadId: string;
  role: ChatRole;
  ciphertext: string;
  createdAt?: number;
}) {
  const client = getConvexClient();
  return (await client.mutation(appendMessageRef, {
    serverSecret: getServerSecret(),
    userId: params.userId,
    threadId: params.threadId,
    role: params.role,
    ciphertext: params.ciphertext,
    createdAt: params.createdAt,
  })) as { messageId: string; createdAt: number };
}

export async function updateChatThreadTitle(params: {
  userId: string;
  threadId: string;
  titleCiphertext: string;
  updatedAt?: number;
}) {
  const client = getConvexClient();
  return (await client.mutation(updateThreadTitleRef, {
    serverSecret: getServerSecret(),
    userId: params.userId,
    threadId: params.threadId,
    titleCiphertext: params.titleCiphertext,
    updatedAt: params.updatedAt,
  })) as { updatedAt: number };
}

export async function deleteChatThread(params: { userId: string; threadId: string }) {
  const client = getConvexClient();
  return (await client.mutation(deleteThreadRef, {
    serverSecret: getServerSecret(),
    userId: params.userId,
    threadId: params.threadId,
  })) as { deletedMessages: number };
}

export async function deleteAllChatThreadsForUser(userId: string) {
  const client = getConvexClient();
  return (await client.mutation(deleteAllThreadsForUserRef, {
    serverSecret: getServerSecret(),
    userId,
  })) as { deletedShares: number; deletedMessages: number; deletedThreads: number };
}

export async function createChatThreadShare(params: {
  userId: string;
  threadId: string;
  tokenHash: string;
  expiresAt?: number | null;
  createdAt?: number;
}) {
  const client = getConvexClient();
  return (await client.mutation(createThreadShareRef, {
    serverSecret: getServerSecret(),
    userId: params.userId,
    threadId: params.threadId,
    tokenHash: params.tokenHash,
    expiresAt: params.expiresAt ?? undefined,
    createdAt: params.createdAt,
  })) as { shareId: string; createdAt: number; expiresAt: number | null };
}

export async function getActiveChatThreadShareByTokenHash(params: {
  tokenHash: string;
  now?: number;
}) {
  const client = getConvexClient();
  const row = (await client.query(getActiveThreadShareByTokenHashRef, {
    serverSecret: getServerSecret(),
    tokenHash: params.tokenHash,
    now: params.now,
  })) as
    | {
        _id: string;
        userId: string;
        threadId: string;
        tokenHash: string;
        createdAt: number;
        updatedAt: number;
        expiresAt?: number;
        revokedAt?: number;
      }
    | null;

  if (!row) {
    return null;
  }

  return mapThreadShare(row);
}
