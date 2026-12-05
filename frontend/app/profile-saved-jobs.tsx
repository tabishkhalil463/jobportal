"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import JobCard, { type JobCardData } from "./job-card";
import { useTimedFeedback } from "./timed-feedback";

type SavedJob = JobCardData | (Pick<JobCardData, "id" | "title" | "company" | "location"> & { path: null });
type SavedJobsPage = { jobs: SavedJob[]; count: number; page: number; pages: number };

export default function ProfileSavedJobs({ signIn }: { signIn: () => void }) {
  const [results, setResults] = useState<SavedJobsPage>();
  const [error, setError] = useTimedFeedback("");
  const [feedback, setFeedback] = useTimedFeedback("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("recent");
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ include: "jobs", page: String(page), sort });
    fetch(`/api/v1/saved-jobs/?${query}`, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (response.status === 401) return signIn();
        if (!response.ok) throw new Error();
        setResults(await response.json());
      }).catch(() => {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
          setError("Saved jobs couldn’t be loaded.");
        }
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt, page, signIn, sort, setError]);

  function loadPage(number: number, moveFocus = false) {
    setError("");
    setLoadFailed(false);
    setLoading(true);
    setPage(number);
    setAttempt(previous => previous + 1);
    if (moveFocus) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "nearest" });
    }
  }

  function remove(job: SavedJob) {
    setFeedback(`Removed ${job.title} from saved jobs.`);
    loadPage(results?.page ?? page);
    document.getElementById("tab-saved")?.focus({ preventScroll: true });
  }

  return <div className="profile-saved-jobs">
    <div className="profile-saved-heading">
      <div><h2 ref={heading} tabIndex={-1}>Saved jobs</h2>{results && <p>{results.count} saved {results.count === 1 ? "opportunity" : "opportunities"}</p>}</div>
      {!!results?.count && <select aria-label="Sort saved jobs" value={sort} disabled={loading} onChange={event => {
        setSort(event.target.value);
        loadPage(1);
      }}>
        <option value="recent">Recently saved</option><option value="oldest">Oldest saved</option>
      </select>}
    </div>
    {error && <p className="account-error" role="alert">{error}</p>}
    <p role="status">{feedback}</p>
    {loading && <p role="status">Loading saved jobs…</p>}
    {loadFailed && <button type="button" className="workflow-secondary" onClick={() => loadPage(page)}>Retry loading saved jobs</button>}
    {!loading && !loadFailed && results?.count === 0 && <p>You haven’t saved any jobs yet. <Link href="/jobs/" className="jp-back-link">Browse jobs</Link></p>}
    {!loading && !loadFailed && !!results?.jobs.length && <ul className="job-grid directory-job-grid">
      {results.jobs.map(job => <JobCard key={job.id} job={job} onUnsave={() => remove(job)} />)}
    </ul>}
    {results && results.pages > 1 && <nav className="pagination profile-saved-pagination" aria-label="Saved jobs pagination">
      <button type="button" className="workflow-secondary" disabled={loading || results.page === 1}
        onClick={() => loadPage(results.page - 1, true)}>Previous</button>
      <span aria-live="polite">Page {results.page} of {results.pages}</span>
      <button type="button" className="workflow-secondary" disabled={loading || results.page === results.pages}
        onClick={() => loadPage(results.page + 1, true)}>Next</button>
    </nav>}
  </div>;
}
