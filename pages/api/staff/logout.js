import { isSameOriginStaffRequest, staffPageHeaders, staffSessionCookie } from "../../../lib/staff-session";

export default function handler(req, res) {
  staffPageHeaders(res);
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }
  if (!isSameOriginStaffRequest(req)) return res.status(403).end();
  res.setHeader("Set-Cookie", staffSessionCookie(false));
  return res.redirect(303, "/login");
}
