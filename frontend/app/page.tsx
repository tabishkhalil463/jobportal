import JobSearch, { type SearchParams } from "./job-search";

export default function Home({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <JobSearch searchParams={searchParams} />;
}
