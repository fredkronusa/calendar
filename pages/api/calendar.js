import { startOfWeek, addDays, format } from "date-fns";
import { getStaffSession, staffPageHeaders } from "../../lib/staff-session";

export default async function handler(request, response) {
  staffPageHeaders(response);
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).end();
  }
  if (!getStaffSession(request)) return response.status(401).json({ error: "Staff sign-in is required." });

  const { ACUITY_USER_ID, ACUITY_API_KEY } = process.env;

  if (!ACUITY_USER_ID || !ACUITY_API_KEY) {
    return response.status(500).json({ error: "Acuity credentials are missing." });
  }

  const weekStart = startOfWeek(new Date(), { weekStartsOn: 2 });
  const weekFinish = addDays(weekStart, 14);
  const url = new URL("https://acuityscheduling.com/api/v1/appointments");
  url.search = new URLSearchParams({
    calendarID: "4902653",
    direction: "ASC",
    excludeForms: "true",
    minDate: format(weekStart, "MMMM dd',' yyyy"),
    maxDate: format(weekFinish, "MMMM dd',' yyyy"),
  });

  const credentials = Buffer.from(`${ACUITY_USER_ID}:${ACUITY_API_KEY}`).toString("base64");

  try {
    const upstream = await fetch(url, {
      headers: { Authorization: `Basic ${credentials}` },
      signal: AbortSignal.timeout(15_000),
    });

    if (!upstream.ok) {
      return response.status(502).json({ error: "Acuity could not return appointments." });
    }

    const appointments = await upstream.json();
    const results = appointments.map((item) => ({
      datetime: item.datetime,
      duration: item.duration,
      name: `${item.firstName} ${item.lastName}`,
      id: item.id,
      type: item.type,
    }));

    return response.status(200).json({ results });
  } catch {
    return response.status(502).json({ error: "Acuity could not return appointments." });
  }
}
