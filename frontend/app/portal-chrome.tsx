export type PortalViewer = {
  authenticated: boolean;
  recruiter: boolean;
  csrfToken?: string;
};

export const anonymousViewer: PortalViewer = { authenticated: false, recruiter: false };

function Brand() {
  return <a className="jp-brand" href="/">JobPortal<span aria-hidden="true">.</span></a>;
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
          <a href="/jobs/">Browse jobs</a>
          {viewer.authenticated ? (
            <>
              <a href="/dashboard/">Dashboard</a>
              <a href="/profile/">Profile</a>
              {viewer.recruiter && <a className="jp-nav-action" href="/post/">Post a job</a>}
              {viewer.csrfToken && (
                <form action="/logout/" method="post">
                  <input type="hidden" name="csrfmiddlewaretoken" value={viewer.csrfToken} />
                  <button type="submit">Sign out</button>
                </form>
              )}
            </>
          ) : (
            <>
              <a href="/login/">Sign in</a>
              <a className="jp-nav-action" href="/register/">Create an account</a>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export function PortalFooter({ viewer = anonymousViewer }: { viewer?: PortalViewer }) {
  return (
    <footer className="jp-footer">
      <div className="jp-width jp-footer-inner">
        <div>
          <Brand />
          <p>Find opportunities by role, company, or location.</p>
        </div>
        <nav className="jp-nav" aria-label="Footer navigation">
          <a href="/jobs/">Browse jobs</a>
          {viewer.authenticated ? (
            <>
              <a href="/dashboard/">Dashboard</a>
              <a href="/profile/">Profile</a>
            </>
          ) : (
            <>
              <a href="/login/">Sign in</a>
              <a href="/register/">Create an account</a>
            </>
          )}
        </nav>
      </div>
    </footer>
  );
}
