"use client";

import { useRef, useState, type FormEvent } from "react";

const limits: Record<string, { label: string; max: number; min?: number }> = {
  name: { label: "Your name", min: 2, max: 100 },
  email: { label: "Email address", max: 254 },
  subject: { label: "Subject", max: 160 },
  message: { label: "Message", max: 5000 },
};

function validate(name: string, raw: string): string[] {
  const rule = limits[name];
  if (!rule) return [];
  const value = raw.trim();
  const length = Array.from(value).length;
  if (!value) return [`${rule.label} is required.`];
  if (rule.min && length < rule.min) return [`Enter at least ${rule.min} characters.`];
  if (length > rule.max) return [`Use no more than ${rule.max} characters.`];
  if (name !== "message" && /[\r\n]/.test(value)) return ["Enter a single line."];
  if (value.includes(String.fromCharCode(0))) return ["Remove invalid characters."];
  if (name === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return ["Enter a valid email address."];
  return [];
}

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
    const issues: Record<string, string[]> = {};
    for (const name of Object.keys(limits)) {
      const value = String(body.get(name) ?? "").trim();
      body.set(name, value);
      const messages = validate(name, value);
      if (messages.length) issues[name] = messages;
    }
    setSuccess(""); setErrors(issues);
    if (Object.keys(issues).length) {
      setError("Please check the highlighted fields.");
      (form.elements.namedItem(Object.keys(issues)[0]) as HTMLElement)?.focus();
      return;
    }
    setBusy(true); setError("");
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
  return <form className="contact-form" onSubmit={submit} noValidate aria-busy={busy}
    onBlur={event => {
      const field = event.target;
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        if (limits[field.name]) setErrors(previous => ({ ...previous, [field.name]: validate(field.name, field.value) }));
      }
    }} onChange={event => {
      const field = event.target;
      if ((field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && errors[field.name]?.length) {
        setErrors(previous => ({ ...previous, [field.name]: validate(field.name, field.value) }));
      }
      setSuccess(""); setError("");
    }}>
    <div ref={feedback} tabIndex={-1} className="contact-feedback">{error && <p className="account-error" role="alert">{error}</p>}{success && <p className="contact-success" role="status">{success}</p>}</div>
    <div className="contact-pair">{[
      {name:"name", label:"Your name", type:"text", min:2, max:100, auto:"name"},
      {name:"email", label:"Email address", type:"email", max:254, auto:"email"},
    ].map(field => <label key={field.name}>{field.label}<input name={field.name} type={field.type} aria-label={field.label} minLength={field.min} maxLength={field.max} autoComplete={field.auto} required aria-invalid={Boolean(errors[field.name]?.length)} aria-describedby={errors[field.name]?.length ? `contact-${field.name}-error` : undefined}/>{Boolean(errors[field.name]?.length) && <small id={`contact-${field.name}-error`}>{errors[field.name].join(" ")}</small>}</label>)}</div>
    <label>Subject<input aria-label="Subject" name="subject" maxLength={160} required aria-invalid={Boolean(errors.subject?.length)} aria-describedby={errors.subject?.length ? "contact-subject-error" : undefined}/>{Boolean(errors.subject?.length) && <small id="contact-subject-error">{errors.subject.join(" ")}</small>}</label>
    <div className="contact-message-field"><label htmlFor="contact-message">Message</label><textarea id="contact-message" name="message" rows={5} maxLength={5000} required aria-invalid={Boolean(errors.message?.length)} aria-describedby={errors.message?.length ? "contact-message-error" : undefined}/>{Boolean(errors.message?.length) && <small id="contact-message-error">{errors.message.join(" ")}</small>}</div>
    <div className="contact-honeypot" aria-hidden="true"><label>Leave this blank<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
    <button className="primary" type="submit" disabled={busy}>{busy ? "Sending…" : "Send message"}<span aria-hidden="true"> →</span></button>
  </form>;
}
