"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { updateSavedJob } from "./save-job";

type SavedJob = { id: string; title: string; company: string; location: string; path: string | null };

export default function ProfileSavedJobs({ signIn }: { signIn: () => void }) {
  const [jobs, setJobs] = useState<SavedJob[]>();
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [removing, setRemoving] = useState<string>();
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/saved-jobs/?include=jobs", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (response.status === 401) return signIn();
        if (!response.ok) throw new Error();
        setJobs((await response.json()).jobs);
      }).catch(() => {
        if (!controller.signal.aborted) setError("Saved jobs couldn’t be loaded. Switch back to this tab to try again.");
      });
    return () => controller.abort();
  }, [signIn]);

  async function remove(job: SavedJob) {
    if (removing) return;
    setRemoving(job.id);
    setError("");
    setFeedback("");
    try {
      const saved = await updateSavedJob(job.id, false);
      if (saved === null) return signIn();
      if (saved) throw new Error();
      setJobs(previous => previous?.filter(item => item.id !== job.id));
      setFeedback(`Removed ${job.title} from saved jobs.`);
      requestAnimationFrame(() => status.current?.focus());
    } catch {
      setError("The job couldn’t be removed. Please try again.");
    } finally {
      setRemoving(undefined);
    }
  }

  return <div className="workflow-panel profile-saved-jobs">
    {error && <p className="account-error" role="alert">{error}</p>}
    <p ref={status} role="status" tabIndex={-1}>{feedback}</p>
    {!jobs && !error && <p role="status">Loading saved jobs…</p>}
    {jobs?.length === 0 && <p>You haven’t saved any jobs yet. <Link href="/jobs/" className="jp-back-link">Browse jobs</Link></p>}
    {!!jobs?.length && <ul>
      {jobs.map(job => <li key={job.id}>
        <div>
          <h2>{job.path ? <Link href={job.path} prefetch={false}>{job.title}</Link> : job.title}</h2>
          <p>{job.company} · {job.location}</p>
          {!job.path && <p>Listing closed</p>}
        </div>
        <button className="workflow-secondary" type="button" disabled={!!removing}
          aria-label={`Remove ${job.title} from saved jobs`}
          onClick={() => remove(job)}>{removing === job.id ? "Removing…" : "Remove"}</button>
      </li>)}
    </ul>}
  </div>;
}
