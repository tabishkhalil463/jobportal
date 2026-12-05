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
      <span className="section-eyebrow">Get in touch</span>
      <h2 id="contact-heading">How can we help?</h2>
      <p>Have questions about JobPortal? Send us a message and tell us how we can help.</p>
      <div className="contact-notes">
        <div className="contact-note">
          <span className="contact-note-icon"><SectionIcon name="applications" /></span>
          <div>
            <h3>Application updates</h3>
            <p>View and track your submitted job applications from your dashboard.</p>
            <Link className="jp-back-link" href={authenticated ? "/dashboard/" : "/login/?next=%2Fdashboard%2F"}>
              View dashboard <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
        <div className="contact-note">
          <span className="contact-note-icon"><SectionIcon name="conversation" /></span>
          <div>
            <h3>Frequently asked questions</h3>
            <p>Find answers to common questions about JobPortal.</p>
            <HomeSectionLink id="faq" className="jp-back-link">Explore FAQs <span aria-hidden="true">→</span></HomeSectionLink>
          </div>
        </div>
      </div>
    </div>
    <ContactForm identity={identity} />
  </section>;
}

export function FaqSection() {
  return <section id="faq" tabIndex={-1} className="jp-width homepage-section homepage-faq" aria-labelledby="faq-heading">
    <div className="home-section-heading">
      <span className="section-eyebrow">Frequently asked questions</span>
      <h2 id="faq-heading">Everything you need to know.</h2>
      <p>Find answers to common questions about job searching, applications, account management and recruitment on JobPortal.</p>
    </div>
    <div className="faq-accordion">
      {[
        ["How do I apply for a job?", "Create a candidate account and sign in, then open a job listing and choose Apply now. Review the requirements, complete your contact details, skills, education, and experience, and upload your résumé. After submitting, you can find the application in your candidate dashboard."],
        ["How can I track my application?", "Open your candidate dashboard to see your submitted applications and their current status, including Applied, Shortlisted, Interview Scheduled, Hired, or Rejected. Employers update these statuses as they review candidates, so hiring timelines depend on the company advertising the role."],
        ["Can I save a job to apply later?", "Select the bookmark icon on a job card to save the role to your account. You will need to sign in first, and your bookmark will remain saved when you return. Select it again to remove the job; bookmarking a role does not submit an application."],
        ["How can employers post jobs and review applicants?", "Create a recruiter account and choose Post a job to publish a vacancy with its requirements, salary, employment type, workplace, and experience level. Your recruiter dashboard lets you manage your listings, review received applications, and update candidate statuses throughout the hiring process."],
        ["How can I reset my password?", "Select Forgot password? on the sign-in page and enter the email address for your account. If you receive a reset link, follow it to choose a new password."],
        ["How can I manage my profile?", "Sign in and open Profile to update your account details or change your password. Candidates can also manage their education and work experience there."],
      ].map(([question, answer], index) => (
        <details key={question} name="homepage-faq" open={index === 0}>
          <summary>{question}<span className="faq-toggle" aria-hidden="true" /></summary>
          <p>{answer}</p>
        </details>
      ))}
    </div>
  </section>;
}
