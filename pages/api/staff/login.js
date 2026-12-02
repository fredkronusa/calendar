import { isSameOriginStaffRequest, staffPageHeaders, staffPasswordMatches, staffSessionCookie } from "../../../lib/staff-session";

const windowMs = 60_000;
let windowEnds = 0;
let attempts = 0;

export const config = { api: { bodyParser: { sizeLimit: "4kb" } } };

export default function handler(req, res) {
  staffPageHeaders(res);
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }
  if (!isSameOriginStaffRequest(req) ||
      !req.headers["content-type"]?.startsWith("application/json")) {
    return res.status(403).json({ error: "Open the staff login page to sign in." });
  }
  if (!process.env.CUSTOMER_FOLLOW_UP_PASSWORD) {
    return res.status(503).json({ error: "Staff login has not been configured." });
  }

  const now = Date.now();
  if (now >= windowEnds) {
    attempts = 0;
    windowEnds = now + windowMs;
  }
  if (attempts >= 30) {
    res.setHeader("Retry-After", Math.ceil((windowEnds - now) / 1000));
    return res.status(429).json({ error: "Too many attempts. Try again in a minute." });
  }
  if (!staffPasswordMatches(req.body?.password)) {
    attempts += 1;
    return res.status(401).json({ error: "Incorrect staff password." });
  }

  res.setHeader("Set-Cookie", staffSessionCookie(true));
  return res.status(204).end();
}
