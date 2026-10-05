import { authStatus, state } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Keep workspace state on the same deployment and session system as login.
// The previous route proxied to an external admin-state service, which made
// a successful local login unusable when that service was unavailable.
export const GET = state;
