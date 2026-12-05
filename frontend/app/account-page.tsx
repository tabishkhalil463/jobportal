import Link from "next/link";
import AccountForm from "./account-form";
import { getPortalSession, getPortalViewer } from "./portal-api";
import { PortalFooter, PortalHeader } from "./portal-chrome";

export default async function AccountPage({ mode, destination }: { mode: "login" | "register"; destination?: string }) {
  const viewer = await getPortalViewer(await getPortalSession());
  const registering = mode === "register";
  const title = registering ? "Create an account" : "Sign in";
  return (
    <>
      <Link className="skip-link" href="#main">Skip to content</Link>
      <PortalHeader viewer={viewer} />
      <main id="main" tabIndex={-1}>
        {!registering && (
          <section className="jp-page-hero" aria-labelledby="account-title">
            <div className="jp-width"><h1 id="account-title">{title}</h1></div>
          </section>
        )}
        <div className="jp-width">
          <div className={registering ? "account-panel account-panel--register" : "account-panel"}>
            {registering && <div className="account-heading"><h1 id="account-title">{title}</h1></div>}
            <AccountForm mode={mode} destination={destination} />
            <p className="account-links">
              {registering ? "Already have an account? " : "New to JobPortal? "}
              <Link href={registering ? "/login/" : "/register/"}>{registering ? "Sign in" : "Create an account"}</Link>
            </p>
          </div>
        </div>
      </main>
      <PortalFooter viewer={viewer} />
    </>
  );
}
