"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { WorkflowField, WorkflowFormset } from "./workflow-fields";
import type { WorkflowAction, WorkflowForm, WorkflowPage } from "./workflow-types";

type WorkflowResponse = Partial<WorkflowPage> & { redirect?: string; redirect_url?: string; error?: string; errors?: unknown; details?: unknown };

function endpoint(path: string) {
  return `/api/v1/workflow${path}`;
}

async function request(path: string, body?: FormData, signal?: AbortSignal) {
  const headers = new Headers({ Accept: "application/json" });
  if (body) {
    const csrf = await fetch("/api/v1/auth/csrf/", { cache: "no-store", signal });
    if (!csrf.ok) throw new Error("Could not prepare the form. Please try again.");
    headers.set("X-CSRFToken", (await csrf.json()).csrf_token);
  }
  const response = await fetch(endpoint(path), { method: body ? "POST" : "GET", body, signal, headers, cache: "no-store" });
  if (response.status === 401) {
    window.location.replace(`/login/?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    return null;
  }
  const result: WorkflowResponse = await response.json().catch(() => ({}));
  const redirect = result.redirect ?? result.redirect_url;
  if (redirect?.startsWith("/") && !redirect.startsWith("//")) {
    window.location.replace(redirect);
    return null;
  }
  if (!response.ok && response.status >= 500) throw new Error("The server couldn’t complete the request. Please try again.");
  return result;
}

function collectErrors(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(collectErrors);
  return [];
}

function pageErrors(page: WorkflowResponse) {
  return (page.forms ?? []).flatMap((form) => [
    ...form.errors,
    ...form.fields.flatMap((field) => field.errors.map((message) => `${field.label}: ${message}`)),
    ...(form.formsets ?? []).flatMap((group) => [
      ...group.errors,
      ...group.forms.flatMap((entry, index) => [
        ...entry.errors.map((message) => `${group.title} entry ${index + 1}: ${message}`),
        ...entry.fields.flatMap((field) => field.errors.map((message) => `${group.title} entry ${index + 1}, ${field.label}: ${message}`)),
      ]),
    ]),
  ]);
}

function SubmitForm({ form, submit, busy }: {
  form: WorkflowForm;
  submit: (event: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
}) {
  return (
    <form className="workflow-panel workflow-form" onSubmit={submit}>
      {form.title && <h2>{form.title}</h2>}
      {Object.entries(form.flags ?? {}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <div className="workflow-fields">
        {form.fields.map((field) => <WorkflowField key={field.name} field={field} />)}
      </div>
      {form.formsets?.map((group) => <WorkflowFormset key={group.prefix} group={group} />)}
      <button className="primary workflow-submit" type="submit" disabled={busy}>{form.submit}</button>
    </form>
  );
}

function Action({ action, busy, submit }: {
  action: WorkflowAction;
  busy: boolean;
  submit: (event: FormEvent<HTMLFormElement>, action: WorkflowAction) => void;
}) {
  if (action.method === "GET" && !action.download) return <Link className="workflow-secondary" href={action.url}>{action.label}</Link>;
  if (action.method === "GET") return (
    <a className="workflow-secondary" href={action.url} download={action.download || undefined}>{action.label}</a>
  );
  return (
    <form className="workflow-action-form" onSubmit={(event) => submit(event, action)}>
      {action.options && <label>Status <select name="status" defaultValue={action.value}>
        {action.options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select></label>}
      <button type="submit" className={action.confirm ? "workflow-secondary workflow-danger" : "primary"} disabled={busy}>{action.label}</button>
    </form>
  );
}

export default function Workflow({ path }: { path: string }) {
  const [page, setPage] = useState<WorkflowPage>();
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const feedbackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (errors.length) feedbackRef.current?.focus();
  }, [errors]);

  useEffect(() => {
    const controller = new AbortController();
    request(path + window.location.search, undefined, controller.signal).then((result) => {
      if (!result) return;
      if (result.title) setPage(result as WorkflowPage);
      else setErrors([result.error ?? "This page couldn’t be loaded."]);
    }).catch(() => {
      if (!controller.signal.aborted) setErrors(["This page couldn’t be loaded. Please try again."]);
    });
    return () => controller.abort();
  }, [path]);

  async function submit(event: FormEvent<HTMLFormElement>, action?: WorkflowAction) {
    event.preventDefault();
    if (busy || (action?.confirm && !window.confirm(action.confirm))) return;
    const body = new FormData(event.currentTarget);
    setBusy(true);
    setErrors([]);
    try {
      const result = await request(action?.url ?? path + window.location.search, body);
      if (!result) return;
      const issues = [...collectErrors(result.error), ...collectErrors(result.errors), ...collectErrors(result.details), ...pageErrors(result)];
      setErrors(issues.length ? [...new Set(issues)] : ["The change could not be saved."]);
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "The change could not be saved."]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main id="main" tabIndex={-1}>
      <section className="jp-page-hero">
        <div className="jp-width">
          <h1>{page?.title ?? (errors.length ? "Page unavailable" : "Loading…")}</h1>
          {page?.description && <p className="job-detail-location">{page.description}</p>}
        </div>
      </section>
      <div className="jp-width workflow-content" aria-busy={busy}>
        {errors.length > 0 && <div ref={feedbackRef} tabIndex={-1} className="account-error" role="alert"><ul>
          {errors.map((error) => <li key={error}>{error}</li>)}
        </ul></div>}
        {page?.actions && <div className="workflow-actions">
          {page.actions.map((action) => <Action key={action.url} action={action} submit={submit} busy={busy} />)}
        </div>}
        {page?.facts && <dl className="workflow-panel workflow-facts">
          {page.facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>}
        {page?.tables?.map((table) => (
          <section className="workflow-panel" id={table.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")} key={table.title}>
            <h2>{table.title}</h2>
            {!table.rows.length ? <p>No entries yet.</p> : (
              <div className="workflow-table-scroll" role="region" aria-label={table.title} tabIndex={0}>
                <table>
                  <thead><tr>{table.columns.map((column) => <th key={column} scope="col">{column}</th>)}
                    {table.rows.some((row) => row.actions?.length) && <th scope="col">Actions</th>}
                  </tr></thead>
                  <tbody>{table.rows.map((row, index) => <tr key={index}>
                    {row.values.map((value, position) => <td key={position}>{value}</td>)}
                    {row.actions && <td><div className="workflow-actions">{row.actions.map((action) =>
                      <Action key={action.url} action={action} submit={submit} busy={busy} />)}</div></td>}
                  </tr>)}</tbody>
                </table>
              </div>
            )}
          </section>
        ))}
        {page?.forms?.map((form, index) => <SubmitForm key={index} form={form} submit={submit} busy={busy} />)}
      </div>
    </main>
  );
}
