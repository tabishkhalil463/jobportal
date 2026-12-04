"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Job = { id: number; title: string; company: string; location: string; type: string; salary: string; summary: string; posted_on: string; path: string };
export type DirectoryResults = { count: number; page: number; pages: number; jobs: Job[]; categories: { id: number; name: string }[]; job_types: string[] };

export default function Directory({ results, query }: { results: DirectoryResults | null; query: string }) {
  const router = useRouter();
  const params = new URLSearchParams(query);
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const categories = params.getAll("category");
  const types = params.getAll("job_type");
  const active = categories.length + types.length + (params.get("days") ? 1 : 0);
  const list = params.get("display") === "list";
  function url(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      next.delete(key);
      if (value) next.set(key, value);
    }
    return `/jobs/?${next}`;
  }
  function move(changes: Record<string, string | null>) {
    setPending(true);
    router.push(url(changes), { scroll: false });
  }
  function filters() {
    return <>
      <div className="filter-heading"><h2>Filters {active > 0 && <span>({active})</span>}</h2><a href="/jobs/">Clear all</a></div>
      <input type="hidden" name="keyword" value={params.get("keyword") ?? ""} />
      <input type="hidden" name="location" value={params.get("location") ?? ""} />
      <input type="hidden" name="sort" value={params.get("sort") ?? "newest"} />
      <input type="hidden" name="display" value={list ? "list" : "grid"} />
      <details open><summary>Job category</summary><div className="filter-options">
        {results?.categories.map(category => <label key={category.id}><input type="checkbox" name="category" value={category.id} defaultChecked={categories.includes(String(category.id))} />{category.name}</label>)}
      </div></details>
      <details open><summary>Employment type</summary><div className="filter-options">
        {results?.job_types.map(type => <label key={type}><input type="checkbox" name="job_type" value={type} defaultChecked={types.includes(type)} />{type}</label>)}
      </div></details>
      <details open><summary>Date posted</summary><label className="filter-date">Posted within<select name="days" defaultValue={params.get("days") ?? ""}>
        <option value="">Any time</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option>
      </select></label></details>
      <button type="submit" className="primary">Apply filters</button>
    </>;
  }
  const chips = [...params.entries()].filter(([key, value]) => value && ["keyword","location","category","job_type","days"].includes(key));
  return <>
    <section className="jp-page-hero directory-header"><div className="jp-width">
      <h1>Browse jobs</h1><p className="job-detail-location">Find open roles by keyword, location, category, or job type.</p>
      <form className="directory-search" action="/jobs/" role="search">
        <label><span className="search-field-icon search-field-icon--keyword" aria-hidden="true" /><span>Role or keyword</span><input type="search" name="keyword" defaultValue={params.get("keyword") ?? ""} maxLength={120} placeholder="Job title or company" /></label>
        <label><span className="search-field-icon search-field-icon--location" aria-hidden="true" /><span>Location</span><input type="search" name="location" defaultValue={params.get("location") ?? ""} maxLength={100} placeholder="City or region" /></label>
        {[...params.entries()].filter(([key])=>!["keyword","location","page"].includes(key)).map(([key,value],i)=><input key={i} type="hidden" name={key} value={value}/>)}
        <button className="primary">Search jobs</button>
      </form>
    </div></section>
    <div className="jp-width directory-layout">
      <aside className="directory-sidebar" aria-label="Job filters"><form action="/jobs/">{filters()}</form></aside>
      <div className="directory-results" aria-busy={pending}>
        <button className="workflow-secondary mobile-filters" type="button" onClick={()=>dialog.current?.showModal()}>Filters {active > 0 && `(${active})`}</button>
        <dialog ref={dialog} className="filter-dialog"><div className="filter-dialog-top"><strong>Filter jobs</strong><button type="button" onClick={()=>dialog.current?.close()} aria-label="Close filters">Close</button></div><form action="/jobs/">{filters()}</form></dialog>
        <div className="directory-toolbar">
          <div><h2>{chips.length ? "Search results" : "All open roles"}</h2>{results && <p>{results.count} matching {results.count === 1 ? "job" : "jobs"}</p>}</div>
          <div className="directory-view-controls"><label>Sort by<select value={params.get("sort") === "oldest" ? "oldest" : "newest"} onChange={event=>move({sort:event.target.value,page:null})}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label>
            <div className="view-switch" aria-label="Results layout"><button type="button" aria-pressed={!list} onClick={()=>move({display:"grid"})}>Grid</button><button type="button" aria-pressed={list} onClick={()=>move({display:"list"})}>List</button></div>
          </div>
        </div>
        {chips.length > 0 && <div className="filter-chips" aria-label="Applied filters">{chips.map(([key,value],index)=>{
          const label = key === "category" ? results?.categories.find(c=>String(c.id)===value)?.name ?? value : key === "days" ? `Last ${value} days` : value;
          const next = new URLSearchParams(params); next.delete(key,value); next.delete("page");
          return <a key={index} href={`/jobs/?${next}`} aria-label={`Remove ${label} filter`}>{label}<span aria-hidden="true">×</span></a>;
        })}<a href="/jobs/">Clear all</a></div>}
        {!results ? <div className="empty" role="alert">Jobs couldn’t be loaded. <a href={`/jobs/?${params}`}>Retry</a></div> : !results.count ? <div className="empty"><h3>No matching jobs</h3><p>Try another keyword or broaden your filters.</p><a href="/jobs/">Browse all jobs</a></div> : <>
          <ul className={`job-grid directory-job-grid ${list ? "directory-list" : ""}`}>
            {results.jobs.map(job=><li className="job-card" key={job.id}><a className="job-card-link" href={job.path}>
              <div className="directory-company"><span className="company-avatar" aria-hidden="true">{job.company.slice(0,2).toUpperCase()}</span><span className="company">{job.company}</span></div>
              <h3>{job.title}</h3><p className="job-meta">⌖ {job.location}</p><span className="job-type">{job.type}</span>
              <p className="summary">{job.summary}</p><strong className="salary">{job.salary}</strong>
              <div className="job-card-bottom"><time dateTime={job.posted_on}>{new Intl.DateTimeFormat("en-PK",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(job.posted_on))}</time><span className="job-card-action">View role →</span></div>
            </a></li>)}
          </ul>
          <div className="directory-pagination"><p>Showing {(results.page-1)*12+1}–{Math.min(results.page*12,results.count)} of {results.count} jobs</p><nav aria-label="Job results pages">
            {results.page>1 ? <a href={url({page:String(results.page-1)})}>Previous</a> : <span aria-disabled="true">Previous</span>}
            {Array.from({length:results.pages},(_,i)=>i+1).filter(n=>n===1||n===results.pages||Math.abs(n-results.page)<=1).map((n,i,all)=><span key={n}>{i>0&&n-all[i-1]>1&&<span className="page-gap">…</span>}<a href={url({page:String(n)})} aria-current={n===results.page?"page":undefined}>{n}</a></span>)}
            {results.page<results.pages ? <a href={url({page:String(results.page+1)})}>Next</a> : <span aria-disabled="true">Next</span>}
          </nav></div>
        </>}
      </div>
    </div>
  </>;
}
