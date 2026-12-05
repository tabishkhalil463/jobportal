import Link from "next/link";
import SaveJob from "./save-job";
import ControlIcon from "./jobs/control-icon";
import JobLinkStatus from "./job-link-status";

export type JobCardData = {
  id: string; title: string; company: string; category?: string; location: string;
  type: string; workplace?: string; experience_level?: string; salary: string;
  summary: string; posted_on?: string; path: string;
};

export default function JobCard({ job }: { job: JobCardData }) {
  return <li className="job-card polished-job-card">
    <article className="job-card-surface">
      <div className="directory-company">
        <img className="company-avatar" src="/icon.svg" width="42" height="42" alt="" />
        <div><p className="company">{job.company}</p>{job.category && <p className="company-category">{job.category}</p>}</div>
      </div>
      <SaveJob id={job.id} title={job.title} />
      <h3><Link href={job.path} prefetch={false}>{job.title}</Link></h3>
      <p className="job-meta"><ControlIcon name="location" />{job.location}</p>
      <div className="job-attributes">{[job.type, job.workplace || "Workplace not specified", job.experience_level || "Experience not specified"].filter(Boolean).map(value => <span key={value}>{value}</span>)}</div>
      <p className="summary">{job.summary}</p>
      <strong className="salary">{job.salary}</strong>
      <div className="job-card-bottom">
        {job.posted_on && <time dateTime={job.posted_on}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l-3 3"/></svg>Posted {new Intl.DateTimeFormat("en-PK", { day:"numeric", month:"short", year:"numeric", timeZone:"UTC" }).format(new Date(job.posted_on))}</time>}
        <Link className="primary job-role-link" href={job.path} prefetch={false} aria-label={`View ${job.title}`}>
          <JobLinkStatus />
        </Link>
      </div>
    </article>
  </li>;
}
