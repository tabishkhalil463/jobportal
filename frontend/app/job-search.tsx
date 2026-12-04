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
      <Link className="skip-link" href="#main">Skip to content</Link>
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
        {!directory && <section className="jp-width homepage-section homepage-faq" aria-labelledby="faq-heading">
          <h2 id="faq-heading">Frequently asked questions</h2>
          {[
            ["How do I apply for a job?", "Create a candidate account and sign in, then open the role you are interested in and choose Apply now. Read the job description and requirements before completing the application form.", "Add your contact details, relevant skills, education, and experience, and upload your résumé. Once submitted, the application appears in your dashboard; you cannot apply to the same role twice."],
            ["How can I track my application?", "Sign in and open your candidate dashboard to see your submitted applications and their current status. Statuses can include Applied, Shortlisted, Interview Scheduled, Hired, or Rejected.", "Employers update these statuses as they review candidates. JobPortal does not set hiring timelines or make hiring decisions, so an application may stay at the same stage until the employer takes action."],
            ["Can I save jobs and return to them later?", "Use the bookmark icon on a job card to save a role to your account. If you are signed out, you will be asked to sign in before the job can be saved.", "Your saved state remains attached to your account when you return. Select the bookmark again to remove a role; saving a job does not submit an application or reserve the position."],
            ["How do employers publish and manage vacancies?", "Create a recruiter account, sign in, and choose Post a job. Provide an accurate title, company, location, employment type, workplace, experience level, salary details, description, and requirements.", "Your recruiter dashboard provides access to your listings and the applications received for them. You can edit your own jobs, review applicant details, and update application statuses as hiring progresses."],
            ["What do Remote, Hybrid, and On-site mean?", "Remote roles are intended to be performed away from a fixed office, Hybrid roles combine remote and in-person work, and On-site roles require attendance at the stated workplace.", "These labels describe the employer’s listing and do not guarantee a particular schedule or location policy. Check the full description and confirm the arrangements with the employer before accepting an offer."],
            ["Can I update my profile or withdraw an application?", "Open Profile after signing in to update your personal information, education, work experience, and password. Keeping these details current helps you prepare future applications.", "To withdraw a submitted application, open it from your candidate dashboard and use the withdrawal action. Profile changes should not be assumed to rewrite an application you have already submitted."],
            ["Is there a fee to browse or apply?", "The current version of JobPortal allows candidates to browse listings, create an account, save roles, and submit applications without a platform subscription.", "Some listings on this demonstration site are fictional and are identified in their descriptions. Read each listing carefully, and never share passwords or payment details in an application or contact message."],
            ["What should I do if I cannot sign in?", "Check that you are using the email address registered with your account. If you have forgotten your password, choose Forgot password on the sign-in page and request a reset link.", "When email delivery is available, the reset email provides a time-limited link. If the link expires, request a new one; if the issue continues, use the Contact Us form and describe the problem without including your password."]
          ].map(([question, ...answers]) => <details key={question}><summary>{question}</summary>{answers.map(answer => <p key={answer}>{answer}</p>)}</details>)}
        </section>}
        {!directory && <ContactSection />}
      </main>
      <PortalFooter viewer={viewer} />
    </>
  );
}
