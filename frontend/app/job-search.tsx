import SectionIcon from "./section-icon";
import AnimatedCount from "./animated-count";
import HeroVideo from "./hero-video";
import { fetchPortalApi, getPortalSession, getPortalViewer } from "./portal-api";
import { PortalFooter, PortalHeader } from "./portal-chrome";

type Job = {
  id: number;
  title: string;
  company: string;
  location: string;
  type: string;
  salary: string;
  summary: string;
  posted_on?: string;
  path: string;
};

type JobPage = { count: number; page: number; pages: number; jobs: Job[]; categories?: { id: number; name: string; job_count: number }[]; statistics?: { jobs: number; companies: number; candidates: number; categories: number }; job_types?: string[] };
export type SearchParams = Record<string, string | string[] | undefined>;

const postedDate = new Intl.DateTimeFormat("en-PK", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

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
  const category = readParam(params, "category", 19);
  const jobType = readParam(params, "job_type", 20);
  const query = new URLSearchParams();
  if (keyword) query.set("keyword", keyword);
  if (location) query.set("location", location);
  if (category) query.set("category", category);
  if (jobType) query.set("job_type", jobType);
  const page = readParam(params, "page", 12);
  const [results, viewer] = await Promise.all([
    getJobs(new URLSearchParams([...query, ["page", page]])),
    getPortalViewer(await getPortalSession()),
  ]);
  const hasFilters = Boolean(keyword || location || category || jobType);
  const showAll = directory || hasFilters || Boolean(page) || params.view === "all";
  const visibleJobs = showAll ? results?.jobs : results?.jobs.slice(0, 6);

  function pageLink(number: number) {
    return `/jobs/?${new URLSearchParams([...query, ["page", String(number)]])}#jobs`;
  }

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <PortalHeader viewer={viewer} hero={!directory} />
      <main id="main" tabIndex={-1}>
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
            <form className="search-form" action="/jobs/#jobs" method="get" role="search">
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
            </form>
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
            <div className="results-heading"><h2 id="categories-heading">Explore jobs by category</h2><a className="jp-back-link" href="/jobs/">Browse all jobs</a></div>
            <p className="section-intro">Find opportunities in your field of expertise.</p>
            <div className="category-grid">{results?.categories?.map(category => <a key={category.id} href={`/jobs/?category=${category.id}#jobs`}><span className="category-icon"><SectionIcon name={category.name} /></span><strong>{category.name}</strong><span className="category-count">{category.job_count} {category.job_count === 1 ? "job" : "jobs"}</span></a>)}</div>
          </section>
        </>}
        <section id="jobs"  className="container-shell results" aria-labelledby="jobs-title">
          {directory && (
            <form className="directory-filters" action="/jobs/#jobs" method="get" role="search">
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
              {hasFilters && <a className="jp-back-link" href="/jobs/#jobs">Clear filters</a>}
            </form>
          )}
          <div className="results-heading">
            <h2 id="jobs-title">{hasFilters ? "Search results" : showAll ? "All open roles" : "Latest jobs"}</h2>
            {results && <span>{results.count} {results.count === 1 ? "open role" : "open roles"}</span>}
          </div>
          {!results ? (
            <p className="empty">Job listings are temporarily unavailable. <a href="/">Try again</a>.</p>
          ) : results.jobs.length === 0 ? (
            <p className="empty">No jobs match your search. <a href="/jobs/#jobs">Clear filters</a>.</p>
          ) : (
            <>
              <ul className={directory ? "job-grid" : "job-grid homepage-job-grid"}>
                {visibleJobs?.map((job) => (
                  <li key={job.id} className="job-card">
                    <a className="job-card-link" href={job.path} aria-labelledby={`job-title-${job.id}`}>
                      <div className="job-card-top">
                        <p className="company">{job.company}</p>
                        <span className="job-type">{job.type}</span>
                      </div>
                      <h3 id={`job-title-${job.id}`}>{job.title}</h3>
                      <div className="job-meta">
                        <span>{job.location}</span>
                        {job.posted_on && <time dateTime={job.posted_on}>{postedDate.format(new Date(job.posted_on))}</time>}
                      </div>
                      {job.summary && <p className="summary">{job.summary}</p>}
                      <div className="job-card-bottom">
                        <span className="salary">{job.salary}</span>
                        <span className="job-card-action" aria-hidden="true">View role <span>→</span></span>
                      </div>
                    </a>
                  </li>
                ))}
              </ul>
              {!showAll && results.count > 6 && (
                <div className="browse-more"><a href="/jobs/">View all jobs <span aria-hidden="true">→</span></a></div>
              )}
              {showAll && results.pages > 1 && (
                <nav className="pagination" aria-label="Job results pages">
                  {results.page > 1 && <a href={pageLink(results.page - 1)}>Previous</a>}
                  <span>Page {results.page} of {results.pages}</span>
                  {results.page < results.pages && <a href={pageLink(results.page + 1)}>Next</a>}
                </nav>
              )}
            </>
          )}
        </section>
        {!directory && <section className="jp-width homepage-section homepage-faq" aria-labelledby="faq-heading">
          <h2 id="faq-heading">Frequently asked questions</h2>
          {[
            ["How do I apply?", "Create a candidate account, open a listing, and choose Apply now. Complete your details and upload your résumé."],
            ["Can I track my applications?", "Your dashboard shows your applications and their current status."],
            ["How do employers post jobs?", "Create a recruiter account, sign in, and choose Post a job."],
            ["Can I update my profile?", "Open Profile to update your contact information, education, work experience, and password."],
            ["Is JobPortal free to use?", "Candidates can browse and apply for jobs without a subscription."],
            ["How do I reset my password?", "Choose Forgot password on the sign-in page and enter your account email."]
          ].map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
        </section>}
      </main>
      <PortalFooter viewer={viewer} />
    </>
  );
}
