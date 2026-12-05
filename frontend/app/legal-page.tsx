import Link from "next/link";
import { type LegalDocument, terms } from "./legal-documents";
import LegalRenewal from "./legal-renewal";
import LegalToc from "./legal-toc";
import { getPortalSession, getPortalViewer } from "./portal-api";
import { PortalFooter, PortalHeader } from "./portal-chrome";

const dateFormat = new Intl.DateTimeFormat("en", {
  month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
});

function LegalDate({ value }: { value: string }) {
  return <time dateTime={value}>{dateFormat.format(new Date(value))}</time>;
}

export default async function LegalPage({ document, related }: { document: LegalDocument; related: LegalDocument }) {
  const viewer = await getPortalViewer(await getPortalSession());
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <PortalHeader viewer={viewer} />
      <main id="main" tabIndex={-1}>
        <header className="jp-page-hero legal-hero" id="legal-top" tabIndex={-1}>
          <div className="jp-width">
            <h1>{document.title}</h1>
            <p>Effective <LegalDate value={document.effective} /> · Last updated <LegalDate value={document.updated} /></p>
          </div>
        </header>
        <div className="jp-width legal-layout">
          <LegalToc sections={document.sections.map(({ id, title }) => ({ id, title }))} />
          <article className="legal-article" aria-label={document.title}>
            {document.sections.map(({ id, title, paragraphs, contact }) => (
              <section key={id} id={id} tabIndex={-1} aria-labelledby={`legal-heading-${id}`}>
                <h2 id={`legal-heading-${id}`}>{title}</h2>
                {paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
                {contact && <p><Link href="/#contact-us">Contact JobPortal</Link></p>}
              </section>
            ))}
            {document.slug === terms.slug && viewer.legal_renewal_requested && <LegalRenewal />}
            <nav className="legal-actions" aria-label="More legal information">
              <Link href={`/${related.slug}/`}>{related.title}</Link>
              <a href="#legal-top">Back to top</a>
            </nav>
          </article>
        </div>
      </main>
      <PortalFooter viewer={viewer} />
    </>
  );
}
