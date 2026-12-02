import { Fragment, useState } from "react";
import Head from "next/head";
import CustomerSmsComposer, { appointmentTime } from "../components/CustomerSmsComposer";

const dateFormat = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export async function getServerSideProps({ req, res }) {
  const { getStaffSession, staffPageHeaders } = await import("../lib/staff-session");
  staffPageHeaders(res);
  const session = getStaffSession(req);
  if (!session) return { redirect: { destination: "/login", permanent: false } };

  try {
    const { getCustomerFollowUp } = await import("../lib/customer-follow-up");
    const { clickSendConfig, createSmsRecipient } = await import("../lib/clicksend");
    const now = new Date();
    const followUp = await getCustomerFollowUp(now);
    const isLoopback = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket?.remoteAddress);
    if (process.env.NODE_ENV === "development" && isLoopback) {
      const today = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Australia/Melbourne",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(now);
      const daysSinceVisit = 31;
      const lastVisit = new Date(Date.parse(today) - daysSinceVisit * 86_400_000).toISOString().slice(0, 10);
      followUp.customers.unshift({
        id: "sms-test-customer",
        isTest: true,
        name: "Frederico Cruz",
        firstName: "Frederico",
        phone: "+61433590500",
        lastVisit,
        service: "<Master> Korean Keratin Lash Lift & Tint with Master technician",
        daysSinceVisit,
        pastVisitCount: 0,
        profileNote: "test",
        appointmentNote: "",
        nextAppointment: null,
      });
    }
    const config = clickSendConfig();
    if (config) {
      followUp.customers = followUp.customers.map((customer) => ({
        ...customer,
        smsTicket: customer.isTest || followUp.profileNotesAvailable
          ? createSmsRecipient(customer, config.signingKey + ":" + session)
          : null,
      }));
    }
    return { props: { ...followUp, staffSignedIn: true } };
  } catch {
    res.statusCode = 502;
    return { props: { staffSignedIn: true, error: "Could not load appointment history. Refresh to try again." } };
  }
}

const stopWord = /\b\w*stop\w*\b/i;
const stopHighlight = new RegExp(`(${stopWord.source})`, "gi");

function Note({ text }) {
  return <div>{text.split(stopHighlight).map((part, index) =>
    index % 2 === 1 ? <mark className="follow-up-stop" key={index}>{part}</mark> : part
  )}</div>;
}

