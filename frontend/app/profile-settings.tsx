"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { AccountField, AccountFormError, focusFirstError, newPasswordErrors, type Errors } from "./account-form";
import { WorkflowField } from "./workflow-fields";
import type { Field, WorkflowForm } from "./workflow-types";
import CountryCodePicker from "./country-code-picker";
import ProfileSavedJobs from "./profile-saved-jobs";
import { useTimedFeedback } from "./timed-feedback";
import ProfilePhotoEditor from "./profile-photo-editor";
import SectionIcon from "./section-icon";

type Action = "profile" | "password" | "delete";
type Tab = "profile" | "settings" | "saved";
type SettingsResponse = {
  forms?: Record<Action, WorkflowForm>;
  form?: WorkflowForm;
  errors?: Errors;
  error?: string;
  message?: string;
  redirect?: string;
  photo?: string | null;
};

const settingsUrl = "/api/v1/profile/settings/";
const tabs: { id: Tab; label: string; icon: string }[] = [
  { id: "profile", label: "Profile", icon: "profile" },
  { id: "settings", label: "Account settings", icon: "settings" },
  { id: "saved", label: "Saved jobs", icon: "saved" },
];

function signIn() {
  window.location.assign("/login/?next=%2Fprofile%2F");
}

function validateProfile(body: FormData): Errors {
  const errors: Errors = {};
  for (const [name, label] of [["first_name", "first name"], ["last_name", "last name"]]) {
    if (!String(body.get(name) ?? "").trim()) errors[name] = [`Enter your ${label}.`];
  }
  const phone = String(body.get("phone") ?? "").trim();
  const code = String(body.get("country_code") ?? "");
  if (phone && code !== "existing" && !/^\+?[0-9]{5,15}$/.test(phone.replace(/[\s().-]/g, ""))) {
    errors.phone = ["Enter a valid local phone number for the selected country code."];
  }
  return errors;
}

function ProfileField({ field, errors }: { field: Field; errors: Errors }) {
  if (field.name === "country_code") {
    return <CountryCodePicker field={{ ...field, errors: errors[field.name] ?? [] }} />;
  }
  if (field.kind === "password") {
    return <AccountField name={field.name} label={field.label} type="password"
      autoComplete={field.name.startsWith("new_") ? "new-password" : "current-password"} errors={errors} />;
  }
  return <WorkflowField field={{ ...field, errors: errors[field.name] ?? [] }} />;
}

function ProfileBio({ field, errors }: { field: Field; errors: Errors }) {
  const [bio, setBio] = useState(String(field.value ?? ""));
  const maximum = Number(field.attrs.maxlength ?? 1000);
  const issues = errors.bio;
  return <div className="workflow-field">
    <label htmlFor="bio">{field.label}</label>
    <textarea id="bio" name="bio" rows={4} placeholder="Tell us a little about yourself…" value={bio}
      maxLength={maximum} onChange={event => setBio(event.target.value)} aria-invalid={!!issues?.length}
      aria-describedby={issues?.length ? "bio-count bio-errors" : "bio-count"} />
    {!!issues?.length && <small className="workflow-error-text" id="bio-errors">{issues.join(" ")}</small>}
    <small className="profile-bio-count" id="bio-count">{bio.length} / {maximum} characters</small>
  </div>;
}

