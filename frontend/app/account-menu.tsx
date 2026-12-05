"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import ProfileAvatar from "./profile-avatar";
import { useTimedFeedback } from "./timed-feedback";

export default function AccountMenu({ photo, csrfToken }: { photo?: string | null; csrfToken?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useTimedFeedback("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  async function signOut(event: FormEvent<HTMLFormElement>) {
    if (csrfToken) return;
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/auth/csrf/", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const { csrf_token } = await response.json();
      const field = form.elements.namedItem("csrfmiddlewaretoken") as HTMLInputElement;
      field.value = csrf_token;
      form.submit();
    } catch {
      setBusy(false);
      setError("Couldn’t sign out. Please try again.");
    }
  }

  return <div className="account-menu" ref={root}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => {
      if (open && event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
    <button className="account-menu-trigger" ref={trigger} type="button" aria-label="Account menu"
      aria-expanded={open} aria-controls="account-menu-options" onClick={() => setOpen(!open)}>
      <ProfileAvatar src={photo} />
    </button>
    {open && <div className="account-menu-options" id="account-menu-options">
      <Link href="/profile/" onClick={() => setOpen(false)}>Profile</Link>
      <Link href="/dashboard/" onClick={() => setOpen(false)}>Dashboard</Link>
      <form action="/logout/" method="post" onSubmit={signOut}>
        <input type="hidden" name="csrfmiddlewaretoken" defaultValue={csrfToken ?? ""} />
        <button type="submit" disabled={busy}>Sign out</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </div>}
  </div>;
}
