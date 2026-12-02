import { createHmac, timingSafeEqual } from "node:crypto";

export function australianMobile(value) {
  if (typeof value !== "string") return "";
  const digits = value.replace(/[\s().-]/g, "").replace(/^04/, "+614").replace(/^614/, "+614");
  return /^\+614\d{8}$/.test(digits) ? digits : "";
}

export function clickSendConfig() {
  const { CLICKSEND_USERNAME, CLICKSEND_API_KEY, CLICKSEND_FROM, CUSTOMER_FOLLOW_UP_PASSWORD } = process.env;
  const from = australianMobile(CLICKSEND_FROM);
  if (!from || !CLICKSEND_USERNAME || !CLICKSEND_API_KEY || !CUSTOMER_FOLLOW_UP_PASSWORD) return null;

  return {
    from,
    authorization: `Basic ${Buffer.from(`${CLICKSEND_USERNAME}:${CLICKSEND_API_KEY}`).toString("base64")}`,
    signingKey: CUSTOMER_FOLLOW_UP_PASSWORD,
  };
}

function sign(payload, key) {
  return createHmac("sha256", key).update("customer-sms:" + payload).digest();
}

export function createSmsRecipient(customer, key) {
  const phone = australianMobile(customer.phone);
  if (!phone) return null;
  const payload = Buffer.from(JSON.stringify({ phone, expires: Date.now() + 15 * 60_000 })).toString("base64url");
  return payload + "." + sign(payload, key).toString("base64url");
}

export function readSmsRecipient(ticket, key) {
  if (typeof ticket !== "string" || !/^[\w-]{1,256}\.[\w-]{43}$/.test(ticket)) return "";
  const [payload, signature] = ticket.split(".");
  const supplied = Buffer.from(signature, "base64url");
  if (!timingSafeEqual(supplied, sign(payload, key))) return "";
  const { phone, expires } = JSON.parse(Buffer.from(payload, "base64url").toString());
  return expires > Date.now() ? australianMobile(phone) : "";
}

export async function queueSms(phone, message, config, signal) {
  const response = await fetch("https://rest.clicksend.com/v3/sms/send", {
    headers: { Authorization: config.authorization, "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify({
      messages: [{ source: "sdk", from: config.from, to: phone, body: message }],
    }),
    redirect: "error",
    signal,
  });
  if (!response.ok) throw new Error("ClickSend request failed.");
  const { response_code, data } = await response.json();
  const queued = data?.messages?.[0];
  return response_code === "SUCCESS" && data?.queued_count === 1 && queued?.status === "SUCCESS";
}