export default function ProfileSettings() {
  const router = useRouter();
  const [forms, setForms] = useState<SettingsResponse["forms"]>();
  const [tab, setTab] = useState<Tab>("profile");
  const [validation, setValidation] = useTimedFeedback<Partial<Record<Action, Errors>>>({});
  const [feedback, setFeedback] = useTimedFeedback("");
  const [loadError, setLoadError] = useTimedFeedback("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState<Action>();
  const [profileRevision, setProfileRevision] = useState(0);
  const [photo, setPhoto] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pending = useRef(false);
  const tabButtons = useRef<Record<Tab, HTMLButtonElement | null>>({ profile: null, settings: null, saved: null });

  useEffect(() => {
    const controller = new AbortController();
    fetch(settingsUrl, { cache: "no-store", signal: controller.signal }).then(async response => {
      if (response.status === 401) return signIn();
      const result: SettingsResponse = await response.json();
      if (!response.ok || !result.forms) throw new Error();
      setForms(result.forms);
      setPhoto(result.photo ?? null);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setLoadFailed(true);
        setLoadError("Your settings could not be loaded.");
      }
    });
    return () => controller.abort();
  }, [setLoadError]);

  function moveTab(event: KeyboardEvent<HTMLButtonElement>) {
    const index = tabs.findIndex(({ id }) => id === tab);
    const targets: Partial<Record<string, Tab>> = {
      ArrowLeft: tabs[(index + tabs.length - 1) % tabs.length].id,
      ArrowRight: tabs[(index + 1) % tabs.length].id,
      ArrowUp: tabs[(index + tabs.length - 1) % tabs.length].id,
      ArrowDown: tabs[(index + 1) % tabs.length].id,
      Home: "profile", End: "saved",
    };
    const next = targets[event.key];
    if (!next) return;
    event.preventDefault();
    setTab(next);
    tabButtons.current[next]?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>, action: Action) {
    event.preventDefault();
    if (pending.current) return;
    const element = event.currentTarget;
    const body = new FormData(element);
    body.set("action", action);
    const issues = action === "profile" ? validateProfile(body)
      : action === "password" ? newPasswordErrors(body, "new_password1", "new_password2") : {};
    setValidation(previous => ({ ...previous, [action]: issues }));
    setFeedback("");
    if (Object.keys(issues).length) {
      focusFirstError(element, issues);
      return;
    }
    pending.current = true;
    setBusy(action);
    try {
      const csrf = await fetch("/api/v1/auth/csrf/", { cache: "no-store" });
      if (!csrf.ok) throw new Error();
      const response = await fetch(settingsUrl, {
        method: "POST", body, headers: { "X-CSRFToken": (await csrf.json()).csrf_token },
      });
      if (response.status === 401) return signIn();
      const result: SettingsResponse = await response.json();
      if (!response.ok) {
        const errors = result.errors ?? { __all__: [result.error ?? "We couldn’t complete that request."] };
        setValidation(previous => ({ ...previous, [action]: errors }));
        focusFirstError(element, errors);
      } else if (result.redirect === "/" || result.redirect === "/login/") {
        window.location.assign(result.redirect);
      } else if (action === "profile" && result.form && result.message) {
        const updatedForm = result.form;
        setForms(previous => previous && { ...previous, profile: updatedForm });
        setProfileRevision(revision => revision + 1);
        setFeedback(result.message);
      } else {
        throw new Error();
      }
    } catch {
      const errors = { __all__: ["We couldn’t complete that request. Please try again."] };
      setValidation(previous => ({ ...previous, [action]: errors }));
      focusFirstError(element, errors);
    } finally {
      pending.current = false;
      setBusy(undefined);
    }
  }

  const profileErrors = validation.profile ?? {};
  const profileField = (field: Field) => <ProfileField key={field.name} field={field} errors={profileErrors} />;
  const profile = forms?.profile.fields;
  const name = profile?.slice(0, 2).map(field => field.value).filter(Boolean).join(" ");
  const bio = profile?.find(field => field.name === "bio");

  return <main className="jp-width profile-settings" id="main" tabIndex={-1}>
    <header className="profile-settings-heading">
      <h1>Your account</h1>
      <p>Manage your profile, account settings and saved opportunities.</p>
    </header>
    {loadError && <p className="account-error" role="alert">{loadError}</p>}
    {!forms && !loadFailed && <p role="status">Loading your settings…</p>}
    {loadFailed && <button type="button" className="workflow-secondary" onClick={() => window.location.reload()}>Reload profile</button>}
    <div className="profile-settings-layout">
    <aside className="workflow-panel profile-settings-sidebar">
      <div className="profile-settings-identity">
        {forms && <ProfilePhotoEditor photo={photo} onChange={value => {
          setPhoto(value);
          router.refresh();
        }} />}
        {name && <p className="profile-member-name">{name}</p>}
        <p>JobPortal member</p>
      </div>
      <div className="profile-settings-tabs" role="tablist" aria-label="Account">
        {tabs.map(({ id, label, icon }) => <button key={id} type="button" role="tab" id={`tab-${id}`}
          ref={element => { tabButtons.current[id] = element; }} aria-controls={`panel-${id}`}
          aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} onKeyDown={moveTab}>
          <SectionIcon name={icon} />{label}</button>)}
      </div>
    </aside>
    <div className="profile-settings-content">
    <div role="tabpanel" id="panel-profile" aria-labelledby="tab-profile" hidden={tab !== "profile"}>
      {profile && <form key={profileRevision} className="workflow-panel account-form" onSubmit={event => submit(event, "profile")} aria-busy={busy === "profile"}>
        <div className="profile-card-heading">
          <h2>Personal information</h2>
          <p>Manage your personal details and contact information.</p>
        </div>
        <AccountFormError errors={profileErrors} />
        <div className="account-fields account-fields--pair">{profile.slice(0, 2).map(profileField)}</div>
        <div className="profile-contact-fields">
          {profile.slice(2, 3).map(profileField)}
          <div className="profile-phone-fields">{profile.slice(3, 5).map(profileField)}</div>
        </div>
        {bio && <ProfileBio field={bio} errors={profileErrors} />}
        {feedback && <p role="status">{feedback}</p>}
        <div className="profile-form-actions">
          <button type="button" className="workflow-secondary" disabled={!!busy} onClick={() => {
            setValidation(previous => ({ ...previous, profile: {} }));
            setFeedback("");
            setProfileRevision(revision => revision + 1);
          }}>Cancel</button>
          <button type="submit" className="primary" disabled={!!busy}>{busy === "profile" ? "Saving…" : "Save changes"}</button>
        </div>
      </form>}
    </div>
    <div className="profile-account-panels" role="tabpanel" id="panel-settings" aria-labelledby="tab-settings" hidden={tab !== "settings"}>
      {forms && <>
        <form className="workflow-panel account-form" aria-labelledby="change-password-heading" onSubmit={event => submit(event, "password")} aria-busy={busy === "password"}>
          <div className="profile-card-heading">
            <h2 id="change-password-heading"><SectionIcon name="lock" />Change password</h2>
            <p>Update your password to keep your account secure.</p>
          </div>
          <AccountFormError errors={validation.password ?? {}} />
          {forms.password.fields.map(field => <ProfileField key={field.name} field={{
            ...field, label: field.name === "new_password2" ? "Confirm new password" : field.label,
          }} errors={validation.password ?? {}} />)}
          <div className="profile-form-actions"><button type="submit" className="primary" disabled={!!busy}>{busy === "password" ? "Updating…" : "Update password"}</button></div>
        </form>
        <section className="workflow-panel profile-danger-zone" aria-labelledby="danger-zone-heading">
          <div className="profile-card-heading"><h2 id="danger-zone-heading">Danger zone</h2></div>
          <div className="profile-danger-intro">
            <div><h3>Delete account</h3><p>This permanently removes your account and its records. For recruiters, it also removes listings and their applications.</p></div>
            {!confirmDelete && <button type="button" className="workflow-secondary workflow-danger"
              onClick={() => setConfirmDelete(true)}>Delete account</button>}
          </div>
          {confirmDelete && <form className="account-form" aria-label="Confirm account deletion"
            onSubmit={event => submit(event, "delete")} aria-busy={busy === "delete"}>
            <AccountFormError errors={validation.delete ?? {}} />
            {forms.delete.fields.map(field => <ProfileField key={field.name} field={field} errors={validation.delete ?? {}} />)}
            <div className="profile-form-actions">
              <button type="button" className="workflow-secondary" disabled={!!busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
              <button type="submit" className="workflow-secondary workflow-danger" disabled={!!busy}>{busy === "delete" ? "Deleting…" : "Delete account permanently"}</button>
            </div>
          </form>}
        </section>
      </>}
    </div>
    <div role="tabpanel" id="panel-saved" aria-labelledby="tab-saved" hidden={tab !== "saved"}>
      {tab === "saved" && <ProfileSavedJobs signIn={signIn} />}
    </div>
    </div>
    </div>
  </main>;
}
