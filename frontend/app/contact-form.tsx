"use client";

import { useRef, useState, type FormEvent } from "react";

export default function ContactForm() {
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const feedback = useRef<HTMLDivElement>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const body = new FormData(form);
    setBusy(true); setSuccess(""); setError(""); setErrors({});
    try {
      const csrf = await fetch("/api/v1/auth/csrf/", { cache: "no-store" });
      if (!csrf.ok) throw new Error();
      const response = await fetch("/api/v1/contact/", { method:"POST", body, headers:{ "X-CSRFToken":(await csrf.json()).csrf_token } });
      const result = await response.json();
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setError(result.error ?? "Please check the highlighted fields.");
      } else { setSuccess(result.message); form.reset(); }
    } catch { setError("Your message could not be sent. Please try again later."); }
    finally { setBusy(false); requestAnimationFrame(() => feedback.current?.focus()); }
  }
  return <form className="contact-form" onSubmit={submit} aria-busy={busy}>
    <div ref={feedback} tabIndex={-1} className="contact-feedback">{error && <p className="account-error" role="alert">{error}</p>}{success && <p className="contact-success" role="status">{success}</p>}</div>
    <div className="contact-pair">{[
      {name:"name", label:"Your name", type:"text", min:2, max:100, auto:"name"},
      {name:"email", label:"Email address", type:"email", min:3, max:254, auto:"email"},
    ].map(field => <label key={field.name}>{field.label}<input name={field.name} type={field.type} minLength={field.min} maxLength={field.max} autoComplete={field.auto} required aria-invalid={Boolean(errors[field.name])} aria-describedby={errors[field.name] ? `contact-${field.name}-error` : undefined}/>{errors[field.name] && <small id={`contact-${field.name}-error`}>{errors[field.name].join(" ")}</small>}</label>)}</div>
    <label>Subject<input name="subject" minLength={3} maxLength={160} required aria-invalid={Boolean(errors.subject)} aria-describedby={errors.subject ? "contact-subject-error" : undefined}/>{errors.subject && <small id="contact-subject-error">{errors.subject.join(" ")}</small>}</label>
    <div className="contact-message-field"><label htmlFor="contact-message">Message</label><textarea id="contact-message" name="message" rows={5} minLength={20} maxLength={5000} required aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? "contact-message-help contact-message-error" : "contact-message-help"}/><small id="contact-message-help">Please include relevant details, but never share passwords or payment information.</small>{errors.message && <small id="contact-message-error">{errors.message.join(" ")}</small>}</div>
    <div className="contact-honeypot" aria-hidden="true"><label>Leave this blank<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
    <button className="primary" type="submit" disabled={busy}>{busy ? "Sending…" : "Send message"}<span aria-hidden="true"> →</span></button>
  </form>;
}
