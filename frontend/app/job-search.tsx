import { AboutSection, ContactSection } from "./home-info";
import Form from "next/form";
import Link from "next/link";
import JobCard from "./job-card";
import SectionIcon from "./section-icon";
import AnimatedCount from "./animated-count";
import HeroVideo from "./hero-video";
import { fetchPortalApi, getPortalSession, getPortalViewer } from "./portal-api";
import { PortalFooter, PortalHeader } from "./portal-chrome";

type Job = {
  id: string;
  title: string;
  company: string;
  category?: string;
  location: string;
  type: string;
  salary: string;
  summary: string;
  posted_on?: string;
  path: string;
};

type JobPage = { count: number; page: number; pages: number; jobs: Job[]; categories?: { id: string; name: string; job_count: number }[]; statistics?: { jobs: number; companies: number; candidates: number; categories: number }; job_types?: string[] };
export type SearchParams = Record<string, string | string[] | undefined>;

function readParam(params: SearchParams, key: string, limit: number) {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, limit) ?? "";
}

async function getJobs(query: URLSearchParams): Promise<JobPage | null> {
  try {
    const response = await fetchPortalApi(`/api/v1/jobs/?${query}`);
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export default async function JobSearch({ searchParams, directory = false }: {
  searchParams: Promise<SearchParams>; directory?: boolean;
}) {
  const params = await searchParams;
  const keyword = readParam(params, "keyword", 120);
  const location = readParam(params, "location", 100);
  const category = readParam(params, "category", 36);
  const jobType = readParam(params, "job_type", 20);
  const query = new URLSearchParams();
  if (keyword) query.set("keyword", keyword);
  if (location) query.set("location", location);
  if (category) query.set("category", category);
  if (jobType) query.set("job_type", jobType);
  const page = readParam(params, "page", 12);
  const [results, viewer] = await Promise.all([
    getJobs(new URLSearchParams([...query, ["page", page]])),
    getPortalViewer(await getPortalSession(), !directory),
  ]);
  const hasFilters = Boolean(keyword || location || category || jobType);
  const showAll = directory || hasFilters || Boolean(page) || params.view === "all";
  const visibleJobs = showAll ? results?.jobs : results?.jobs.slice(0, 6);

  function pageLink(number: number) {
    return `/jobs/?${new URLSearchParams([...query, ["page", String(number)]])}#jobs`;
  }

  return (
    <>
      <Link className="skip-link" href="#main">Skip to content</Link>
      <PortalHeader viewer={viewer} hero={!directory} />
      <main id="main" className={directory ? undefined : "homepage"} tabIndex={-1}>
        {directory ? (
          <section className="jp-page-hero" aria-labelledby="jobs-directory-title">
            <div className="jp-width">
              <h1 id="jobs-directory-title">Browse jobs</h1>
              <p className="job-detail-location">Find open roles by keyword, location, category, or job type.</p>
            </div>
          </section>
        ) : (
        <section className="hero" aria-labelledby="hero-title">
          <HeroVideo />
          <div className="container-shell hero-content">
            <h1 id="hero-title">Find your next role.</h1>
            <p>Explore open roles by job title, company, or location.</p>
            <Form className="search-form" action="/jobs/#jobs" role="search">
              <label className="search-field">
                <span className="search-field-icon search-field-icon--keyword" aria-hidden="true" />
                <span>Role or keyword</span>
                <input type="search" name="keyword" defaultValue={keyword}
                  maxLength={120} placeholder="e.g. Django developer" />
              </label>
              <label className="search-field">
                <span className="search-field-icon search-field-icon--location" aria-hidden="true" />
                <span>Location</span>
                <input type="search" name="location" defaultValue={location}
                  maxLength={100} placeholder="e.g. Lahore" />
              </label>
              <button className="primary" type="submit">Search jobs</button>
            </Form>
          </div>
        </section>
        )}
        {!directory && <>
          <section className="jp-width homepage-stats" aria-label="Platform statistics">
            {[
              {label:"Active jobs", value:results?.statistics?.jobs, icon:"jobs"},
              {label:"Companies", value:results?.statistics?.companies, icon:"companies"},
              {label:"Candidates", value:results?.statistics?.candidates, icon:"people"},
              {label:"Categories", value:results?.statistics?.categories, icon:"categories"},
            ].map(({label,value,icon}) => <div key={label}><SectionIcon name={icon} /><AnimatedCount total={value} /><span>{label}</span></div>)}
          </section>
          <section className="jp-width homepage-section" aria-labelledby="categories-heading">
            <div className="results-heading"><h2 id="categories-heading">Explore jobs by category</h2><Link className="jp-back-link" href="/jobs/">Browse all jobs</Link></div>
            <p className="section-intro">Find opportunities in your field of expertise.</p>
            <div className="category-grid">{results?.categories?.map(category => <Link key={category.id} href={`/jobs/?category=${category.id}#jobs`}><span className="category-icon"><SectionIcon name={category.name} /></span><strong>{category.name}</strong><span className="category-count">{category.job_count} {category.job_count === 1 ? "job" : "jobs"}</span></Link>)}</div>
          </section>
        </>}
        <section id="jobs"  className="container-shell results" aria-labelledby="jobs-title">
          {directory && (
            <Form className="directory-filters" action="/jobs/#jobs" role="search">
              <label>Role or keyword<input type="search" name="keyword" defaultValue={keyword} maxLength={120} /></label>
              <label>Location<input type="search" name="location" defaultValue={location} maxLength={100} /></label>
              <label>Category
                <select name="category" defaultValue={category}>
                  <option value="">All categories</option>
                  {results?.categories?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
              <label>Job type
                <select name="job_type" defaultValue={jobType}>
                  <option value="">All types</option>
                  {results?.job_types?.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </label>
              <button className="primary" type="submit">Search jobs</button>
              {hasFilters && <Link className="jp-back-link" href="/jobs/#jobs">Clear filters</Link>}
            </Form>
          )}
          <div className="results-heading">
            <h2 id="jobs-title">{hasFilters ? "Search results" : showAll ? "All open roles" : "Latest jobs"}</h2>
            {results && <span>{results.count} {results.count === 1 ? "open role" : "open roles"}</span>}
          </div>
          {!results ? (
            <p className="empty">Job listings are temporarily unavailable. <Link href="/">Try again</Link>.</p>
          ) : results.jobs.length === 0 ? (
            <p className="empty">No jobs match your search. <Link href="/jobs/#jobs">Clear filters</Link>.</p>
          ) : (
            <>
              <ul className={directory ? "job-grid" : "job-grid homepage-job-grid"}>
                {visibleJobs?.map(job => <JobCard key={job.id} job={job} />)}
              </ul>
              {!showAll && results.count > 6 && (
                <div className="browse-more"><Link href="/jobs/">View all jobs <span aria-hidden="true">→</span></Link></div>
              )}
              {showAll && results.pages > 1 && (
                <nav className="pagination" aria-label="Job results pages">
                  {results.page > 1 && <Link href={pageLink(results.page - 1)}>Previous</Link>}
                  <span>Page {results.page} of {results.pages}</span>
                  {results.page < results.pages && <Link href={pageLink(results.page + 1)}>Next</Link>}
                </nav>
              )}
            </>
          )}
        </section>
        {!directory && <AboutSection />}
        {!directory && <ContactSection authenticated={viewer.authenticated} identity={viewer.contact} />}
        {!directory && <section id="faq" tabIndex={-1} className="jp-width homepage-section homepage-faq" aria-labelledby="faq-heading">
          <h2 id="faq-heading">Frequently asked questions</h2>
          {[
            ["How do I apply for a job?", "Create a candidate account and sign in, then open a job listing and choose Apply now. Review the requirements, complete your contact details, skills, education, and experience, and upload your résumé. After submitting, you can find the application in your candidate dashboard."],
            ["How can I track my application?", "Open your candidate dashboard to see your submitted applications and their current status, including Applied, Shortlisted, Interview Scheduled, Hired, or Rejected. Employers update these statuses as they review candidates, so hiring timelines depend on the company advertising the role."],
            ["Can I save a job to apply later?", "Select the bookmark icon on a job card to save the role to your account. You will need to sign in first, and your bookmark will remain saved when you return. Select it again to remove the job; bookmarking a role does not submit an application."],
            ["How can employers post jobs and review applicants?", "Create a recruiter account and choose Post a job to publish a vacancy with its requirements, salary, employment type, workplace, and experience level. Your recruiter dashboard lets you manage your listings, review received applications, and update candidate statuses throughout the hiring process."]
          ].map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
        </section>}
      </main>
      <PortalFooter viewer={viewer} />
    </>
  );
}
