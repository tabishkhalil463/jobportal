"use client";
import Link from "next/link";
import { LegalAcceptanceFields } from "./legal-acceptance";

import { useState, type FormEvent } from "react";

type Errors = Record<string, string[]>;
const minimumPasswordLength = 8;

function registrationErrors(form: FormData): Errors {
  const errors: Errors = {};
  for (const [name, label] of [["first_name", "first name"], ["last_name", "last name"]]) {
    if (!String(form.get(name) ?? "").trim()) errors[name] = [`Enter your ${label}.`];
  }
  const password = String(form.get("password1") ?? "");
  if (Array.from(password).length < minimumPasswordLength) {
    errors.password1 = [`Use at least ${minimumPasswordLength} characters.`];
  }
  if (password !== form.get("password2")) errors.password2 = ["The passwords do not match."];
  return errors;
}

function focusFirstError(form: HTMLFormElement, errors: Errors) {
  requestAnimationFrame(() => {
    const input = Array.from(form.querySelectorAll<HTMLInputElement>("input:not([type=hidden])"))
      .find(input => errors[input.name]?.length);
    (input ?? form.querySelector<HTMLElement>(".account-error"))?.focus();
  });
}

function Field({ name, label, type = "text", autoComplete, errors, maxLength }: {
  name: string;
  label: string;
  type?: "text" | "email" | "password";
  autoComplete: string;
  errors: Errors;
  maxLength?: number;
}) {
  const [show, setShow] = useState(false);
  const issues = errors[name];
  return (
    <div className="account-field">
      <label htmlFor={name}>{label}</label>
      <div className={type === "password" ? "account-password" : undefined}>
        <input id={name} name={name} type={show ? "text" : type}
          autoComplete={autoComplete} maxLength={maxLength} required
          aria-invalid={issues?.length ? true : undefined}
          aria-describedby={issues?.length ? `${name}-errors` : undefined} />
        {type === "password" && (
          <button type="button" aria-controls={name} aria-pressed={show}
            aria-label={`${show ? "Hide" : "Show"} ${label.toLowerCase()}`}
            onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
        )}
      </div>
      {issues?.length > 0 && <ul className="errorlist" id={`${name}-errors`}>{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
    </div>
  );
}

export default function AccountForm({ mode, destination }: { mode: "login" | "register"; destination?: string }) {
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const registering = mode === "register";
  const title = registering ? "Create an account" : "Sign in";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const element = event.currentTarget;
    const form = new FormData(element);
    if (registering) {
      const issues = registrationErrors(form);
      if (Object.keys(issues).length) {
        setErrors(issues);
        focusFirstError(element, issues);
        return;
      }
    }
    if (destination) form.set("next", destination);
    setPending(true);
    setErrors({});

    try {
      const csrf = await fetch("/api/v1/auth/csrf/", { cache: "no-store" });
      if (!csrf.ok) throw new Error("CSRF request failed");
      const { csrf_token } = await csrf.json();
      const response = await fetch(`/api/v1/auth/${mode}/`, {
        method: "POST",
        headers: { "X-CSRFToken": csrf_token },
        body: form,
      });
      if (response.status === 400) {
        const { errors: issues } = await response.json();
        setErrors(issues);
        focusFirstError(element, issues);
      } else if (response.ok) {
        window.location.assign((await response.json()).redirect);
      } else {
        throw new Error("Account request failed");
      }
    } catch {
      setErrors({ __all__: ["We couldn’t complete that request. Please try again."] });
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="account-form" onSubmit={submit} aria-busy={pending}>
      {errors.__all__?.length > 0 && (
        <div className="account-error" role="alert" tabIndex={-1}>{errors.__all__.join(" ")}</div>
      )}
      {registering && (
        <div className="account-fields account-fields--pair">
          <Field name="first_name" label="First name" autoComplete="given-name" maxLength={30} errors={errors} />
          <Field name="last_name" label="Last name" autoComplete="family-name" maxLength={30} errors={errors} />
        </div>
      )}
      <Field name="email" label="Email" type="email" autoComplete="email" maxLength={registering ? 254 : undefined} errors={errors} />
      <Field name={registering ? "password1" : "password"} label="Password" type="password"
        autoComplete={registering ? "new-password" : "current-password"} errors={errors} />
      {registering ? (
        <>
          <Field name="password2" label="Confirm password" type="password" autoComplete="new-password" errors={errors} />
          <fieldset className="account-roles" aria-invalid={errors.role?.length ? true : undefined}
            aria-describedby={errors.role?.length ? "account-role-errors" : undefined}>
            <legend>Account type</legend>
            <div className="account-role-options">
              <label><input type="radio" name="role" value="candidate" required /> Candidate</label>
              <label><input type="radio" name="role" value="recruiter" required /> Recruiter</label>
            </div>
            {!!errors.role?.length && <ul className="errorlist" id="account-role-errors">
              {errors.role.map(error => <li key={error}>{error}</li>)}
            </ul>}
          </fieldset>
          <LegalAcceptanceFields errors={errors.legal_acceptance} />
        </>
      ) : <Link className="jp-back-link" href="/password_reset/">Forgot password?</Link>}
      <button className="primary account-submit" disabled={pending} type="submit">{pending ? "Please wait…" : title}</button>
    </form>
  );
}
