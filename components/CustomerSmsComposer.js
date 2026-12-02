import { useState } from "react";

export const appointmentTime = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Australia/Melbourne",
});

const optOut = "Reply STOP to opt out.";

export function getSmsTemplates({ firstName, nextAppointment }) {
  const greeting = firstName ? `Hi ${firstName}` : "Hi there";
  const intro = `${greeting}, it’s K Beauty House.`;
  const templates = [
    { id: "extensions", label: "Lash extension check-in", text: `${intro} How are your lash extensions going? Are you happy with how they’re looking and holding up? Feel free to reply if you have any questions.` },
    { id: "lift", label: "Lash lift check-in", text: `${intro} How are you liking your lash lift? We’d love to hear how it’s settled in. Just reply here if you have any questions.` },
    { id: "return", label: "Ready for another visit?", text: `${intro} If you’re ready for a lash refresh, we’d love to see you again. Reply here and we can help you find a time.` },
  ];

  if (nextAppointment && nextAppointment.started > Date.now()) {
    const when = appointmentTime.format(nextAppointment.started);
    const service = nextAppointment.service ? `${nextAppointment.service} appointment` : "appointment";
    templates.push({
      id: "reminder",
      label: "Upcoming appointment reminder",
      text: `${intro} A quick reminder that your ${service} is on ${when}. See you soon!`,
    });
  }

  return templates;
}

export default function CustomerSmsComposer({ customer, queued, onQueued }) {
  const templates = getSmsTemplates(customer);
  const service = customer.service || "";
  const initialId = /\blift\b/i.test(service) ? "lift" : /\bextensions?\b/i.test(service) ? "extensions" : "return";
  const [templateId, setTemplateId] = useState(initialId);
  const [draft, setDraft] = useState(() => templates.find(({ id }) => id === initialId).text);
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  const message = draft.trim() && (templateId === "reminder" ? draft.trim() : `${draft.trim()} ${optOut}`);

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(`${label} copied.`);
    } catch {
      setStatus(`Couldn’t copy the ${label.toLowerCase()} automatically. Select and copy it manually.`);
    }
  }

  async function sendMessage() {
    setSending(true);
    setStatus("");
    try {
      const response = await fetch("/api/customer-sms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket: customer.smsTicket, text: draft }),
      });
      const result = await response.json();
      if (response.ok && result.queued) {
        onQueued();
        setStatus("SMS queued by ClickSend.");
      } else {
        setStatus(result.error || "Could not confirm the send. Check ClickSend history.");
      }
    } catch {
      setStatus("Could not confirm the send. Check ClickSend history before trying again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="follow-up-composer" aria-label="Text customer">
      <p><strong>{customer.name || "Customer"}</strong> · {customer.phone}</p>
      <label>
        SMS template
        <select value={templateId} onChange={(event) => {
          const template = templates.find(({ id }) => id === event.target.value);
          setTemplateId(template.id);
          setDraft(template.text);
          setStatus("");
        }}>
          {templates.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label>
        Message
        <textarea rows={4} value={draft} onChange={(event) => {
          setDraft(event.target.value);
          setStatus("");
        }} />
      </label>
      {customer.smsTicket && (
        <button type="button" disabled={!draft.trim() || draft.trim().length > 1000 || sending || queued} onClick={sendMessage}>
          {sending ? "Submitting…" : "Send SMS via ClickSend"}
        </button>
      )}
      <div className="follow-up-copy-actions">
        <button type="button" disabled={!message} onClick={() => copyText(message, "Draft")}>Copy SMS draft</button>
        <button type="button" disabled={!customer.name} onClick={() => copyText(customer.name, "Name")}>Copy name</button>
        <button type="button" disabled={!customer.phone} onClick={() => copyText(customer.phone, "Phone number")}>Copy phone number</button>
      </div>
      <span role="status">{status}</span>
    </section>
  );
}
