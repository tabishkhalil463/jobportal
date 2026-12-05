import { FooterGroup, BackToTop, FooterContactLink, FooterYear } from "./footer-controls";
import Link from "next/link";
import { privacy, terms } from "./legal-documents";
export type PortalViewer = {
  authenticated: boolean;
  recruiter: boolean;
  legal_renewal_requested?: boolean;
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
      {viewer.legal_renewal_requested && (
        <div className="legal-notice">
          <div className="jp-width"><Link href={`/${terms.slug}/#review`}>Review and accept the updated Terms &amp; Conditions</Link></div>
        </div>
      )}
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
          <div className="footer-social">
            <a href="https://www.linkedin.com/in/tabishkhalil463/" target="_blank" rel="noopener noreferrer" aria-label="Tabish Khalil on LinkedIn (opens in a new tab)" title="LinkedIn (opens in a new tab)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 10v7M7 7h.01M11 17v-7m0 3a3 3 0 0 1 6 0v4"/></svg></a>
            <FooterContactLink label="Email us through the contact form"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg></FooterContactLink>
          </div>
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
          <Link href="/#about-us">About</Link>
          {!viewer.authenticated ? <><Link href="/login/">Sign in</Link><Link href="/register/">Create an account</Link></> : <Link href="/profile/">Your account</Link>}
          <FooterContactLink>Contact us</FooterContactLink>
          <Link href="/password_reset/">Reset password</Link>
        </FooterGroup>
      </div>
      <div className="jp-width footer-bottom">
        <p>© <FooterYear initialYear={new Date().getFullYear()} /> JobPortal. All rights reserved.</p>
        <div className="footer-bottom-actions">
          <nav aria-label="Legal">
            <Link href={`/${privacy.slug}/`}>{privacy.title}</Link>
            <Link href={`/${terms.slug}/`}>{terms.title}</Link>
          </nav>
          <BackToTop />
        </div>
      </div>
    </footer>
  );
}
