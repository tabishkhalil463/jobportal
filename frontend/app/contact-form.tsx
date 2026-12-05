"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { feedbackDuration, useTimedFeedback } from "./timed-feedback";
import type { ContactIdentity } from "./portal-api";

const messageLimit = 2000;

const limits: Record<string, { label: string; max: number; min?: number }> = {
  name: { label: "Full name", min: 2, max: 100 },
  email: { label: "Email address", max: 254 },
  subject: { label: "Subject", max: 160 },
  message: { label: "Message", max: messageLimit },
};

function validate(name: string, raw: string): string[] {
  const rule = limits[name];
  if (!rule) return [];
  const value = raw.trim();
  const length = Array.from(name === "message" ? raw.replace(/\r\n?/g, "\n") : value).length;
  if (!value) return [`${rule.label} is required.`];
  if (rule.min && length < rule.min) return [`Enter at least ${rule.min} characters.`];
  if (length > rule.max) return [`Use no more than ${rule.max} characters.`];
  if (name !== "message" && /[\r\n]/.test(value)) return ["Enter a single line."];
  if (value.includes(String.fromCharCode(0))) return ["Remove invalid characters."];
  if (name === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return ["Enter a valid email address."];
  return [];
}

const fields = [
  { name: "name", label: "Full name", autoComplete: "name", placeholder: "Enter your name", type: "text" },
  { name: "email", label: "Email address", autoComplete: "email", placeholder: "Enter your email", type: "email" },
  { name: "subject", label: "Subject", placeholder: "Enter subject", type: "text" },
] as const;

function ContactInput({ field, defaultValue, errors }: {
  field: typeof fields[number]; defaultValue?: string; errors?: string[];
}) {
  const id = `contact-${field.name}`;
  return <div className="contact-field">
    <label htmlFor={id}>{field.label}</label>
    <input id={id} name={field.name} type={field.type} placeholder={field.placeholder} defaultValue={defaultValue}
      autoComplete={"autoComplete" in field ? field.autoComplete : undefined} minLength={limits[field.name].min}
      maxLength={limits[field.name].max} required aria-invalid={!!errors?.length}
      aria-describedby={errors?.length ? `${id}-error` : undefined} />
    {!!errors?.length && <small id={`${id}-error`}>{errors.join(" ")}</small>}
  </div>;
}

export default function ContactForm({ identity }: { identity?: ContactIdentity }) {
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState("");
  const [error, setError] = useTimedFeedback("");
  const [errors, setErrors] = useTimedFeedback<Record<string, string[]>>({});
  const feedback = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => {
      if (document.activeElement === feedback.current) {
        heading.current?.focus({ preventScroll: true });
      }
      setSuccess("");
    }, feedbackDuration);
    return () => window.clearTimeout(timer);
  }, [success]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const body = new FormData(form);
    const issues: Record<string, string[]> = {};
    for (const name of Object.keys(limits)) {
      const raw = String(body.get(name) ?? "");
      const value = name === "message" ? raw : raw.trim();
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
    submitting.current = true;
    setBusy(true); setError("");
    try {
      const csrf = await fetch("/api/v1/auth/csrf/", { cache: "no-store" });
      if (!csrf.ok) throw new Error();
      const response = await fetch("/api/v1/contact/", { method:"POST", body, headers:{ "X-CSRFToken":(await csrf.json()).csrf_token } });
      const result = await response.json();
      if (!response.ok) {
        setErrors(result.errors ?? {});
        setError(result.error ?? result.errors?.__all__?.join(" ") ?? "Please check the highlighted fields.");
      } else if (typeof result.message === "string" && result.message) {
        form.reset();
        setMessage("");
        setSuccess(result.message);
      } else {
        throw new Error("Missing delivery confirmation");
      }
    } catch { setError("Your message could not be sent. Please try again later."); }
    finally {
      submitting.current = false;
      setBusy(false);
      requestAnimationFrame(() => feedback.current?.focus());
    }
  }
  const messageLength = Array.from(message).length;
  const messageErrors = errors.message;

  return <form className="contact-form" onSubmit={submit} noValidate aria-busy={busy} aria-labelledby="contact-form-heading"
    onBlur={event => {
      const field = event.target;
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        if (limits[field.name]) setErrors(previous => ({ ...previous, [field.name]: validate(field.name, field.value) }));
      }
    }} onChange={event => {
      const field = event.target;
      if ((field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)
        && (errors[field.name]?.length || (field.name === "message" && Array.from(field.value).length > messageLimit))) {
        setErrors(previous => ({ ...previous, [field.name]: validate(field.name, field.value) }));
      }
      setSuccess(""); setError("");
    }}>
    <div className="contact-form-heading">
      <h3 id="contact-form-heading" ref={heading} tabIndex={-1}>Send us a message</h3>
    </div>
    <div ref={feedback} tabIndex={-1} className="contact-feedback">{error && <p className="account-error" role="alert">{error}</p>}{success && <p className="contact-success" role="status">{success}</p>}</div>
    <fieldset className="contact-fields" disabled={busy}>
      <div className="contact-pair">
        <ContactInput field={fields[0]} defaultValue={identity?.name} errors={errors.name} />
        <ContactInput field={fields[1]} defaultValue={identity?.email} errors={errors.email} />
      </div>
      <ContactInput field={fields[2]} errors={errors.subject} />
      <div className="contact-field">
        <label htmlFor="contact-message">Message</label>
        <textarea id="contact-message" name="message" rows={5} placeholder="Write your message here…" required
          value={message} onChange={event => setMessage(event.target.value)} aria-invalid={!!messageErrors?.length}
          aria-describedby={messageErrors?.length ? "contact-message-error contact-message-count" : "contact-message-count"} />
        {!!messageErrors?.length && <small id="contact-message-error">{messageErrors.join(" ")}</small>}
      </div>
      <div className="contact-honeypot" aria-hidden="true"><label>Leave this blank<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
      <div className="contact-actions">
        <button className="primary" type="submit">{busy ? "Sending…" : "Send message"} <span aria-hidden="true">→</span></button>
        <small id="contact-message-count">{messageLength.toLocaleString("en")} / 2,000</small>
      </div>
    </fieldset>
  </form>;
}
