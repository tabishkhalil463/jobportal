"use client";

import { useEffect, useState } from "react";

export default function LegalToc({ sections }: { sections: { id: string; title: string }[] }) {
  const [active, setActive] = useState(sections[0]?.id);

  useEffect(() => {
    const headings = sections.map(({ id }) => document.getElementById(id)).reverse();
    const track = () => {
      const section = headings.find(heading => heading && heading.getBoundingClientRect().top <= 100);
      setActive(section?.id ?? sections[0]?.id);
    };
    track();
    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("resize", track);
    return () => {
      window.removeEventListener("scroll", track);
      window.removeEventListener("resize", track);
    };
  }, [sections]);

  const list = (mobile = false) => (
    <ul>{sections.map(({ id, title }) => (
      <li key={id}><a href={`#${id}`} aria-current={active === id ? "location" : undefined}
        onClick={mobile ? event => {
          const details = event.currentTarget.closest("details");
          document.getElementById(id)?.focus({ preventScroll: true });
          if (details) details.open = false;
        } : undefined}>{title}</a></li>
    ))}</ul>
  );
  return (
    <nav className="legal-toc" aria-label="On this page">
      <div className="legal-toc-desktop"><p>On this page</p>{list()}</div>
      <details className="legal-toc-mobile"><summary>On this page</summary>{list(true)}</details>
    </nav>
  );
}
