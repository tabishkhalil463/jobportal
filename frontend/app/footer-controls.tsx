"use client";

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

export function BackToTop() {
  return <button className="footer-top" type="button" aria-label="Back to top" title="Back to top" onClick={() => {
    const target = document.querySelector<HTMLElement>(".jp-header .jp-brand");
    target?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 10 6-6 6 6M12 4v16"/></svg></button>;
}
