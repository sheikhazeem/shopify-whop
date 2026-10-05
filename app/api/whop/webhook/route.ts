import Whop from "@whop/sdk";

export async function GET() {
  return Response.json({
    status: "ok",
    message: "Whop webhook endpoint is working",
  });
}

export async function POST(request: Request) {
  try {
    // Get credentials from environment
    const apiKey = process.env.WHOP_API_KEY;
    const webhookSecret = process.env.WHOP_WEBHOOK_SECRET;

    if (!apiKey || !webhookSecret) {
      console.error("Whop webhook: Missing configuration (API key or webhook secret)");
      return Response.json(
        { error: "Webhook configuration missing" },
        { status: 500 }
      );
    }

    // Initialize Whop SDK with credentials
    const whop = new Whop({
      apiKey,
      webhookKey: Buffer.from(webhookSecret).toString("base64"),
    });

    // Read raw body for webhook verification
    const rawBody = await request.text();

    if (!rawBody) {
      return Response.json(
        { error: "Empty request body" },
        { status: 400 }
      );
    }

    // Convert request headers to plain object for Whop SDK
    const headers = Object.fromEntries(request.headers.entries());

    try {
      // Verify webhook signature and unwrap the event using official Whop SDK
      const event = whop.webhooks.unwrap(rawBody, { headers });

      // Log event metadata for debugging (avoid logging sensitive data)
      console.log("Whop webhook verified", {
        type: event.type,
        id: event.id,
        timestamp: new Date().toISOString(),
      });

      // TODO: Process verified webhook event
      // For now, acknowledge receipt of valid webhook.
      // Later:
      // 1. Store event with ID for deduplication
      // 2. Check if this event ID has already been processed
      // 3. Route payment.succeeded events to order reconciliation
      // 4. Persist event state for audit/retry purposes

      return Response.json(
        {
          success: true,
          received: true,
        },
        { status: 200 }
      );
    } catch (verifyError) {
      // Signature verification failed
      console.error("Whop webhook signature verification failed", {
        error: verifyError instanceof Error ? verifyError.message : String(verifyError),
      });
      return Response.json(
        { error: "Invalid webhook signature" },
        { status: 401 }
      );
    }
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
