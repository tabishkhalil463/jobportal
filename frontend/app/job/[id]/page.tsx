import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { fetchPortalApi, getPortalSession, getPortalViewer } from "../../portal-api";
import { PortalFooter, PortalHeader } from "../../portal-chrome";

type JobDetail = {
  id: string;
  path: string;
  company_path?: string;
  title: string;
  company: string;
  location: string;
  type: string;
  salary: string;
  category: string;
  description: string;
  requirements: string;
  posted_on: string;
  can_manage: boolean;
  can_apply: boolean;
};

const postedDate = new Intl.DateTimeFormat("en-PK", {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^(?:[1-9]\d{0,18}|(?:[a-z0-9_-]+--)?[0-9a-f-]{36})$/.test(id)) notFound();
  const session = await getPortalSession();
  const [viewer, response] = await Promise.all([
    getPortalViewer(session),
    fetchPortalApi(`/api/v1/jobs/${id}/`, session.session).catch(() => null),
  ]);
  if (response?.status === 404) notFound();
  const job: JobDetail | null = response?.ok ? await response.json() : null;

  if (job && `/job/${id}/` !== job.path) permanentRedirect(job.path);

  return (
    <>
      <Link className="skip-link" href="#main">Skip to content</Link>
      <PortalHeader viewer={viewer} />
      <main id="main" tabIndex={-1}>
        <section className="jp-page-hero" aria-labelledby="job-heading">
          <div className="jp-width">
            <Link className="jp-back-link" href="/jobs/">← Browse jobs</Link>
            {job && <p className="job-detail-company">{job.company_path ? <Link href={job.company_path}>{job.company}</Link> : job.company}</p>}
            <h1 id="job-heading">{job?.title ?? "Job details unavailable"}</h1>
            {job && <p className="job-detail-location">{job.location} · {job.type}</p>}
          </div>
        </section>
        <div className="jp-width job-detail-layout">
          {job ? (
            <>
              <article className="job-detail-panel">
                <h2>About the role</h2>
                <p>{job.description}</p>
                <h2>Requirements</h2>
                <p>{job.requirements}</p>
              </article>
              <aside className="job-detail-panel job-detail-facts" aria-label="Job information">
                <h2>Job information</h2>
                <dl>
                  <div><dt>Salary</dt><dd>{job.salary}</dd></div>
                  <div><dt>Category</dt><dd>{job.category}</dd></div>
                  <div><dt>Posted</dt><dd><time dateTime={job.posted_on}>{postedDate.format(new Date(job.posted_on))}</time></dd></div>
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
          ) : <p className="empty">Job details are temporarily unavailable. <Link href={`/job/${id}/`}>Try again</Link>.</p>}
        </div>
      </main>
      <PortalFooter viewer={viewer} />
    </>
  );
}


export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^(?:[1-9]\d{0,18}|(?:[a-z0-9_-]+--)?[0-9a-f-]{36})$/.test(id)) return {};
  const response = await fetchPortalApi(`/api/v1/jobs/${id}/`).catch(() => null);
  if (!response?.ok) return {};
  const job: JobDetail = await response.json();
  return { title: `${job.title} at ${job.company} | JobPortal`, alternates: { canonical: job.path } };
}
