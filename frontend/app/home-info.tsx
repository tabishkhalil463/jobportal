import Link from "next/link";
import ContactForm from "./contact-form";
import SectionIcon from "./section-icon";
import { HomeSectionLink } from "./footer-controls";
import type { ContactIdentity } from "./portal-api";

export function AboutSection() {
  return <section id="about-us" className="jp-width homepage-section home-about" aria-labelledby="about-heading">
    <div className="home-section-heading"><span className="section-eyebrow">About JobPortal</span><h2 id="about-heading">A clearer path to your next opportunity.</h2><p>JobPortal brings job discovery, applications, and hiring into one place, helping candidates explore roles and employers manage their recruitment.</p><Link className="primary" href="/jobs/">Explore opportunities <span aria-hidden="true">→</span></Link></div>
    <div className="about-features">
      <article>
        <span className="about-feature-icon"><SectionIcon name="jobs" /></span>
        <div>
          <h3>Find a role that fits</h3>
          <p>Filter by role, location, category, employment type, workplace, and experience. Review listings before applying.</p>
        </div>
      </article>
      <article>
        <span className="about-feature-icon"><SectionIcon name="applications" /></span>
        <div>
          <h3>Keep your progress together</h3>
          <p>Save jobs, manage your profile, and track applications from your candidate dashboard.</p>
        </div>
      </article>
      <article>
        <span className="about-feature-icon"><SectionIcon name="companies" /></span>
        <div>
          <h3>Make hiring easier to manage</h3>
          <p>Publish vacancies, review applications, and update hiring statuses from your recruiter dashboard.</p>
        </div>
      </article>
    </div>
  </section>;
}

export function ContactSection({ authenticated, identity }: { authenticated: boolean; identity?: ContactIdentity }) {
  return <section id="contact-us" tabIndex={-1} className="jp-width homepage-section home-contact" aria-labelledby="contact-heading">
    <div className="home-section-heading">
      <span className="section-eyebrow">Contact us</span>
      <h2 id="contact-heading">How can we help?</h2>
      <p>Have a question about your account, a job listing, or using JobPortal? Send a message with the details so we can understand your request.</p>
      <div className="contact-notes">
        <div className="contact-note">
          <span className="contact-note-icon"><SectionIcon name="applications" /></span>
          <div>
            <h3>Looking for an application update?</h3>
            <p>Check your dashboard for the current status. Employers handle hiring decisions and interviews.</p>
            <Link className="jp-back-link" href={authenticated ? "/dashboard/" : "/login/?next=%2Fdashboard%2F"}>
              View your dashboard <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
        <div className="contact-note">
          <span className="contact-note-icon"><SectionIcon name="help" /></span>
          <div>
            <h3>Frequently asked questions</h3>
            <p>Find quick answers to common questions.</p>
            <HomeSectionLink id="faq" className="jp-back-link">Explore FAQs <span aria-hidden="true">→</span></HomeSectionLink>
          </div>
        </div>
      </div>
    </div>
    <ContactForm identity={identity} />
  </section>;
}
