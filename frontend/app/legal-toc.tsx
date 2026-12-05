"use client";

import { useEffect, useRef, useState } from "react";
import { BackToTop } from "./footer-controls";

export default function LegalToc({ sections }: { sections: { id: string; title: string }[] }) {
  const [active, setActive] = useState(sections[0]?.id);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const toc = useRef<HTMLElement>(null);

  useEffect(() => {
    const targets = sections.map(({ id }) => document.getElementById(id)).reverse();
    const main = toc.current?.closest("main");
    const navbar = main?.previousElementSibling;
    let offset = 0;
    const track = () => {
      const section = targets.find(target => target && target.getBoundingClientRect().top <= offset + 1);
      setActive(section?.id ?? sections[0]?.id);
      setShowBackToTop(window.scrollY > 320);
    };
    const measure = () => {
      if (navbar instanceof HTMLElement) {
        main?.style.setProperty("--legal-navbar-height", `${navbar.offsetHeight}px`);
      }
      offset = targets[0] ? parseFloat(getComputedStyle(targets[0]).scrollMarginTop) : 0;
      track();
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (navbar) observer.observe(navbar);
    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", track);
      window.removeEventListener("resize", measure);
    };
  }, [sections]);

  const list = (mobile = false) => (
    <ol>{sections.map(({ id, title }, index) => (
      <li key={id}><a href={`#${id}`} aria-current={active === id ? "location" : undefined}
        onClick={mobile ? event => {
          const details = event.currentTarget.closest("details");
          document.getElementById(id)?.focus({ preventScroll: true });
          if (details) details.open = false;
        } : undefined}><span>{index + 1}.</span> <span>{title}</span></a></li>
    ))}</ol>
  );
  return (
    <>
      <nav ref={toc} className="legal-toc" aria-label="On this page">
        <div className="legal-toc-desktop"><p>On this page</p>{list()}</div>
        <details className="legal-toc-mobile"><summary>On this page</summary>{list(true)}</details>
      </nav>
      {showBackToTop && <BackToTop className="legal-back-to-top" />}
    </>
  );
}
