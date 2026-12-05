"use client";
import Form from "next/form";
import Link from "next/link";


import { useState, useTransition, type MouseEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import JobSkeletons from "./job-skeletons";
import JobCard from "../job-card";
import ControlIcon from "./control-icon";
import { TimedNotice } from "../timed-feedback";
import PageNavigation from "../page-navigation";

type Job = { id: string; title: string; company: string; location: string; type: string; workplace?: string; experience_level?: string; salary: string; summary: string; posted_on: string; path: string };
export type DirectoryResults = { count: number; page: number; pages: number; page_size: number; jobs: Job[]; categories: { id: string; name: string }[]; job_types: string[]; workplaces: {value:string;label:string}[]; experience_levels: {value:string;label:string}[]; currencies: string[] };

function SalaryRange({ minimum, maximum }: { minimum: string; maximum: string }) {
  const [low, setLow] = useState(minimum);
  const [high, setHigh] = useState(maximum);
  const ceiling = Math.max(1000000, Number(low) || 0, Number(high) || 0);
  return <>
    <div className="salary-sliders">
      <label>Minimum salary<input type="range" min="0" max={ceiling} step="1000" value={Number(low)||0} onChange={event=>setLow(event.target.value)} /></label>
      <label>Maximum salary<input type="range" min="0" max={ceiling} step="1000" value={high===""?ceiling:Number(high)} onChange={event=>setHigh(event.target.value)} /></label>
    </div>
    <div className="salary-filter">
      <label>Min<input type="number" name="salary_min" min="0" step="0.01" max="999999999999.99" placeholder="No minimum" value={low} onChange={event=>setLow(event.target.value)} /></label>
      <label>Max<input type="number" name="salary_max" min={low||"0"} step="0.01" max="999999999999.99" placeholder="No maximum" value={high} onChange={event=>setHigh(event.target.value)} /></label>
    </div>
  </>;
}

export default function Directory({ results, query }: { results: DirectoryResults | null; query: string }) {
  const router = useRouter();
  const params = new URLSearchParams(query);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const categories = params.getAll("category");
  const types = params.getAll("job_type");
  const active = categories.length + types.length + params.getAll("workplace").length + params.getAll("experience_level").length + ["days","salary_min","salary_max"].filter(key=>params.get(key)).length;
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
    startTransition(() => router.push(url(changes), { scroll: false }));
  }
  function navigate(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[href]");
    if (!link || link.origin !== window.location.origin || link.pathname !== "/jobs/") return;
    event.preventDefault();
    startTransition(() => router.push(link.pathname + link.search, { scroll: false }));
  }
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value, key) => { if (typeof value === "string" && value) query.append(key, value); });
    startTransition(() => router.push(`/jobs/?${query}`, { scroll: false }));
  }
  function filters() {
    return <>
      <div className="filter-heading"><h2>Filters {active > 0 && <span>({active})</span>}</h2><Link href="/jobs/">Clear all</Link></div>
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
      {[
        {name:"workplace",title:"Workplace",options:results?.workplaces},
        {name:"experience_level",title:"Experience level",options:results?.experience_levels},
      ].map(group=><details open key={group.name}><summary>{group.title}</summary><div className="filter-options">{group.options?.map(option=><label key={option.value}><input type="checkbox" name={group.name} value={option.value} defaultChecked={params.getAll(group.name).includes(option.value)}/>{option.label}</label>)}</div></details>)}
      <details open><summary>Date posted</summary><div className="filter-options">
        {[["","Any time"],["1","Last 24 hours"],["7","Last 7 days"],["30","Last 30 days"]].map(([value,label])=><label key={value}><input type="radio" name="days" value={value} defaultChecked={(params.get("days")??"")===value}/>{label}</label>)}
      </div></details>
      <details open><summary>Salary range</summary>
        <label className="filter-date">Currency<select name="currency" defaultValue={params.get("currency")??"PKR"}>{results?.currencies?.map(currency=><option key={currency}>{currency}</option>)}</select></label>
        <SalaryRange minimum={params.get("salary_min")??""} maximum={params.get("salary_max")??""} />
        <small>Only listings with a specified numeric salary in this currency.</small>
      </details>
      <button type="submit" className="primary">Apply filters</button>
    </>;
  }
  const chips = [...params.entries()].filter(([key, value]) => value && ["keyword","location","category","job_type","days","workplace","experience_level","salary_min","salary_max"].includes(key));
  return <div onClickCapture={navigate}>
    <section className="jp-page-hero directory-header"><div className="jp-width">
      <PageNavigation current="Browse jobs" />
      <h1>Browse jobs</h1><p className="job-detail-location">Find open roles by keyword, location, category, or job type.</p>
      <Form className="search-form browse-search" action="/jobs/" role="search" onSubmit={submitSearch}>
        <label className="search-field"><span className="search-field-icon search-field-icon--keyword" aria-hidden="true" /><span>Role or keyword</span><input type="search" name="keyword" defaultValue={params.get("keyword") ?? ""} maxLength={120} placeholder="Job title or company" /></label>
        <label className="search-field"><span className="search-field-icon search-field-icon--location" aria-hidden="true" /><span>Location</span><input type="search" name="location" defaultValue={params.get("location") ?? ""} maxLength={100} placeholder="City or region" /></label>
        {[...params.entries()].filter(([key])=>!["keyword","location","page"].includes(key)).map(([key,value],i)=><input key={i} type="hidden" name={key} value={value}/>)}
        <button className="primary">Search jobs</button>
      </Form>
    </div></section>
    <div className="jp-width directory-layout">
      <aside id="job-filters" className={filtersOpen ? "directory-sidebar filters-open" : "directory-sidebar"} aria-label="Job filters"><Form action="/jobs/" onSubmit={submitSearch}>{filters()}</Form></aside>
      <div className="directory-results" aria-busy={pending}>
        <button className="workflow-secondary mobile-filters" type="button" aria-expanded={filtersOpen} aria-controls="job-filters" onClick={()=>setFiltersOpen(!filtersOpen)}>{filtersOpen ? "Hide filters" : "Filters"} {active > 0 && `(${active})`}</button>
        <div className="directory-toolbar">
          <div><h2>{chips.length ? "Search results" : "All open roles"}</h2>{results && <p>{results.count} matching {results.count === 1 ? "job" : "jobs"}</p>}</div>
          <div className="directory-view-controls"><label className="sort-control"><span><ControlIcon name="sort" /> Sort by</span><select aria-label="Sort by" value={params.get("sort") === "oldest" ? "oldest" : "newest"} onChange={event=>move({sort:event.target.value,page:null})}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label>
            <div className="view-switch" aria-label="Results layout"><button type="button" aria-pressed={!list} aria-label="Grid view" title="Grid view" onClick={()=>move({display:"grid"})}><ControlIcon name="grid" /></button><button type="button" aria-pressed={list} aria-label="List view" title="List view" onClick={()=>move({display:"list"})}><ControlIcon name="list" /></button></div>
          </div>
        </div>
        {chips.length > 0 && <div className="filter-chips" aria-label="Applied filters">{chips.map(([key,value],index)=>{
          const label = key === "category" ? results?.categories.find(c=>String(c.id)===value)?.name ?? value : key === "days" ? `Last ${value} days` : value;
          const next = new URLSearchParams(params); next.delete(key,value); next.delete("page");
          return <Link key={index} href={`/jobs/?${next}`} aria-label={`Remove ${label} filter`}>{label}<span aria-hidden="true">×</span></Link>;
        })}<Link href="/jobs/">Clear all</Link></div>}
        {!results ? <div className="empty"><TimedNotice>Jobs couldn’t be loaded.</TimedNotice>{" "}<Link href={`/jobs/?${params}`}>Retry</Link></div> : !results.count ? <div className="empty"><h3>No matching jobs</h3><p>Try another keyword or broaden your filters.</p><Link href="/jobs/">Browse all jobs</Link></div> : <>
          {pending ? <JobSkeletons list={list} /> : <ul className={`job-grid directory-job-grid ${list ? "directory-list" : ""}`}>
            {results.jobs.map(job => <JobCard key={job.id} job={job} />)}
          </ul>}
          <div className="directory-pagination"><p>Showing {(results.page-1)*results.page_size+1}–{Math.min(results.page*results.page_size,results.count)} of {results.count} jobs</p><nav aria-label="Job results pages">
            {results.page>1 ? <Link href={url({page:String(results.page-1)})}>Previous</Link> : <span aria-disabled="true">Previous</span>}
            {Array.from({length:results.pages},(_,i)=>i+1).filter(n=>n===1||n===results.pages||Math.abs(n-results.page)<=1).map((n,i,all)=><span key={n}>{i>0&&n-all[i-1]>1&&<span className="page-gap">…</span>}<Link href={url({page:String(n)})} aria-current={n===results.page?"page":undefined}>{n}</Link></span>)}
            {results.page<results.pages ? <Link href={url({page:String(results.page+1)})}>Next</Link> : <span aria-disabled="true">Next</span>}
          </nav></div>
        </>}
      </div>
    </div>
  </div>;
}
