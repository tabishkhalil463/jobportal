"use client";

import Link from "next/link";
import { BriefcaseBusiness, Wallet, FileText } from "lucide-react";
import { WorkflowField } from "./workflow-fields";
import RichTextEditor from "./rich-text-editor";
import type { WorkflowForm } from "./workflow-types";
import type { FormEvent } from "react";
import { useTimedFeedback } from "./timed-feedback";
import CountryCodePicker from "./country-code-picker";

export default function JobPostForm({ form, submit, busy }: {
  form: WorkflowForm; submit: (event: FormEvent<HTMLFormElement>) => void; busy: boolean;
}) {
  const [error, setError] = useTimedFeedback("");
  const field = (name: string) => {
    const value = form.fields.find(field => field.name === name);
    return value ? ["currency", "category"].includes(name) ? <CountryCodePicker key={name} field={value} /> : <WorkflowField key={name} field={value} /> : null;
  };
  return <form className="workflow-panel workflow-form job-post-form" onSubmit={event => {
    const element = event.currentTarget;
    const editors = Array.from(element.querySelectorAll<HTMLElement>(".tiptap"));
    const invalid = editors.find(editor => (editor.getAttribute("aria-required") === "true" && !editor.innerText.replace(/\s|\u200b/g, ""))
      || editor.innerText.length > 20000);
    if (invalid) {
      event.preventDefault();
      invalid.focus();
      invalid.setAttribute("aria-invalid", "true");
      setError("Complete the required description fields and keep each under 20,000 characters.");
      return;
    }
    submit(event);
  }}>
    {error && <p className="account-error" role="alert">{error}</p>}
    <section><h2><BriefcaseBusiness size={20} />Job details</h2>
      <div className="job-form-grid">
        {["title", "company", "department", "category", "job_type", "experience_level", "workplace", "location"].map(field)}
      </div>
    </section>
    <section><h2><Wallet size={20} />Compensation</h2>
      <div className="job-form-grid job-compensation-grid">{["salary", "currency", "payment_frequency"].map(field)}</div>
    </section>
    <section><h2><FileText size={20} />Job description</h2>
      <div className="job-description-editors">{["company_description", "description", "requirements"].map(name => {
        const value = form.fields.find(field => field.name === name);
        return value ? <RichTextEditor key={name} field={value} /> : null;
      })}</div>
    </section>
    {field("is_active")}
    <div className="profile-form-actions">
      <Link className="workflow-secondary" href="/dashboard/">Cancel</Link>
      <button className="primary" type="submit" disabled={busy}>{busy ? "Saving…" : form.submit}</button>
    </div>
  </form>;
}
