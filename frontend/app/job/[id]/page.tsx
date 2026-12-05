import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { fetchPortalApi, getPortalSession, getPortalViewer } from "../../portal-api";
import { PortalFooter, PortalHeader } from "../../portal-chrome";
import { TimedNotice } from "../../timed-feedback";

type JobDetail = {
  id: string;
  path: string;
  title: string;
  company: string;
  company_description?: string;
  company_html?: string;
  description_html?: string;
  requirements_html?: string;
  location: string;
  salary: string;
  workplace?: string;
  experience_level?: string;
  department?: string | null;
  description: string;
  requirements: string;
  requirement_items?: string[];
  can_manage: boolean;
  can_apply: boolean;
};

const jobIdPattern = /^(?:[1-9]\d{0,18}|(?:[a-z0-9_-]+--)?[0-9a-f-]{36})$/;

const getJobDetail = cache(async (id: string, session?: string) => {
  try {
    const response = await fetchPortalApi(`/api/v1/jobs/${id}/`, session);
    const job: JobDetail | null = response.ok ? await response.json() : null;
    return { job, missing: response.status === 404 };
  } catch {
    return { job: null, missing: false };
  }
});

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!jobIdPattern.test(id)) notFound();
  const session = await getPortalSession();
  const [viewer, { job, missing }] = await Promise.all([
    getPortalViewer(session),
    getJobDetail(id, session.session),
  ]);
  if (missing) notFound();

  if (job && `/job/${id}/` !== job.path) permanentRedirect(job.path);
  const requirements = job?.requirement_items ?? job?.requirements?.split(/\r?\n/).filter(Boolean) ?? [];

  return (
    <>
      <Link className="skip-link" href="#main">Skip to content</Link>
      <PortalHeader viewer={viewer} />
      <main id="main" tabIndex={-1}>
        <section className="jp-page-hero" aria-labelledby="job-heading">
          <div className="jp-width">
            <div className="job-detail-navigation"><Link className="jp-back-link" href="/jobs/">← Browse jobs</Link></div>
            {job && <p className="job-detail-company">{job.company}</p>}
            <h1 id="job-heading">{job?.title ?? "Job details unavailable"}</h1>
          </div>
        </section>
        <div className="jp-width job-detail-layout">
          {job ? (
            <>
              <article className="job-detail-panel job-detail-content">
                <section aria-labelledby="about-company-heading">
                  <h2 id="about-company-heading">About the company</h2>
                  {job.company_description && job.company_html ? <div className="rich-content" dangerouslySetInnerHTML={{ __html: job.company_html }} />
                    : <p>{job.company_description || `${job.company} is the employer listed for this position.`}</p>}
                </section>
                <section aria-labelledby="about-role-heading">
                  <h2 id="about-role-heading">About the role</h2>
                  {job.description_html ? <div className="rich-content" dangerouslySetInnerHTML={{ __html: job.description_html }} />
                    : <p>{job.description}</p>}
                </section>
                <section aria-labelledby="requirements-heading">
                  <h2 id="requirements-heading">Requirements</h2>
                  {job.requirements_html ? <div className="rich-content" dangerouslySetInnerHTML={{ __html: job.requirements_html }} /> : requirements.length ? (
                    <ul>{requirements.map((item, index) => <li key={index}>{item}</li>)}</ul>
                  ) : <p>Requirements are unspecified.</p>}
                </section>
              </article>
              <aside className="job-detail-panel job-detail-facts" aria-label="Job information">
                <h2>Job information</h2>
                <dl>
                  <div><dt>Salary</dt><dd>{job.salary}</dd></div>
                  <div><dt>Work mode</dt><dd>{job.workplace || "Unspecified"}</dd></div>
                  <div><dt>Experience</dt><dd>{job.experience_level || "Unspecified"}</dd></div>
                  <div><dt>Department</dt><dd>{job.department || "Unspecified"}</dd></div>
                  <div><dt>Location</dt><dd>{job.location || "Unspecified"}</dd></div>
                </dl>
                {job.can_apply && <Link className="primary" href={`${job.path}apply/`}>Apply now</Link>}
                {!viewer.authenticated && <Link className="primary" href={`/login/?next=${encodeURIComponent(job.path + "apply/")}`}>Sign in to apply</Link>}
                {job.can_manage && (
                  <>
                    <Link className="primary" href={`${job.path}edit/`}>Edit job</Link>
                    <Link className="jp-back-link" href={`${job.path}delete/`}>Manage listing</Link>
                  </>
                )}
              </aside>
            </>
          ) : <p className="empty"><TimedNotice>Job details are temporarily unavailable.</TimedNotice>{" "}<Link href={`/job/${id}/`}>Try again</Link>.</p>}
        </div>
      </main>
      <PortalFooter viewer={viewer} />
    </>
  );
}


export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!jobIdPattern.test(id)) return {};
  const session = await getPortalSession();
  const { job } = await getJobDetail(id, session.session);
  if (!job) return {};
  return { title: `${job.title} at ${job.company} | JobPortal`, alternates: { canonical: job.path } };
}
