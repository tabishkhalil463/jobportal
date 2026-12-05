"use client";

import { useRef, useState, type FormEvent } from "react";
import { Mail, Phone, FileText, Download, FileCheck, ListChecks, CalendarClock, CircleCheck, CircleX, ChevronDown } from "lucide-react";
import type { WorkflowAction, WorkflowPage } from "./workflow-types";

const statusIcons = [FileCheck, ListChecks, CalendarClock, CircleCheck, CircleX];
const statusClass = (status: string) => `application-badge application-badge--${status.toLowerCase().replaceAll(" ", "-")}`;

export default function ApplicationReview({ data, busy, submit }: {
  data: NonNullable<WorkflowPage["applicationDetails"]>; busy: boolean;
  submit: (event: FormEvent<HTMLFormElement>, action: WorkflowAction) => void;
}) {
  const [status, setStatus] = useState(data.status);
  const menu = useRef<HTMLDetailsElement>(null);
  return <article className="workflow-panel application-review">
    <header className="application-candidate">
      <span className="application-avatar" aria-hidden="true">{data.firstName[0]}{data.lastName[0]}</span>
      <div><h2>{data.firstName} {data.lastName}</h2><p>Applied for {data.role}</p><p>{data.company}</p></div>
      <span className={statusClass(data.status)}>{data.status}</span>
    </header>
    <section><h2>Contact information</h2><div className="application-contact">
      <div><span className="application-field-icon"><Mail size={20} /></span><div><p>Email address</p><span>{data.email}</span></div></div>
      <div><span className="application-field-icon"><Phone size={20} /></span><div><p>Phone number</p><span>{data.phone}</span></div></div>
    </div></section>
    <section><h2>Attached résumé</h2>{data.resumeUrl ? <div className="application-resume">
      <span className="application-field-icon"><FileText size={22} /></span><div><strong>{data.resumeName}</strong><p>{data.resumeName.split(".").pop()?.toUpperCase()} document</p></div>
      <a className="workflow-secondary" href={data.resumeUrl} download><Download size={17} aria-hidden="true" />Download</a>
    </div> : <p>No résumé attached.</p>}</section>
    <section><h2>Application status</h2><p>Update the candidate’s progress through the hiring process.</p>
      <form className="application-status-form" onSubmit={event => submit(event, { label: "Update status", url: data.statusUrl, method: "POST" })}>
        <input type="hidden" name="status" value={status} />
        <details className="application-status-picker" ref={menu} onKeyDown={event => { if (event.key === "Escape" && menu.current) { menu.current.open = false; menu.current.querySelector("summary")?.focus(); } }}>
          <summary aria-label={`Application status: ${status}`}><span className={statusClass(status)}>{status}</span><ChevronDown size={16} aria-hidden="true" /></summary>
          <div className="application-status-options" role="group" aria-label="Application status options">{data.statuses.map((value, index) => {
            const Icon = statusIcons[index] ?? FileCheck;
            return <button key={value} type="button" aria-pressed={status === value} disabled={busy} onClick={() => { setStatus(value); if (menu.current) { menu.current.open = false; menu.current.querySelector("summary")?.focus(); } }}>
              <Icon size={18} aria-hidden="true" /><span>{value}</span><span className={statusClass(value)}>{value}</span>
            </button>;
          })}</div>
        </details>
        <button className="primary" type="submit" disabled={busy}>{busy ? "Updating…" : "Update status"}</button>
      </form>
    </section>
  </article>;
}
