import HeroVideo from "./hero-video";

type Job = {
  id: number;
  title: string;
  company: string;
  location: string;
  type: string;
  salary: string;
  summary: string;
  path: string;
};

type JobPage = { count: number; page: number; pages: number; jobs: Job[] };
type SearchParams = Record<string, string | string[] | undefined>;

const djangoUrl = process.env.DJANGO_BASE_URL ?? "http://127.0.0.1:8001";

function readParam(params: SearchParams, key: string, limit: number) {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, limit) ?? "";
}

async function getJobs(query: URLSearchParams): Promise<JobPage | null> {
  try {
    const url = new URL("/api/v1/jobs/", djangoUrl);
    url.search = query.toString();
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export default async function Home({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const keyword = readParam(params, "keyword", 120);
  const location = readParam(params, "location", 100);
  const query = new URLSearchParams();
  if (keyword) query.set("keyword", keyword);
  if (location) query.set("location", location);
  const page = readParam(params, "page", 12);
  const results = await getJobs(new URLSearchParams([...query, ["page", page]]));

  function pageLink(number: number) {
    return `/?${new URLSearchParams([...query, ["page", String(number)]])}#jobs`;
  }

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="container-shell header-inner">
          <a className="brand" href="/">JobPortal<span aria-hidden="true">.</span></a>
          <nav aria-label="Main navigation">
            <a href="#jobs">Find jobs</a>
            <a href={new URL("/login/", djangoUrl).href}>Sign in</a>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <section className="hero" aria-labelledby="hero-title">
          <HeroVideo />
          <div className="container-shell hero-content">
            <h1 id="hero-title">Find your next role.</h1>
            <p>Explore open roles by job title, company, or location.</p>
            <form className="search-form" action="/#jobs" method="get" role="search">
              <label>Role or keyword
                <input type="search" name="keyword" defaultValue={keyword}
                  maxLength={120} placeholder="e.g. Django developer" />
              </label>
              <label>Location
                <input type="search" name="location" defaultValue={location}
                  maxLength={100} placeholder="e.g. Lahore" />
              </label>
              <button className="primary" type="submit">Search jobs</button>
            </form>
          </div>
        </section>
        <section id="jobs" className="container-shell results" aria-labelledby="jobs-title">
          <div className="results-heading">
            <h2 id="jobs-title">Open roles</h2>
            {results && <span>{results.count} {results.count === 1 ? "job" : "jobs"}</span>}
          </div>
          {!results ? (
            <p className="empty">Job listings are temporarily unavailable. <a href="/">Try again</a>.</p>
          ) : results.jobs.length === 0 ? (
            <p className="empty">No jobs match your search. <a href="/#jobs">Clear filters</a>.</p>
          ) : (
            <>
              <ul className="job-grid">
                {results.jobs.map((job) => (
                  <li key={job.id} className="job-card">
                    <p className="company">{job.company}</p>
                    <h3><a href={new URL(job.path, djangoUrl).href}>{job.title}</a></h3>
                    <p className="job-meta">{job.location} · {job.type}</p>
                    {job.summary && <p className="summary">{job.summary}</p>}
                    <p className="salary">{job.salary}</p>
                  </li>
                ))}
              </ul>
              {results.pages > 1 && (
                <nav className="pagination" aria-label="Job results pages">
                  {results.page > 1 && <a href={pageLink(results.page - 1)}>Previous</a>}
                  <span>Page {results.page} of {results.pages}</span>
                  {results.page < results.pages && <a href={pageLink(results.page + 1)}>Next</a>}
                </nav>
              )}
            </>
          )}
        </section>
      </main>
      <footer className="site-footer">
        <div className="container-shell footer-inner">
          <div>
            <a className="brand" href="/">JobPortal<span aria-hidden="true">.</span></a>
            <p>Find opportunities by role, company, or location.</p>
          </div>
          <nav aria-label="Footer navigation">
            <a href="#jobs">Browse jobs</a>
            <a href={new URL("/login/", djangoUrl).href}>Sign in</a>
            <a href={new URL("/register/", djangoUrl).href}>Create an account</a>
          </nav>
        </div>
      </footer>
    </>
  );
}
