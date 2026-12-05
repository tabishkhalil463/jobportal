"use client";

import { useEffect, useState } from "react";
import { useTimedFeedback } from "./timed-feedback";

let savedRequest: Promise<{ids: string[]} | null> | undefined;
const savedIds = new Set<string>();

export async function updateSavedJob(id: string, saved: boolean): Promise<boolean | null> {
  const csrf = await fetch("/api/v1/auth/csrf/", { cache: "no-store" });
  if (!csrf.ok) throw new Error("Could not prepare the request.");
  const { csrf_token } = await csrf.json();
  const body = new FormData();
  body.set("job_id", id);
  body.set("saved", String(saved));
  const response = await fetch("/api/v1/saved-jobs/", {
    method: "POST", headers: { "X-CSRFToken": csrf_token }, body,
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Could not update the saved job.");
  const { saved: next } = await response.json();
  if (next) savedIds.add(id); else savedIds.delete(id);
  return next;
}

export default function SaveJob({ id, title, onUnsave }: { id: string; title: string; onUnsave?: () => void }) {
  const [saved, setSaved] = useState(!!onUnsave);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useTimedFeedback("");
  useEffect(() => {
    if (onUnsave) return;
    let active = true;
    savedRequest ??= fetch("/api/v1/saved-jobs/", { cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(result => { result?.ids.forEach((value: string) => savedIds.add(value)); return result; })
      .catch(() => { savedRequest = undefined; return null; });
    savedRequest.then(() => { if (active) setSaved(savedIds.has(id)); });
    return () => { active = false; };
  }, [id, onUnsave]);
  async function toggle() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await updateSavedJob(id, !saved);
      if (next === null) {
        window.location.assign(`/login/?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }
      setSaved(next);
      if (!next) onUnsave?.();
    } catch { setError("Couldn’t update saved job. Try again."); }
    finally { setBusy(false); }
  }
  return <div className="job-save-control">
    <button type="button" aria-label={`${saved ? "Unsave" : "Save"} ${title}`} aria-pressed={saved} disabled={busy} onClick={toggle}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4Z" /></svg>
    </button>
    {error && <span className="job-save-error" role="alert">{error}</span>}
  </div>;
}
