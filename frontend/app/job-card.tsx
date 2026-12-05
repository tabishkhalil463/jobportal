import Link from "next/link";
import SaveJob from "./save-job";
import ControlIcon from "./jobs/control-icon";
import JobLinkStatus from "./job-link-status";

export type JobCardData = {
  id: string; title: string; company: string; category?: string; location: string;
  type: string; workplace?: string; experience_level?: string; salary: string;
  summary: string; posted_on?: string; path: string;
};

type ClosedJobCard = Pick<JobCardData, "id" | "title" | "company" | "location"> & { path: null };
const postedDate = new Intl.DateTimeFormat("en-PK", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

export default function JobCard({ job, onUnsave }: { job: JobCardData | ClosedJobCard; onUnsave?: () => void }) {
  const listing = job.path === null ? null : job;
  return <li className="job-card polished-job-card">
    <article className="job-card-surface">
      <div className="directory-company">
        <img className="company-avatar" src="/icon.svg" width="42" height="42" alt="" />
        <div><p className="company">{job.company}</p>{listing?.category && <p className="company-category">{listing.category}</p>}</div>
      </div>
      <SaveJob id={job.id} title={job.title} onUnsave={onUnsave} />
      <h3>{listing ? <Link href={listing.path} prefetch={false}>{job.title}</Link> : job.title}</h3>
      <p className="job-meta"><ControlIcon name="location" />{job.location}</p>
      {listing ? <>
        <div className="job-attributes">{[listing.type, listing.workplace || "Workplace not specified", listing.experience_level || "Experience not specified"].filter(Boolean).map(value => <span key={value}>{value}</span>)}</div>
        <p className="summary">{listing.summary}</p>
        <strong className="salary">{listing.salary}</strong>
        <div className="job-card-bottom">
          {listing.posted_on && <time dateTime={listing.posted_on}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l-3 3"/></svg>Posted {postedDate.format(new Date(listing.posted_on))}</time>}
          <Link className="primary job-role-link" href={listing.path} prefetch={false} aria-label={`View ${job.title}`}>
            <JobLinkStatus />
          </Link>
        </div>
      </> : <p className="summary">Listing closed</p>}
    </article>
  </li>;
}
