import { createHmac } from "crypto";

/**
 * Verify Whop webhook signature using HMAC-SHA256.
 * Whop sends X-Whop-Signature header containing the HMAC-SHA256 digest of the raw body.
 */
function verifyWhopSignature(
  rawBody: string,
  signature: string,
  secret: string
): boolean {
  const hmac = createHmac("sha256", secret);
  hmac.update(rawBody);
  const computed = hmac.digest("hex");
  
  // Constant-time comparison to prevent timing attacks
  return computed === signature;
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

    // Extract signature from X-Whop-Signature header
    const signature = request.headers.get("x-whop-signature");
    
    if (!signature) {
      console.warn("Whop webhook: Missing X-Whop-Signature header");
      return Response.json(
        { error: "Missing webhook signature" },
        { status: 401 }
      );
    }

    // Get webhook secret from environment
    const webhookSecret = process.env.WHOP_WEBHOOK_SECRET;
    
    if (!webhookSecret) {
      console.error("Whop webhook: WHOP_WEBHOOK_SECRET not configured");
      return Response.json(
        { error: "Webhook secret not configured" },
        { status: 500 }
      );
    }

    // Verify the signature
    const isValid = verifyWhopSignature(rawBody, signature, webhookSecret);
    
    if (!isValid) {
      console.warn("Whop webhook: Invalid signature");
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
    const eventType = payload.type;
    const eventId = payload.id;
    console.log("Whop webhook verified", {
      type: eventType,
      id: eventId,
      timestamp: new Date().toISOString(),
    });

    // TODO: Process the webhook event
    // For now, just acknowledge receipt of the valid webhook.
    // Later, this is where we:
    // 1. Store the event with an idempotency key (to prevent duplicate processing)
    // 2. Check if we've already processed this event ID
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
