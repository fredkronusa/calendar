import { clickSendConfig, queueSms, readSmsRecipient } from "../../lib/clicksend";
import { getStaffSession } from "../../lib/staff-session";

// Prevent overlapping submissions for the same recipient within this server process.
const sending = new Set();
export const config = { api: { bodyParser: { sizeLimit: "8kb" } } };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }
  const session = getStaffSession(req);
  if (!session) return res.status(401).json({ error: "Sign in again to send an SMS." });
  if (req.headers["sec-fetch-site"] !== "same-origin" ||
      !req.headers["content-type"]?.startsWith("application/json")) {
    return res.status(403).json({ error: "Open the customer dashboard to send an SMS." });
  }

  const config = clickSendConfig();
  if (!config) return res.status(503).json({ error: "ClickSend is not configured." });
  const { ticket, text } = req.body ?? {};
  const phone = readSmsRecipient(ticket, config.signingKey + ":" + session);
  if (!phone) return res.status(403).json({ error: "Refresh the customer dashboard before sending." });
  if (typeof text !== "string" || !text.trim() || text.trim().length > 1000) {
    return res.status(400).json({ error: "Enter a message between 1 and 1,000 characters." });
  }

  if (sending.has(phone)) return res.status(409).json({ error: "An SMS for this number is already being submitted." });
  sending.add(phone);
  try {
    const signal = AbortSignal.timeout(15_000);
    const draft = text.trim();
    const identified = /k beauty house/i.test(draft) ? draft : `K Beauty House: ${draft}`;
    const message = `${identified} Reply STOP to opt out.`;
    if (await queueSms(phone, message, config, signal)) return res.status(202).json({ queued: true });
    return res.status(502).json({ error: "ClickSend did not confirm that the message was queued. Check ClickSend history." });
  } catch {
    return res.status(502).json({ error: "Could not confirm the send. Check ClickSend history before trying again." });
  } finally {
    sending.delete(phone);
  }
}
