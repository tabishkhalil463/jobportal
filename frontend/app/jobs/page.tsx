import type { Metadata } from "next";
import type { SearchParams } from "../job-search";
import { fetchPortalApi, getPortalSession, getPortalViewer } from "../portal-api";
import { PortalHeader, PortalFooter } from "../portal-chrome";
import Directory, { type DirectoryResults } from "./directory";

export const metadata: Metadata = { title: "Browse jobs | JobPortal" };

export default async function JobsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ["keyword","location","category","job_type","days","sort","display","page"]) {
    const values = params[key];
    for (const value of Array.isArray(values) ? values : values ? [values] : []) query.append(key,value);
  }
  const viewer = await getPortalViewer(await getPortalSession());
  let results: DirectoryResults | null = null;
  try {
    const response = await fetchPortalApi(`/api/v1/jobs/?${query}`);
    if (response.ok) results = await response.json();
  } catch {}
  return <><a className="skip-link" href="#main">Skip to content</a><PortalHeader viewer={viewer}/><main id="main" tabIndex={-1}><Directory key={query.toString()} results={results} query={query.toString()}/></main><PortalFooter viewer={viewer}/></>;
}
