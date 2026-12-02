import { useState } from "react";
import Head from "next/head";

export async function getServerSideProps({ req, res }) {
  const { getStaffSession, staffPageHeaders } = await import("../lib/staff-session");
  staffPageHeaders(res);
  if (getStaffSession(req)) return { redirect: { destination: "/customers", permanent: false } };
  return { props: {} };
}

export default function Login() {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function signIn(event) {
    event.preventDefault();
    setPending(true);
    setError("");
    const password = new FormData(event.currentTarget).get("password");
    try {
      const response = await fetch("/api/staff/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (response.ok) {
        window.location.replace("/customers");
        return;
      }
      const result = await response.json();
      setError(result.error || "Couldn’t sign in. Try again.");
    } catch {
      setError("Couldn’t sign in. Try again.");
    }
    setPending(false);
  }

  return (
    <main className="staff-login">
      <Head><title>Staff sign-in | K Beauty House</title></Head>
      <h1>Staff sign-in</h1>
      <form method="post" action="/api/staff/login" onSubmit={signIn}>
        <label htmlFor="staff-password">Staff password</label>
        <input id="staff-password" name="password" type="password" autoComplete="current-password" required maxLength={1024} />
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="brand-action" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}
