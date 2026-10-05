import { body, json, route } from "@/lib/server/http";
import { authConfigured, HttpError, rateLimit, sessionCookie, verifyPassword } from "@/lib/server/security";
import { loginInput } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (request: Request) => {
  rateLimit("login", 10, 15 * 60 * 1000);

  if (!authConfigured()) {
    throw new HttpError(
      503,
      "Administrator authentication is not configured. Set ADMIN_PASSWORD (16+ characters) and SESSION_SECRET (32+ characters)."
    );
  }

  const { password } = loginInput.parse(await body(request));

  if (!verifyPassword(password)) {
    throw new HttpError(401, "Incorrect password.");
  }

  return json(
    { authenticated: true },
    200,
    { "Set-Cookie": sessionCookie() }
  );
});
