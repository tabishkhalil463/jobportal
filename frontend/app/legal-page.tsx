import Link from "next/link";
import { type LegalDocument, privacy, terms } from "./legal-documents";
import LegalRenewal from "./legal-renewal";
import LegalToc from "./legal-toc";
import { getPortalSession, getPortalViewer } from "./portal-api";
import { PortalFooter, PortalHeader } from "./portal-chrome";
import PageNavigation from "./page-navigation";

const dateFormat = new Intl.DateTimeFormat("en", {
  month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
});

function LegalDate({ value }: { value: string }) {
  return <time dateTime={value}>{dateFormat.format(new Date(value))}</time>;
}

export default async function LegalPage({ document }: { document: LegalDocument }) {
  const viewer = await getPortalViewer(await getPortalSession());
  const related = document.slug === terms.slug ? privacy : terms;
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <PortalHeader viewer={viewer} />
      <main id="main" tabIndex={-1}>
        <header className="jp-page-hero legal-hero">
          <div className="jp-width">
            <PageNavigation current={document.title} />
            <h1>{document.title}</h1>
            <ul className="legal-meta" aria-label="Document details">
              <li>Effective <LegalDate value={document.effective} /></li>
              <li>Last updated <LegalDate value={document.updated} /></li>
              <li>Version {document.version}</li>
            </ul>
            <nav className="legal-related" aria-label="Related legal document">
              <Link href={`/${related.slug}/`}>{related.title}</Link>
            </nav>
          </div>
        </header>
        <div className="jp-width legal-layout">
          <LegalToc sections={document.sections.map(({ id, title }) => ({ id, title }))} />
          <article className="legal-article" aria-label={document.title}>
            {document.sections.map(({ id, title, paragraphs }, index) => (
              <section key={id} id={id} tabIndex={-1} aria-labelledby={`legal-heading-${id}`}>
                <h2 id={`legal-heading-${id}`}>{index + 1}. {title}</h2>
                {paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
              </section>
            ))}
            {document.slug === terms.slug && viewer.legal_renewal_requested && <LegalRenewal />}
          </article>
        </div>
      </main>
      <PortalFooter viewer={viewer} />
    </>
  );
}
