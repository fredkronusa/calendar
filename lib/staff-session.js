import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const sessionLifetimeSeconds = 8 * 60 * 60;

function cookieName() {
  return process.env.NODE_ENV === "production" ? "__Host-kbeauty_staff" : "kbeauty_staff";
}

function signature(payload, password) {
  return createHmac("sha256", password).update("staff-session:" + payload).digest();
}

export function staffPasswordMatches(supplied) {
  const password = process.env.CUSTOMER_FOLLOW_UP_PASSWORD;
  if (!password || typeof supplied !== "string" || supplied.length > 1024) return false;
  const digest = (value) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(supplied), digest(password));
}

export function staffSessionCookie(active) {
  let value = "";
  if (active) {
    const expires = Math.floor(Date.now() / 1000) + sessionLifetimeSeconds;
    const payload = expires + "." + randomBytes(24).toString("base64url");
    value = payload + "." + signature(payload, process.env.CUSTOMER_FOLLOW_UP_PASSWORD).toString("base64url");
  }
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${cookieName()}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${active ? sessionLifetimeSeconds : 0}${secure}`;
}

export function getStaffSession(req) {
  const password = process.env.CUSTOMER_FOLLOW_UP_PASSWORD;
  const token = req.cookies?.[cookieName()];
  if (!password || typeof token !== "string") return null;
  const match = /^(\d{10,11})\.([\w-]{32})\.([\w-]{43})$/.exec(token);
  if (!match) return null;
  const [, expires, nonce, signed] = match;
  if (Number(expires) <= Math.floor(Date.now() / 1000)) return null;
  const expected = signature(expires + "." + nonce, password);
  return timingSafeEqual(Buffer.from(signed, "base64url"), expected) ? nonce : null;
}

export function staffPageHeaders(res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
}

export function isSameOriginStaffRequest(req) {
  const fetchSite = req.headers["sec-fetch-site"];
  if (fetchSite !== undefined) return fetchSite === "same-origin";

  const origin = req.headers.origin;
  const host = req.headers.host;
  if (typeof origin !== "string" || typeof host !== "string") return false;

  const httpsOrigin = `https://${host}`;
  const localHttp = process.env.NODE_ENV !== "production" &&
    /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
  return origin === httpsOrigin || (localHttp && origin === `http://${host}`);
}
