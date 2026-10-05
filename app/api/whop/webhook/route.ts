import { createHmac, timingSafeEqual } from "crypto";

/**
 * Verify Whop webhook signature using Standard Webhooks v1 specification.
 * Whop sends these headers:
 * - webhook-id: unique event identifier
 * - webhook-timestamp: Unix timestamp
 * - webhook-signature: v1,<base64-encoded-hmac-sha256>
 *
 * The signature is computed over: "{webhook-id}.{webhook-timestamp}.{raw-body}"
 * using HMAC-SHA256 with the base64-decoded webhook secret.
 */
function verifyWhopSignature(
  webhookId: string,
  timestamp: string,
  signature: string,
  rawBody: string,
  secret: string
): boolean {
  try {
    // Construct the message to verify: "id.timestamp.body"
    const message = `${webhookId}.${timestamp}.${rawBody}`;

    // Decode the base64 secret
    const secretBuffer = Buffer.from(secret, "base64");

    // Compute HMAC-SHA256
    const hmac = createHmac("sha256", secretBuffer);
    hmac.update(message);
    const computed = hmac.digest("base64");

    // Extract the signature value from the header (format: "v1,<signature>")
    const signatureParts = signature.split(",");
    if (signatureParts.length !== 2 || signatureParts[0] !== "v1") {
      return false;
    }
    const provided = signatureParts[1];

    // Constant-time comparison to prevent timing attacks
    return timingSafeEqual(
      Buffer.from(computed),
      Buffer.from(provided)
    );
  } catch (err) {
    // If anything fails (e.g., base64 decode), return false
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
    // Read raw body as string for signature verification
    const rawBody = await request.text();

    if (!rawBody) {
      return Response.json(
        { error: "Empty request body" },
        { status: 400 }
      );
    }

    // Extract Standard Webhooks headers
    const webhookId = request.headers.get("webhook-id");
    const webhookTimestamp = request.headers.get("webhook-timestamp");
    const webhookSignature = request.headers.get("webhook-signature");

    if (!webhookId || !webhookTimestamp || !webhookSignature) {
      console.warn("Whop webhook: Missing Standard Webhooks headers", {
        webhookId: !!webhookId,
        webhookTimestamp: !!webhookTimestamp,
        webhookSignature: !!webhookSignature,
      });
      return Response.json(
        { error: "Missing webhook headers" },
        { status: 401 }
      );
    }

    // Get webhook secret from environment (must be base64-encoded)
    const webhookSecret = process.env.WHOP_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error("Whop webhook: WHOP_WEBHOOK_SECRET not configured");
      return Response.json(
        { error: "Webhook secret not configured" },
        { status: 500 }
      );
    }

    // Verify the signature using Standard Webhooks v1
    const isValid = verifyWhopSignature(
      webhookId,
      webhookTimestamp,
      webhookSignature,
      rawBody,
      webhookSecret
    );

    if (!isValid) {
      console.warn("Whop webhook: Invalid signature", { webhookId });
      return Response.json(
        { error: "Invalid webhook signature" },
        { status: 401 }
      );
    }

    // Parse the verified webhook payload
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody);
    } catch (err) {
      console.error("Whop webhook: Failed to parse JSON payload", {
        error: err instanceof Error ? err.message : String(err),
      });
      return Response.json(
        { error: "Invalid JSON payload" },
        { status: 400 }
      );
    }

    // Log event type and ID for debugging (avoid logging sensitive customer/payment details)
    const eventType = typeof payload.type === "string" ? payload.type : "unknown";
    const eventId = typeof payload.id === "string" ? payload.id : "unknown";

    console.log("Whop webhook verified", {
      type: eventType,
      id: eventId,
      timestamp: new Date().toISOString(),
    });

    // TODO: Process the webhook event idempotently
    // For now, just acknowledge receipt of the valid webhook.
    // Later:
    // 1. Store the event with webhook ID for deduplication
    // 2. Check if this event ID has already been processed
    // 3. Route payment.succeeded events to order reconciliation logic
    // 4. Persist the event state for audit/retry purposes

    return Response.json(
      {
        success: true,
        message: "Webhook verified and received",
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Whop webhook: Unexpected error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return Response.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
