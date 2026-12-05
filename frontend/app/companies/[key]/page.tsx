import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { fetchPortalApi, getPortalSession, getPortalViewer } from "../../portal-api";
import { PortalHeader, PortalFooter } from "../../portal-chrome";
import PageNavigation from "../../page-navigation";

async function companyData(key: string) {
  if (!/^(?:[a-z0-9_-]+--)?[0-9a-f-]{36}$/.test(key)) notFound();
  const response = await fetchPortalApi(`/api/v1/companies/${key}/`);
  if (!response.ok) notFound();
  return response.json() as Promise<{ id: string; name: string; path: string; jobs: {id:string; title:string; path:string; location:string}[] }>;
}

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }) {
  const company = await companyData((await params).key);
  return { title: `${company.name} jobs | JobPortal`, alternates: { canonical: company.path } };
}

export default async function CompanyPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const [company, viewer] = await Promise.all([companyData(key), getPortalViewer(await getPortalSession())]);
  if (`/companies/${key}/` !== company.path) permanentRedirect(company.path);
  return <><PortalHeader viewer={viewer}/><main id="main" tabIndex={-1}>
    <section className="jp-page-hero"><div className="jp-width"><PageNavigation current={company.name} parent={{ label: "Browse jobs", href: "/jobs/" }} /><h1>{company.name}</h1><p>Explore current opportunities.</p></div></section>
    <section className="jp-width results"><h2>Open roles</h2><ul className="job-grid">{company.jobs.map(job => <li className="job-card" key={job.id}><Link className="job-card-link" href={job.path}><h3>{job.title}</h3><p>{job.location}</p></Link></li>)}</ul>{!company.jobs.length && <p>No open roles currently.</p>}</section>
  </main><PortalFooter viewer={viewer}/></>;
}
