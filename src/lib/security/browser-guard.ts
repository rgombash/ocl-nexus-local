/**
 * Protects the login-free local dashboard from other web pages.
 *
 * - DNS rebinding: only accept Host values that an outside domain can't fake
 *   (localhost, an IP address, or a name listed in NEXUS_ALLOWED_HOSTS).
 * - Cross-site requests: state-changing requests that carry an Origin must
 *   come from the same origin. Browsers always send it cross-origin; CLI
 *   clients usually send none.
 *
 * Runs in Edge middleware, so no Node.js APIs.
 */

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

/** Returns why the request must be refused, or null if it is fine. */
export function checkBrowserRequest(method: string, headers: Headers): string | null {
  let host: URL;
  try {
    host = new URL(`http://${headers.get("host") ?? ""}`);
  } catch {
    return "Host not allowed";
  }

  const name = host.hostname;
  const allowed = (process.env.NEXUS_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase());
  const isIpv6 = name.startsWith("[");
  if (name !== "localhost" && !isIpv6 && !IPV4.test(name) && !allowed.includes(name)) {
    return "Host not allowed. Add it to NEXUS_ALLOWED_HOSTS if this is intended.";
  }

  const origin = headers.get("origin");
  if (SAFE_METHODS.includes(method) || origin === null) return null;

  try {
    if (new URL(origin).host === host.host) return null;
  } catch {
    // "null" or malformed origin
  }
  return "Cross-origin request blocked";
}
