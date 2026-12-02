const dayMs = 86_400_000;
const visitLimit = 1000;
const businessDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Australia/Melbourne",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const isoDate = (day) => new Date(day * dayMs).toISOString().slice(0, 10);
const dayNumber = (date) => Date.parse(businessDate.format(date)) / dayMs;

async function getAppointments(firstDay, lastDay, authorization, signal) {
  const url = new URL("https://acuityscheduling.com/api/v1/appointments");
  url.search = new URLSearchParams({
    minDate: isoDate(firstDay),
    maxDate: isoDate(lastDay),
    excludeForms: "true",
    max: String(visitLimit),
  });

  const response = await fetch(url, { headers: { Authorization: authorization }, signal });
  if (!response.ok) throw new Error(`Acuity returned HTTP ${response.status}`);

  const appointments = await response.json();
  if (!Array.isArray(appointments)) throw new Error("Unexpected Acuity response");
  if (appointments.length < visitLimit) return appointments;
  if (firstDay === lastDay) throw new Error("Acuity returned a full page for one day");

  // Acuity has no offset for this endpoint. Split full date ranges to avoid dropping visits.
  const midpoint = Math.floor((firstDay + lastDay) / 2);
  const earlier = await getAppointments(firstDay, midpoint, authorization, signal);
  const later = await getAppointments(midpoint + 1, lastDay, authorization, signal);
  return [...earlier, ...later];
}

function customerIdentity({ email, phone, firstName, lastName }) {
  const normalizedEmail = email?.trim().toLowerCase();
  const normalizedPhone = phone?.replace(/\D/g, "");
  const name = [firstName, lastName].filter(Boolean).join(" ").trim().toLowerCase();
  return normalizedEmail || (normalizedPhone && name && `${normalizedPhone}:${name}`);
}

const noteText = (notes) => typeof notes === "string" ? notes.trim() : "";

export function findOverdueCustomers(appointments, now, clients = [], upcoming = []) {
  const today = dayNumber(now);
  const latestVisits = new Map();
  const nextVisits = new Map();
  const clientNotes = new Map();
  const clientPhones = new Map();

  for (const appointment of upcoming) {
    const started = Date.parse(appointment.datetime);
    if (appointment.canceled || appointment.noShow || !(started > now.getTime())) continue;
    const customer = customerIdentity(appointment);
    if (!customer || nextVisits.get(customer)?.started <= started) continue;
    nextVisits.set(customer, { started, service: appointment.type || "" });
  }

  for (const client of clients) {
    const customer = customerIdentity(client);
    if (!customer) continue;
    const phone = client.phone?.trim();
    if (phone && !clientPhones.has(customer)) clientPhones.set(customer, phone);

    const note = noteText(client.notes);
    if (!note) continue;
    const notes = clientNotes.get(customer) ?? new Set();
    notes.add(note);
    clientNotes.set(customer, notes);
  }

  for (const appointment of appointments) {
    if (appointment.canceled || appointment.noShow) continue;

    const started = Date.parse(appointment.datetime);
    const ended = started + (Number(appointment.duration) || 0) * 60_000;
    if (!Number.isFinite(started) || ended > now.getTime()) continue;

    const name = [appointment.firstName, appointment.lastName].filter(Boolean).join(" ").trim();
    const customer = customerIdentity(appointment);
    if (!customer) continue;

    const previous = latestVisits.get(customer);
    if (previous && previous.started >= started) {
      previous.visitCount += 1;
      continue;
    }

    latestVisits.set(customer, {
      id: appointment.id,
      started,
      name,
      firstName: appointment.firstName?.trim() || "",
      service: appointment.type || "",
      visitCount: (previous?.visitCount ?? 0) + 1,
      appointmentNote: noteText(appointment.notes),
      appointmentPhone: appointment.phone?.trim() || "",
    });
  }

  return Array.from(latestVisits, ([customer, { started, appointmentNote, appointmentPhone, visitCount, ...visit }]) => {
    const lastVisit = dayNumber(new Date(started));
    const profileNote = Array.from(clientNotes.get(customer) ?? []).join("\n");
    return {
      ...visit,
      lastVisit: isoDate(lastVisit),
      daysSinceVisit: today - lastVisit,
      pastVisitCount: visitCount - 1,
      profileNote,
      appointmentNote,
      phone: clientPhones.get(customer) || appointmentPhone,
      nextAppointment: nextVisits.get(customer) ?? null,
    };
  })
    .filter(({ daysSinceVisit }) => daysSinceVisit > 15)
    .sort((a, b) => a.daysSinceVisit - b.daysSinceVisit || a.name.localeCompare(b.name));
}

async function getClients(authorization, signal) {
  try {
    const response = await fetch("https://acuityscheduling.com/api/v1/clients", {
      headers: { Authorization: authorization },
      signal,
    });
    if (!response.ok) return null;
    const clients = await response.json();
    return Array.isArray(clients) ? clients : null;
  } catch {
    return null;
  }
}

export async function getCustomerFollowUp(now = new Date()) {
  const { ACUITY_USER_ID, ACUITY_API_KEY } = process.env;
  if (!ACUITY_USER_ID || !ACUITY_API_KEY) throw new Error("Acuity credentials are missing");

  const today = dayNumber(now);
  const historyStart = new Date(today * dayMs);
  const dayOfMonth = historyStart.getUTCDate();
  historyStart.setUTCDate(1);
  historyStart.setUTCMonth(historyStart.getUTCMonth() - 6);
  const lastDayOfMonth = new Date(Date.UTC(
    historyStart.getUTCFullYear(), historyStart.getUTCMonth() + 1, 0,
  )).getUTCDate();
  historyStart.setUTCDate(Math.min(dayOfMonth, lastDayOfMonth));
  const firstDay = historyStart.getTime() / dayMs;
  const authorization = `Basic ${Buffer.from(`${ACUITY_USER_ID}:${ACUITY_API_KEY}`).toString("base64")}`;
  const signal = AbortSignal.timeout(55_000);
  const clientRequest = getClients(authorization, signal);
  const upcomingRequest = getAppointments(today, today + 90, authorization, AbortSignal.timeout(12_000))
    .catch(() => null);
  const appointments = [];
  // Read at most four date ranges at a time to keep large histories responsive.
  for (let start = firstDay; start <= today + 1; start += 112) {
    const ranges = Array.from({ length: 4 }, (_, index) => start + index * 28)
      .filter((day) => day <= today + 1);
    const batches = await Promise.all(ranges.map((day) =>
      getAppointments(day, Math.min(day + 27, today + 1), authorization, signal)));
    appointments.push(...batches.flat());
  }
  const [clients, upcoming] = await Promise.all([clientRequest, upcomingRequest]);
  return {
    customers: findOverdueCustomers(appointments, now, clients ?? [], [...appointments, ...(upcoming ?? [])]),
    historyStart: isoDate(firstDay),
    profileNotesAvailable: clients !== null,
    upcomingAvailable: upcoming !== null,
  };
}
