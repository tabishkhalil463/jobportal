import { FooterGroup, BackToTop } from "./footer-controls";
import Link from "next/link";
export type PortalViewer = {
  authenticated: boolean;
  recruiter: boolean;
  csrfToken?: string;
};

export const anonymousViewer: PortalViewer = { authenticated: false, recruiter: false };

function Brand() {
  return <Link className="jp-brand" href="/"><img className="jp-brand-icon" src="/icon.svg" width="34" height="34" alt="" /><span className="jp-wordmark">JobPortal<span aria-hidden="true">.</span></span></Link>;
}

export function PortalHeader({ viewer = anonymousViewer, hero = false }: {
  viewer?: PortalViewer;
  hero?: boolean;
}) {
  return (
    <header className={hero ? "jp-header jp-header--hero" : "jp-header"}>
      <div className="jp-width jp-header-inner">
        <Brand />
        <nav className="jp-nav" aria-label="Main navigation">
          <Link href="/jobs/">Browse jobs</Link>
          {viewer.authenticated ? (
            <>
              <Link href="/dashboard/">Dashboard</Link>
              <Link href="/profile/">Profile</Link>
              {viewer.recruiter && <Link className="jp-nav-action" href="/post/">Post a job</Link>}
              {viewer.csrfToken && (
                <form action="/logout/" method="post">
                  <input type="hidden" name="csrfmiddlewaretoken" value={viewer.csrfToken} />
                  <button type="submit">Sign out</button>
                </form>
              )}
            </>
          ) : (
            <>
              <Link href="/login/">Sign in</Link>
              <Link className="jp-nav-action" href="/register/">Create an account</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export function PortalFooter({ viewer = anonymousViewer }: { viewer?: PortalViewer }) {
  const accountLink = (path: string) => viewer.authenticated ? path : `/login/?next=${encodeURIComponent(path)}`;
  const employerLink = (path: string) => viewer.authenticated ? path : "/register/";
  return (
    <footer className="jp-footer">
      <div className="jp-width footer-grid">
        <div className="footer-brand">
          <Brand />
          <p>Connecting talent with opportunity. Discover your next role or find the right people for your team.</p>
          <div className="footer-social"><a href="https://github.com/tabishkhalil463/jobportal" aria-label="JobPortal on GitHub" title="JobPortal on GitHub"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 19c-4 1-4-2-6-2m12 5v-4a3.5 3.5 0 0 0-1-3c3-.3 6-1.5 6-6a4.7 4.7 0 0 0-1.3-3.3A4.3 4.3 0 0 0 18.6 2S17.5 1.7 15 3a13 13 0 0 0-6 0C6.5 1.7 5.4 2 5.4 2a4.3 4.3 0 0 0-.1 3.7A4.7 4.7 0 0 0 4 9c0 4.5 3 5.7 6 6a3.5 3.5 0 0 0-1 3v4"/></svg></a></div>
        </div>
        <FooterGroup title="For candidates">
          <Link href="/jobs/">Browse jobs</Link>
          {!viewer.recruiter && <><Link href={accountLink("/dashboard/")}>My applications</Link><Link href={accountLink("/profile/")}>Manage profile</Link></>}
        </FooterGroup>
        <FooterGroup title="For employers">
          {(!viewer.authenticated || viewer.recruiter) ? <>
            <Link href={employerLink("/post/")}>Post a job</Link>
            {viewer.recruiter && <><Link href="/dashboard/#your-open-listings">Manage jobs</Link><Link href="/dashboard/#applications-received">Review applications</Link><Link href="/dashboard/">Employer dashboard</Link></>}
            {!viewer.authenticated && <Link href="/login/?next=%2Fdashboard%2F">Employer sign in</Link>}
          </> : <Link href="/jobs/">Explore opportunities</Link>}
        </FooterGroup>
        <FooterGroup title="Quick links">
          {!viewer.authenticated ? <><Link href="/login/">Sign in</Link><Link href="/register/">Create an account</Link></> : <Link href="/profile/">Your account</Link>}
          <Link href="/#faq-heading">Frequently asked questions</Link>
          <Link href="/password_reset/">Reset password</Link>
        </FooterGroup>
      </div>
      <div className="jp-width footer-bottom"><p>© {new Date().getFullYear()} JobPortal. All rights reserved.</p><BackToTop /></div>
    </footer>
  );
}
