import Link from "next/link";
import { PortalFooter, PortalHeader } from "./portal-chrome";

export default function NotFound() {
  return (
    <>
      <PortalHeader />
      <main className="jp-page-hero">
        <div className="jp-width">
          <h1>Page not found</h1>
          <p>This page may have moved or the listing may have closed.</p>
          <Link className="jp-back-link" href="/jobs/">Browse jobs →</Link>
        </div>
      </main>
      <PortalFooter />
    </>
  );
}
