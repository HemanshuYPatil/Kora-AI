import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const dnsResultOrder = process.env.NODE_DNS_RESULT_ORDER?.trim().toLowerCase() ?? "ipv4first";
    if (dnsResultOrder === "ipv4first" || dnsResultOrder === "verbatim") {
      const dns = await import("node:dns");
      dns.setDefaultResultOrder(dnsResultOrder);
    }
    await import("./sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

export const onRequestError = Sentry.captureRequestError;