export default function Customers({ customers = [], historyStart, profileNotesAvailable, upcomingAvailable, error }) {
  const [query, setQuery] = useState("");
  const [stopFilter, setStopFilter] = useState("all");
  const [appointmentFilter, setAppointmentFilter] = useState("all");
  const [singleVisitOnly, setSingleVisitOnly] = useState(false);
  const [firstVisitFollowUp, setFirstVisitFollowUp] = useState(false);
  const [composerId, setComposerId] = useState(null);
  const [queuedCustomers, setQueuedCustomers] = useState({});
  const normalizedQuery = query.trim().toLowerCase();
  const visible = customers.filter(({ name, profileNote, appointmentNote, daysSinceVisit, pastVisitCount, nextAppointment, isTest }) => {
    const hasStop = stopWord.test(profileNote) || stopWord.test(appointmentNote);
    const bookingStatus = nextAppointment ? "booked" : upcomingAvailable || isTest ? "unbooked" : "unknown";
    const matchesVisitFilters = firstVisitFollowUp
      ? daysSinceVisit > 15 && bookingStatus === "unbooked" && pastVisitCount === 0
      : daysSinceVisit >= 30 &&
        (appointmentFilter === "all" || appointmentFilter === bookingStatus) &&
        (!singleVisitOnly || pastVisitCount === 0);
    return matchesVisitFilters && name.toLowerCase().includes(normalizedQuery) &&
      (stopFilter === "all" || hasStop === (stopFilter === "contains"));
  });
  const overdue = customers.filter(({ daysSinceVisit }) => daysSinceVisit >= 30).length;
  const newlyOverdue = customers.filter(({ daysSinceVisit }) => daysSinceVisit === 30).length;

  return (
    <main className="follow-up">
      <Head><title>Customer follow-up | Calendar</title></Head>
      <a className="follow-up-link" href="/calendar">← Calendar</a>
      <h1>Customer follow-up</h1>
      {error ? <p role="alert">{error}</p> : (
        <>
          <p>{firstVisitFollowUp
            ? "Customers whose first recorded visit was more than 15 days ago, with no booking in the next 90 days."
            : "Customers whose last visit was at least 30 days ago."} History starts {dateFormat.format(new Date(historyStart))}.</p>
          <p className="follow-up-summary"><strong>{overdue}</strong> at 30 days or more <span aria-hidden="true">·</span> <strong>{newlyOverdue}</strong> reached 30 days today</p>
          {customers.length > 0 && <label className="follow-up-search">
            Search by customer name
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>}
          {customers.length > 0 && (
            <fieldset className="follow-up-filters">
              <legend>Filter customers</legend>
              <label>
                Notes
                <select value={stopFilter} onChange={(event) => setStopFilter(event.target.value)}>
                  <option value="all">Any notes</option>
                  <option value="contains">Contain STOP</option>
                  <option value="without">Don’t contain STOP</option>
                </select>
              </label>
              <label>
                Next appointment
                <select value={firstVisitFollowUp ? "unbooked" : appointmentFilter} disabled={firstVisitFollowUp} onChange={(event) => setAppointmentFilter(event.target.value)}>
                  <option value="all">Any booking status</option>
                  <option value="booked">Appointment booked</option>
                  <option value="unbooked">No appointment booked</option>
                </select>
              </label>
              <label>
                <input type="checkbox" checked={firstVisitFollowUp || singleVisitOnly} disabled={firstVisitFollowUp} onChange={(event) => setSingleVisitOnly(event.target.checked)} />
                No visits before last appointment
              </label>
              <label>
                <input type="checkbox" checked={firstVisitFollowUp} onChange={(event) => setFirstVisitFollowUp(event.target.checked)} />
                First-visit follow-up (over 15 days, no booking)
              </label>
            </fieldset>
          )}
          {!profileNotesAvailable && <p role="status">Acuity client notes could not be loaded. Last-visit notes are shown where available.</p>}
          {!upcomingAvailable && <p role="status">Some upcoming bookings couldn’t be checked. Customers with unknown booking status appear under Any booking status.</p>}
          {visible.length ? (
            <div className="follow-up-table">
              <table role="table" aria-label="Customers due for follow-up">
                <thead><tr><th scope="col">Customer</th><th scope="col">Phone</th><th scope="col">Last visit</th><th scope="col">Service</th><th scope="col">Days since visit</th><th scope="col">Past visits</th><th scope="col">Next appointment</th><th scope="col">Notes</th><th scope="col">Contact</th></tr></thead>
                <tbody role="rowgroup">{visible.map((customer) => {
                  const { id, name, phone, lastVisit, service, daysSinceVisit, pastVisitCount, nextAppointment, profileNote, appointmentNote } = customer;
                  const notesAvailable = customer.isTest || profileNotesAvailable;
                  const expanded = composerId === id && phone && notesAvailable;
                  return <Fragment key={id}>
                  <tr role="row" className={pastVisitCount === 0 ? "follow-up-single-visit" : undefined}>
                    <td role="cell" className="follow-up-customer-name">{name || "Unnamed customer"}{customer.isTest && <div><small>Test customer</small></div>}</td>
                    <td role="cell" data-label="Phone">{phone || "—"}</td>
                    <td role="cell" data-label="Last visit">{dateFormat.format(new Date(lastVisit))}</td>
                    <td role="cell" data-label="Service" className="follow-up-service">{service || "—"}</td>
                    <td role="cell" data-label="Days since visit">{daysSinceVisit}</td>
                    <td role="cell" data-label="Past visits">{pastVisitCount}</td>
                    <td role="cell" data-label="Next appointment" className="follow-up-next-appointment">
                      {nextAppointment ? (
                        <>
                          <time dateTime={new Date(nextAppointment.started).toISOString()}>{appointmentTime.format(nextAppointment.started)}</time>
                          {nextAppointment.service && <div>{nextAppointment.service}</div>}
                        </>
                      ) : upcomingAvailable || customer.isTest ? "None in next 90 days" : "Couldn’t check"}
                    </td>
                    <td role="cell" data-label="Notes" className="follow-up-notes">
                      {profileNote && <Note text={profileNote} />}
                      {appointmentNote && appointmentNote !== profileNote && (
                        <div><strong>Last visit</strong><Note text={appointmentNote} /></div>
                      )}
                      {!profileNote && !appointmentNote && "—"}
                    </td>
                    <td role="cell" className="follow-up-contact">
                      {queuedCustomers[id] && <div>SMS queued</div>}
                      {!phone ? "No phone" : !notesAvailable ? "Client notes unavailable" : (
                        <button type="button" aria-expanded={Boolean(expanded)} onClick={() => setComposerId(expanded ? null : id)}>
                          {expanded ? "Close SMS" : "Text customer"}
                        </button>
                      )}
                    </td>
                  </tr>
                  {expanded && <tr role="row" className="follow-up-composer-row"><td role="cell" colSpan={9}><CustomerSmsComposer
                    customer={customer}
                    queued={Boolean(queuedCustomers[id])}
                    onQueued={() => setQueuedCustomers((current) => ({ ...current, [id]: true }))}
                  /></td></tr>}
                  </Fragment>;
                })}</tbody>
              </table>
            </div>
          ) : <p>{customers.length ? "No customers match your filters." : "No customers are due for follow-up in this history."}</p>}
        </>
      )}
    </main>
  );
}
