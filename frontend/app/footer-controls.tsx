"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

export function FooterGroup({ title, children }: { title: string; children: ReactNode }) {
  const [mobile, setMobile] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 600px)");
    const update = () => setMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return <nav className="footer-group" aria-label={title}>
    <details open={!mobile || expanded}>
      <summary onClick={event => { event.preventDefault(); if (mobile) setExpanded(!expanded); }}><h2>{title}</h2><span aria-hidden="true">⌄</span></summary>
      <div className="footer-links">{children}</div>
    </details>
  </nav>;
}

export function BackToTop({ className = "footer-top" }: { className?: string } = {}) {
  return <button className={className} type="button" aria-label="Back to top" title="Back to top" onClick={() => {
    const target = document.querySelector<HTMLElement>(".jp-header .jp-brand");
    target?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 10 6-6 6 6M12 4v16"/></svg></button>;
}


export function FooterContactLink({ children, label }: { children: ReactNode; label?: string }) {
  return <HomeSectionLink id="contact-us" label={label} title="Contact us">{children}</HomeSectionLink>;
}

export function HomeSectionLink({ id, children, label, title, className }: {
  id: string; children: ReactNode; label?: string; title?: string; className?: string;
}) {
  const href = `/#${id}`;
  return <Link href={href} aria-label={label} title={title} className={className} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const section = document.getElementById(id);
    if (window.location.pathname !== "/" || !section) return;
    event.preventDefault();
    window.history.replaceState(window.history.state, "", href);
    section.focus({ preventScroll: true });
    section.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
  }}>{children}</Link>;
}

export function FooterYear({ initialYear }: { initialYear: number }) {
  const [year, setYear] = useState(initialYear);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      const now = new Date();
      setYear(now.getFullYear());
      const nextYear = new Date(now.getFullYear() + 1, 0, 1).getTime();
      timer = setTimeout(update, Math.min(nextYear - now.getTime(), 86400000));
    }
    update();
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return <span className="footer-year">{year}</span>;
}
