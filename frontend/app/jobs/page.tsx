import type { Metadata } from "next";
import JobSearch, { type SearchParams } from "../job-search";

export const metadata: Metadata = { title: "Browse jobs | JobPortal" };

export default function JobsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <JobSearch searchParams={searchParams} directory />;
}
