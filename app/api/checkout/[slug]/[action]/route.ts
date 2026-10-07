export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { publicCheckoutHandler } from "@/lib/server/api";
import { signedProviderRoute } from "@/lib/server/http";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

const publicCheckout = signedProviderRoute(publicCheckoutHandler);

async function withCors(request: Request) {
  const response = await publicCheckout(request);
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders)) headers.set(key, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export { withCors as GET, withCors as POST };
