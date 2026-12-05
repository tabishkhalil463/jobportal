"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import JobCard, { type JobCardData } from "./job-card";
import { useTimedFeedback } from "./timed-feedback";

type SavedJob = JobCardData | (Pick<JobCardData, "id" | "title" | "company" | "location"> & { path: null });

export default function ProfileSavedJobs({ signIn }: { signIn: () => void }) {
  const [jobs, setJobs] = useState<SavedJob[]>();
  const [error, setError] = useTimedFeedback("");
  const [feedback, setFeedback] = useTimedFeedback("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sort, setSort] = useState("recent");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/saved-jobs/?include=jobs", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (response.status === 401) return signIn();
        if (!response.ok) throw new Error();
        setJobs((await response.json()).jobs);
      }).catch(() => {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
          setError("Saved jobs couldn’t be loaded.");
        }
      });
    return () => controller.abort();
  }, [attempt, signIn, setError]);

  function remove(job: SavedJob) {
    setJobs(previous => previous?.filter(item => item.id !== job.id));
    setFeedback(`Removed ${job.title} from saved jobs.`);
    document.getElementById("tab-saved")?.focus({ preventScroll: true });
  }

  return <div className="profile-saved-jobs">
    <div className="profile-saved-heading">
      <div><h2>Saved jobs</h2>{jobs && <p>{jobs.length} saved {jobs.length === 1 ? "opportunity" : "opportunities"}</p>}</div>
      {!!jobs?.length && <select aria-label="Sort saved jobs" value={sort} onChange={event => setSort(event.target.value)}>
        <option value="recent">Recently saved</option><option value="oldest">Oldest saved</option>
      </select>}
    </div>
    {error && <p className="account-error" role="alert">{error}</p>}
    <p role="status">{feedback}</p>
    {!jobs && !loadFailed && <p role="status">Loading saved jobs…</p>}
    {loadFailed && <button type="button" className="workflow-secondary" onClick={() => {
      setError("");
      setLoadFailed(false);
      setAttempt(previous => previous + 1);
    }}>Retry loading saved jobs</button>}
    {jobs?.length === 0 && <p>You haven’t saved any jobs yet. <Link href="/jobs/" className="jp-back-link">Browse jobs</Link></p>}
    {!!jobs?.length && <ul className="job-grid directory-job-grid">
      {(sort === "oldest" ? [...jobs].reverse() : jobs).map(job => <JobCard key={job.id} job={job} onUnsave={() => remove(job)} />)}
    </ul>}
  </div>;
}
