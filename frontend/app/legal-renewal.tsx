"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LegalAcceptanceFields } from "./legal-acceptance";
import { TimedNotice, useTimedFeedback } from "./timed-feedback";

export default function LegalRenewal() {
  const router = useRouter();
  const [errors, setErrors] = useTimedFeedback<Record<string, string[]>>({});
  const [pending, setPending] = useState(false);
  const [complete, setComplete] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const body = new FormData(event.currentTarget);
    setPending(true);
    setErrors({});
    try {
      const csrf = await fetch("/api/v1/auth/csrf/", { cache: "no-store" });
      if (!csrf.ok) throw new Error("CSRF request failed");
      const { csrf_token } = await csrf.json();
      const response = await fetch("/api/v1/auth/legal-acceptance/", {
        method: "POST",
        headers: { "X-CSRFToken": csrf_token },
        body,
      });
      if (response.status === 400) {
        setErrors((await response.json()).errors);
        return;
      }
      if (!response.ok) throw new Error("Acceptance request failed");
      setComplete(true);
    } catch {
      setErrors({ __all__: ["We couldn’t save your acceptance. Check that you’re signed in and try again."] });
    } finally {
      setPending(false);
    }
  }

  return (
    <section id="review" className="legal-renewal" aria-labelledby="renewal-heading">
      <h2 id="renewal-heading">Accept the updated terms</h2>
      {complete ? (
        <>
          <TimedNotice role="status">Your acceptance has been saved.</TimedNotice>
          <button type="button" className="primary" onClick={() => router.refresh()}>Done</button>
        </>
      ) : (
        <form className="account-form" onSubmit={submit} aria-busy={pending}>
          {errors.__all__?.length > 0 && <p role="alert">{errors.__all__.join(" ")}</p>}
          <LegalAcceptanceFields errors={errors.legal_acceptance} />
          <button type="submit" className="primary" disabled={pending}>Save acceptance</button>
        </form>
      )}
    </section>
  );
}
