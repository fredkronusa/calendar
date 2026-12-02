import React, { useState, useEffect } from "react";
import Axios from "axios";
import { Scheduler } from "@aldabil/react-scheduler";
import { addMinutes } from "date-fns";

export async function getServerSideProps({ req, res }) {
  const { getStaffSession, staffPageHeaders } = await import("../lib/staff-session");
  staffPageHeaders(res);
  if (!getStaffSession(req)) return { redirect: { destination: "/login", permanent: false } };
  return { props: { staffSignedIn: true } };
}

export default function Home() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [appointments, setAppointments] = useState([]);

  useEffect(() => {
    const fetchData = async () => {
      const response = await Axios.get("/api/calendar");

      if (response) {
        const data = response.data.results.map((item) => ({
          start: new Date(item.datetime),
          end: addMinutes(new Date(item.datetime), item.duration),
          title: item.name,
          event_id: item.id,
          description: item.type,
        }));

        setAppointments(data);
        setLoading(false);
      }
    };
    fetchData().catch((failure) => {
      if (failure.response?.status === 401) {
        window.location.replace("/login");
        return;
      }
      setError("Could not load the calendar. Refresh to try again.");
      setLoading(false);
    });
  }, []);

  return (
    <div className="calendar-wrapper">
      <nav className="calendar-follow-up-nav">
        <a className="follow-up-link" href="/customers">Customer follow-up</a>
      </nav>
      {error ? <p role="alert">{error}</p> : loading ? <p className="loading">Loading...</p> : <Scheduler
        view="week"
        month={null}
        week={{
          weekDays: [2, 3, 4, 5, 6],
          weekStartOn: 0,
          startHour: 8,
          endHour: 19,
          step: 60,
          cellRenderer: ({ height, start, onClick, ...props }) => {}
        }}
        navigation={true}
        editable={false}
        deletable={false}
        draggable={false}
        events={appointments}
        viewerExtraComponent={(_fields, event) => {
          return (
            <>
              {appointments.map((field, i) => {
                if (event.event_id === field.event_id) {
                  return (
                    <p key={`field_${i}`}>
                      {field.description} </p>
                  );
                }
              }
              )}
            </>
          );
        }}
      />}
    </div>
  );
}
