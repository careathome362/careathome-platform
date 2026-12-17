import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { newNonce, pageCsp } from "./lib/security/csp";

const NOTICE_PARAMS = ["message", "error"];
/** Fixed notices that arrive on purpose from outside: the payment provider's return pages and an old recovery link. */
const OUTSIDE_NOTICES = new Set([
  "Payment confirmation is being checked. Refresh to see the verified status.",
  "Checkout closed. Any completed payment will be confirmed by the provider.",
  "Please request a new recovery link.",
]);

/**
 * Notices (`?message=` / `?error=`) come only from the app's own redirects. A link from outside
 * (an email, a chat, another site) could otherwise put any sentence on a trusted page, so for
 * anything but a same-origin request the notice is dropped (content spoofing; see
 * docs/SECURITY_STANDARDS.md). Browsers send Sec-Fetch-Site on every navigation; a request
 * without it is treated as coming from outside.
 */
export function withoutForeignNotice(request: NextRequest) {
  const url = request.nextUrl;
  if (!NOTICE_PARAMS.some((name) => url.searchParams.has(name))) return null;
  if (request.headers.get("sec-fetch-site") === "same-origin") return null;
  if (
    !url.searchParams.has("error") &&
    OUTSIDE_NOTICES.has(url.searchParams.get("message") ?? "")
  )
    return null;
  const clean = url.clone();
  for (const name of NOTICE_PARAMS) clean.searchParams.delete(name);
  return NextResponse.redirect(clean, 303);
}

export function proxy(request: NextRequest) {
  const stripped = withoutForeignNotice(request);
  if (stripped) return stripped;
  if (
    request.nextUrl.pathname.startsWith("/dashboard") &&
    !getSessionCookie(request)
  )
    return NextResponse.redirect(new URL("/auth", request.url));
  // Each protected entrypoint additionally validates the actual session and RLS identity.
  // Next.js reads the nonce from the request's policy and puts it on its own scripts.
  const nonce = newNonce();
  const csp = pageCsp(nonce, { dev: process.env.NODE_ENV !== "production" });
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}
/** Every page, but not API routes, build files, the service worker or files with an extension. */
export const config = {
  matcher: [
    {
      source: "/((?!api/|_next/|sw\\.js|.*\\.[a-z0-9]+$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
