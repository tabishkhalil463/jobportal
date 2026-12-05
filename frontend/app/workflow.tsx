"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Pencil, Trash2, Undo2 } from "lucide-react";
import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { WorkflowField, WorkflowFormset } from "./workflow-fields";
import { AccountField, AccountFormError, focusFirstError, newPasswordErrors, type Errors } from "./account-form";
import type { WorkflowAction, WorkflowForm, WorkflowPage } from "./workflow-types";
import { useTimedFeedback } from "./timed-feedback";
import JobPostForm from "./job-post-form";
import PageNavigation from "./page-navigation";
import ApplicationReview from "./application-review";

type WorkflowResponse = Partial<WorkflowPage> & { success?: boolean; redirect?: string; redirect_url?: string; error?: string; errors?: unknown; details?: unknown };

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
  if (form.fields.some(field => field.kind === "richtext")) return <JobPostForm form={form} submit={submit} busy={busy} />;
  return (
    <form className="workflow-panel workflow-form" onSubmit={submit}>
      {form.title && <h2>{form.title}</h2>}
      {Object.entries(form.flags ?? {}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <div className="workflow-fields">
        {form.fields.map((field) => {
          if (field.name === "phone" && form.fields.some(item => item.name === "country_code")) return null;
          if (field.name === "country_code") return <div className="profile-phone-fields" key={field.name}>
            <WorkflowField field={field} />
            <WorkflowField field={form.fields.find(item => item.name === "phone")!} />
          </div>;
          return <WorkflowField key={field.name} field={field} />;
        })}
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
  const Icon = action.icon === "view" ? Eye : action.icon === "edit" ? Pencil : action.icon === "withdraw" ? Undo2 : Trash2;
  if (action.method === "GET" && !action.download) return <Link className={action.icon ? "workflow-secondary dashboard-icon-action" : "workflow-secondary"} href={action.url} aria-label={action.label} title={action.label}>{action.icon ? <Icon size={19} aria-hidden="true" /> : action.label}</Link>;
  if (action.method === "GET") return (
    <a className="workflow-secondary" href={action.url} download={action.download || undefined}>{action.label}</a>
  );
  if (action.jobActive !== undefined) return (
    <form className="workflow-action-form" onSubmit={event => submit(event, action)}>
      <input type="hidden" name="active" value={String(!action.jobActive)} />
      <label className="job-status-control">
        <input type="checkbox" role="switch" className="job-status-switch" checked={action.jobActive}
          aria-label={action.label} disabled={busy} onChange={event => event.currentTarget.form?.requestSubmit()} />
        {action.jobActive ? "Active" : "Inactive"}
      </label>
    </form>
  );
  return (
    <form className="workflow-action-form" onSubmit={(event) => submit(event, action)}>
      {action.options && <label>Status <select name="status" defaultValue={action.value}>
        {action.options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select></label>}
      <button type="submit" aria-label={action.label} title={action.label} className={action.icon ? `workflow-secondary dashboard-icon-action${action.icon === "withdraw" ? " dashboard-withdraw-action" : ""}` : action.confirm ? "workflow-secondary workflow-danger" : "primary"} disabled={busy}>{action.icon ? <Icon size={19} aria-hidden="true" /> : action.label}</button>
    </form>
  );
}

type Table = NonNullable<WorkflowPage["tables"]>[number];
type SubmitAction = (event: FormEvent<HTMLFormElement>, action: WorkflowAction) => void;

function WorkflowTable({ table, busy, submit, tabbed, hidden }: {
  table: Table; busy: boolean; submit: SubmitAction; tabbed?: boolean; hidden?: boolean;
}) {
  const [location, setLocation] = useState("");
  const [department, setDepartment] = useState("");
  const [days, setDays] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const filtered = table.jobListings ? table.rows.filter(row =>
    (!location || row.values[3] === location) && (!department || row.values[2] === department) &&
    (!days || Date.parse(row.values[4]) >= Date.now() - Number(days) * 86400000)) : table.rows;
  const pageCount = Math.max(1, Math.ceil(filtered.length / 10));
  const currentPage = Math.min(pageNumber, pageCount);
  const paginated = table.jobListings || table.paginate;
  const rows = paginated ? filtered.slice((currentPage - 1) * 10, currentPage * 10) : filtered;
  const choices = (index: number) => [...new Set(table.rows.map(row => row.values[index]))].sort();
  return (
    <section className="workflow-panel" id={table.id ?? table.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}
      role={tabbed ? "tabpanel" : undefined} aria-labelledby={tabbed ? `tab-${table.id}` : undefined} hidden={hidden}>
      <h2>{table.title}</h2>
      {table.jobListings && <div className="directory-filters dashboard-job-filters" role="group" aria-label={`${table.title} filters`}>
        <label>Location<select value={location} onChange={event => { setLocation(event.target.value); setPageNumber(1); }}>
          <option value="">All locations</option>{choices(3).map(value => <option key={value}>{value}</option>)}
        </select></label>
        <label>Posted date<select value={days} onChange={event => { setDays(event.target.value); setPageNumber(1); }}>
          {[["", "Any time"], ["1", "Last 24 hours"], ["7", "Last 7 days"], ["30", "Last 30 days"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Department<select value={department} onChange={event => { setDepartment(event.target.value); setPageNumber(1); }}>
          <option value="">All departments</option>{choices(2).map(value => <option key={value}>{value}</option>)}
        </select></label>
      </div>}
      {!rows.length ? <p>{table.rows.length ? "No jobs match these filters." : "No entries yet."}</p> : (
        <div className="workflow-table-scroll" role="region" aria-label={table.title} tabIndex={0}>
          <table>
            <thead><tr>{table.columns.map(column => <th key={column} scope="col">{column}</th>)}
              {table.rows.some(row => row.actions?.length) && <th scope="col">{table.jobListings ? "Action" : "Actions"}</th>}
              {table.jobListings && <th scope="col">Status</th>}
            </tr></thead>
            <tbody>{rows.map((row, index) => <tr key={row.actions?.[0]?.url ?? index}>
              {row.values.map((value, position) => <td key={position}>{value}</td>)}
              {row.actions && <td><div className="workflow-actions">{row.actions.map(action =>
                <Action key={action.url} action={action} submit={submit} busy={busy} />)}</div></td>}
              {row.statusAction && <td><Action action={row.statusAction} submit={submit} busy={busy} /></td>}
            </tr>)}</tbody>
          </table>
        </div>
      )}
      {paginated && filtered.length > 10 && <nav className="pagination profile-saved-pagination" aria-label={`${table.title} pages`}>
        <button type="button" className="workflow-secondary" disabled={currentPage === 1} onClick={() => setPageNumber(currentPage - 1)}>Previous</button>
        <span aria-live="polite">Page {currentPage} of {pageCount}</span>
        <button type="button" className="workflow-secondary" disabled={currentPage === pageCount} onClick={() => setPageNumber(currentPage + 1)}>Next</button>
      </nav>}
    </section>
  );
}

function DashboardTables({ tables, busy, submit }: { tables: Table[]; busy: boolean; submit: SubmitAction }) {
  const [selected, setSelected] = useState(() => {
    const hash = typeof window === "undefined" ? "" : window.location.hash.slice(1);
    return tables.find(table => table.id === hash)?.id ?? tables[0]?.id;
  });
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const targets: Record<string, number> = {
      ArrowLeft: (index - 1 + tables.length) % tables.length,
      ArrowRight: (index + 1) % tables.length, Home: 0, End: tables.length - 1,
    };
    const next = targets[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setSelected(tables[next].id);
    buttons.current[next]?.focus();
  }

  return <>
    <div className="dashboard-tabs" role="tablist" aria-label="Recruiter dashboard">
      {tables.map((table, index) => <button key={table.id} type="button" role="tab" id={`tab-${table.id}`}
        ref={element => { buttons.current[index] = element; }} aria-controls={table.id}
        aria-selected={selected === table.id} tabIndex={selected === table.id ? 0 : -1}
        onClick={() => setSelected(table.id)} onKeyDown={event => move(event, index)}>{table.title}</button>)}
    </div>
    {tables.map(table => <WorkflowTable key={table.id} table={table} submit={submit} busy={busy}
      tabbed hidden={selected !== table.id} />)}
  </>;
}

export default function Workflow({ path, account }: { path: string; account: boolean }) {
  const router = useRouter();
  const [page, setPage] = useState<WorkflowPage>();
  const [errors, setErrors] = useTimedFeedback<string[]>([]);
  const [accountErrors, setAccountErrors] = useTimedFeedback<Errors>({});
  const [message, setMessage] = useTimedFeedback("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const jobForm = path === "/post/" || /^\/job\/[^/]+\/edit\/$/.test(path);
  const jobParent = path.match(/^(\/job\/[^/]+\/)(?:edit|apply|delete)\/$/);
  const navigationParent = account ? { label: "Sign in", href: "/login/" }
    : jobParent ? { label: "Job details", href: jobParent[1] }
    : path.startsWith("/profile/") ? { label: "Profile", href: "/profile/" }
    : path === "/dashboard/" ? undefined : { label: "Dashboard", href: "/dashboard/" };

  useEffect(() => {
    if (errors.length) feedbackRef.current?.focus();
  }, [errors]);

  useEffect(() => {
    const controller = new AbortController();
    request(path + window.location.search, undefined, controller.signal).then((result) => {
      if (!result) return;
      if (result.title) setPage(result as WorkflowPage);
      else {
        setLoadFailed(true);
        setErrors([result.error ?? "This page couldn’t be loaded."]);
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setLoadFailed(true);
        setErrors(["This page couldn’t be loaded. Please try again."]);
      }
    });
    return () => controller.abort();
  }, [path, setErrors]);

  async function submit(event: FormEvent<HTMLFormElement>, action?: WorkflowAction) {
    event.preventDefault();
    if (busy) return;
    const element = event.currentTarget;
    const body = new FormData(element);
    if (action?.confirm) {
      const result = await Swal.fire({ title: "Are you sure?", text: action.confirm, icon: "warning",
        showCancelButton: true, confirmButtonText: "Yes", cancelButtonText: "No", focusCancel: true,
        confirmButtonColor: getComputedStyle(document.documentElement).getPropertyValue("--teal").trim() });
      if (!result.isConfirmed) return;
    }
    if (account && body.has("new_password1")) {
      const issues = newPasswordErrors(body, "new_password1", "new_password2");
      if (Object.keys(issues).length) {
        setAccountErrors(issues);
        focusFirstError(element, issues);
        return;
      }
    }
    setBusy(true);
    setErrors([]);
    setAccountErrors({});
    setMessage("");
    try {
      const result = await request(action?.url ?? path + window.location.search, body);
      if (!result) return;
      if (result.applicationDetails) {
        setPage(result as WorkflowPage);
        setMessage("Application status updated successfully.");
        return;
      }
      if (result.success && /^\/job\/[^/]+\/apply\/$/.test(path)) {
        router.replace("/dashboard/");
        return;
      }
      if ((action?.jobActive !== undefined || action?.icon === "withdraw") && result.tables) {
        setPage(result as WorkflowPage);
        setMessage(result.message ?? "");
        return;
      }
      if (account && result.forms?.[0]) {
        const { fields, errors: generalErrors } = result.forms[0];
        const issues: Errors = Object.fromEntries(fields.map(field => [field.name, field.errors]));
        setAccountErrors({ ...issues, __all__: generalErrors });
        focusFirstError(element, issues);
        return;
      }
      if (account && result.title && result.actions?.length) {
        setPage(result as WorkflowPage);
        return;
      }
      const issues = [...collectErrors(result.error), ...collectErrors(result.errors), ...collectErrors(result.details), ...pageErrors(result)];
      setErrors(issues.length ? [...new Set(issues)] : ["The change could not be saved."]);
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "The change could not be saved."]);
    } finally {
      setBusy(false);
    }
  }

  if (account) {
    const form = page?.forms?.[0];
    return (
      <main id="main" tabIndex={-1} className="jp-width">
        <section className="account-panel account-panel--compact" aria-labelledby="reset-heading" aria-busy={busy}>
          <PageNavigation current={page?.title ?? "Password reset"} parent={navigationParent} />
          <div className="account-heading">
            <h1 id="reset-heading">{page?.title ?? (loadFailed ? "Page unavailable" : "Loading…")}</h1>
            {!form && page?.description && <p>{page.description}</p>}
          </div>
          {errors.length > 0 && <div ref={feedbackRef} className="account-error" role="alert" tabIndex={-1}>{errors.join(" ")}</div>}
          {loadFailed && <button className="workflow-secondary" type="button" onClick={() => window.location.reload()}>Reload page</button>}
          {form && (
            <form className="account-form" onSubmit={submit}>
              <AccountFormError errors={accountErrors} />
              {form.fields.map(field => {
                const password = field.kind === "password";
                return <AccountField key={field.name} name={field.name} label={field.label}
                  type={password ? "password" : "email"} autoComplete={password ? "new-password" : "email"}
                  maxLength={password ? undefined : 254} errors={accountErrors} />;
              })}
              <button className="primary account-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : form.submit}</button>
              <p className="account-links"><Link href="/login/">Back to sign in</Link></p>
            </form>
          )}
          {page?.actions?.map(action => <Link key={action.url} className="primary account-submit" href={action.url}>{action.label}</Link>)}
        </section>
      </main>
    );
  }

  return (
    <main id="main" tabIndex={-1} className={page?.applicationDetails ? "application-review-page" : jobForm ? "job-post-page" : /^\/job\/[^/]+\/apply\/$/.test(path) ? "job-apply-page" : undefined}>
      <section className="jp-page-hero">
        <div className="jp-width">
          <PageNavigation current={page?.title ?? "Loading…"} parent={navigationParent} />
          <h1>{page?.title ?? (loadFailed ? "Page unavailable" : "Loading…")}</h1>
          {page?.description && <p className="job-detail-location">{page.description}</p>}
        </div>
      </section>
      <div className="jp-width workflow-content" aria-busy={busy}>
        {loadFailed && <button className="workflow-secondary" type="button" onClick={() => window.location.reload()}>Reload page</button>}
        {errors.length > 0 && <div ref={feedbackRef} tabIndex={-1} className="account-error" role="alert"><ul>
          {errors.map((error) => <li key={error}>{error}</li>)}
        </ul></div>}
        {message && <p className="contact-success" role="status">{message}</p>}
        {page?.applicationDetails && <ApplicationReview key={page.applicationDetails.status} data={page.applicationDetails} busy={busy} submit={submit} />}
        {page?.actions && <div className="workflow-actions">
          {page.actions.map((action) => <Action key={action.url} action={action} submit={submit} busy={busy} />)}
        </div>}
        {page?.facts && <dl className="workflow-panel workflow-facts">
          {page.facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>}
        {page?.tables && (page.tableTabs ? <DashboardTables tables={page.tables} submit={submit} busy={busy} />
          : page.tables.map(table => <WorkflowTable key={table.id ?? table.title} table={table} submit={submit} busy={busy} />))}
        {page?.forms?.map((form, index) => <SubmitForm key={index} form={form} submit={submit} busy={busy} />)}
      </div>
    </main>
  );
}
