import { createHmac, timingSafeEqual } from "crypto";

export const runtime = "nodejs";

function verifyWhopSignature(
  webhookId: string,
  timestamp: string,
  signatureHeader: string,
  rawBody: string,
  webhookSecret: string
): boolean {
  try {
    // Whop's SDK base64-encodes the complete dashboard secret before
    // passing it to its Standard Webhooks verifier. That means the HMAC
    // key material is the complete raw secret string (for example ws_...),
    // not a base64-decoded suffix.
    const secret = webhookSecret.trim();
    if (!secret) return false;

    const message = `${webhookId}.${timestamp}.${rawBody}`;
    const expected = createHmac("sha256", Buffer.from(secret, "utf8"))
      .update(message, "utf8")
      .digest("base64");

    // Multiple v1 signatures may be present during key rotation.
    const candidates = signatureHeader
      .split(/\s+/)
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const comma = part.indexOf(",");
        if (comma === -1 || part.slice(0, comma) !== "v1") return null;
        return part.slice(comma + 1);
      })
      .filter((value): value is string => Boolean(value));

    const expectedBuffer = Buffer.from(expected, "utf8");

    return candidates.some((candidate) => {
      const candidateBuffer = Buffer.from(candidate, "utf8");
      return (
        candidateBuffer.length === expectedBuffer.length &&
        timingSafeEqual(candidateBuffer, expectedBuffer)
      );
    });
  } catch {
    return false;
  }
}

export async function GET() {
  return Response.json({
    status: "ok",
    message: "Whop webhook endpoint is working",
  });
}

export async function POST(request: Request) {
  try {
    const webhookSecret = process.env.WHOP_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error("Whop webhook: WHOP_WEBHOOK_SECRET is not configured");
      return Response.json(
        { error: "Webhook configuration missing" },
        { status: 500 }
      );
    }

    const rawBody = await request.text();
    if (!rawBody) {
      return Response.json({ error: "Empty request body" }, { status: 400 });
    }

    const webhookId = request.headers.get("webhook-id");
    const webhookTimestamp = request.headers.get("webhook-timestamp");
    const webhookSignature = request.headers.get("webhook-signature");

    if (!webhookId || !webhookTimestamp || !webhookSignature) {
      console.warn("Whop webhook: missing signature headers");
      return Response.json(
        { error: "Missing webhook headers" },
        { status: 401 }
      );
    }

    const valid = verifyWhopSignature(
      webhookId,
      webhookTimestamp,
      webhookSignature,
      rawBody,
      webhookSecret
    );

    if (!valid) {
      console.warn("Whop webhook: invalid signature", { webhookId });
      return Response.json(
        { error: "Invalid webhook signature" },
        { status: 401 }
      );
    }

    let event: Record<string, unknown>;
    try {
      event = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    console.log("Whop webhook verified", {
      type: typeof event.type === "string" ? event.type : "unknown",
      id: typeof event.id === "string" ? event.id : webhookId,
    });

    return Response.json({ success: true, received: true }, { status: 200 });
  } catch (error) {
    console.error("Whop webhook: unexpected error", {
      error: error instanceof Error ? error.message : String(error),
    });
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
