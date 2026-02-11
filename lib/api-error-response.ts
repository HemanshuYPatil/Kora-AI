import { NextResponse } from "next/server";

const CONVEX_NETWORK_ERROR_CODES = new Set([
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_CONNECT_ERROR",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_SOCKET",
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "EAI_AGAIN",
]);

function getErrorCode(value: unknown): string {
  if (!value || typeof value !== "object") {
    return "";
  }
  const code = (value as { code?: unknown }).code;
  return typeof code === "string" ? code : "";
}

function getErrorMessage(value: unknown): string {
  if (!value || typeof value !== "object") {
    return "";
  }
  const message = (value as { message?: unknown }).message;
  return typeof message === "string" ? message : "";
}

function hasConvexNetworkSignals(error: unknown): boolean {
  let current: unknown = error;
  let safety = 0;

  while (current && safety < 6) {
    const code = getErrorCode(current);
    if (code && CONVEX_NETWORK_ERROR_CODES.has(code)) {
      return true;
    }

    const message = getErrorMessage(current).toLowerCase();
    if (
      message.includes("connect timeout") ||
      message.includes("fetch failed") ||
      message.includes("und_err_connect_timeout")
    ) {
      return true;
    }

    current = (current as { cause?: unknown }).cause;
    safety += 1;
  }

  return false;
}

export function toRouteErrorResponse(error: unknown, fallbackMessage: string) {
  if (hasConvexNetworkSignals(error)) {
    return NextResponse.json(
      {
        error:
          "Convex is temporarily unreachable. Check network access and NEXT_PUBLIC_CONVEX_URL, then retry.",
        code: "CONVEX_UNAVAILABLE",
      },
      { status: 503 }
    );
  }

  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}

