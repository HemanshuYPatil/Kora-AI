import { NextResponse } from "next/server";
import {
  clearUserApiProviderKey,
  listUserApiProviderKeys,
  upsertUserApiProviderKey,
} from "@/lib/convex-api-services-store";
import { getAuthenticatedChatUser } from "@/lib/chat-auth";
import { toRouteErrorResponse } from "@/lib/api-error-response";
import { API_PROVIDER_CATALOG, type ApiProviderId, type ApiProviderStoredConfig } from "@/lib/api-services";

export const runtime = "nodejs";

function isApiProviderId(value: unknown): value is ApiProviderId {
  if (typeof value !== "string") {
    return false;
  }
  return API_PROVIDER_CATALOG.some((provider) => provider.id === value);
}

function normalizeApiKeyHash(input: unknown) {
  if (typeof input !== "string") {
    return null;
  }
  const normalized = input.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

function normalizeApiKeyExpiresAt(input: unknown) {
  if (input === null || typeof input === "undefined") {
    return null;
  }
  if (typeof input !== "number" || !Number.isFinite(input)) {
    return null;
  }
  return Math.floor(input);
}

async function parseJsonBody(request: Request) {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function buildApiServicesResponsePayload(userId: string) {
  const rows = await listUserApiProviderKeys(userId);
  const providers = rows.reduce<Partial<Record<ApiProviderId, ApiProviderStoredConfig>>>((acc, row) => {
    acc[row.providerId] = {
      apiKeySha256: row.apiKeySha256,
      apiKeyExpiresAt: row.apiKeyExpiresAt,
    };
    return acc;
  }, {});
  return { providers };
}

export async function GET() {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const payload = await buildApiServicesResponsePayload(authUser.userId);
    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    console.error("GET /api/user/api-services failed", error);
    return toRouteErrorResponse(error, "Failed to load API service configuration.");
  }
}

export async function PATCH(request: Request) {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const providerId = body.providerId;
    if (!isApiProviderId(providerId)) {
      return NextResponse.json({ error: "Invalid providerId." }, { status: 400 });
    }

    const apiKeySha256 = normalizeApiKeyHash(body.apiKeySha256);
    if (!apiKeySha256) {
      return NextResponse.json({ error: "apiKeySha256 must be a valid SHA-256 hash." }, { status: 400 });
    }

    const apiKeyExpiresAt = normalizeApiKeyExpiresAt(body.apiKeyExpiresAt);

    await upsertUserApiProviderKey({
      userId: authUser.userId,
      providerId,
      apiKeySha256,
      apiKeyExpiresAt,
    });

    const payload = await buildApiServicesResponsePayload(authUser.userId);
    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    console.error("PATCH /api/user/api-services failed", error);
    return toRouteErrorResponse(error, "Failed to save API service configuration.");
  }
}

export async function DELETE(request: Request) {
  try {
    const authUser = await getAuthenticatedChatUser();
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const providerId = body.providerId;
    if (!isApiProviderId(providerId)) {
      return NextResponse.json({ error: "Invalid providerId." }, { status: 400 });
    }

    await clearUserApiProviderKey({
      userId: authUser.userId,
      providerId,
    });

    const payload = await buildApiServicesResponsePayload(authUser.userId);
    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    console.error("DELETE /api/user/api-services failed", error);
    return toRouteErrorResponse(error, "Failed to clear API service configuration.");
  }
}
