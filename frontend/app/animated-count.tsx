"use client";

import { useEffect, useRef, useState } from "react";

const format = new Intl.NumberFormat("en");

export default function AnimatedCount({ total }: { total?: number }) {
  const element = useRef<HTMLElement>(null);
  const [value, setValue] = useState(total ?? 0);

  useEffect(() => {
    const target = element.current;
    if (!target || total === undefined) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = false;

    function animate() {
      cancelAnimationFrame(frame);
      if (reducedMotion.matches) {
        setValue(total!);
        return;
      }
      setValue(0);
      const started = performance.now();
      function tick(now: number) {
        const progress = Math.min((now - started) / 1200, 1);
        setValue(Math.round(total! * (1 - Math.pow(1 - progress, 3))));
        if (progress < 1) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !visible) animate();
      visible = entry.isIntersecting;
    }, { threshold: 0.7 });
    observer.observe(target);
    function onPreferenceChange() {
      if (visible) animate();
    }
    reducedMotion.addEventListener("change", onPreferenceChange);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      reducedMotion.removeEventListener("change", onPreferenceChange);
    };
  }, [total]);

  return <strong ref={element} aria-label={total === undefined ? "Unavailable" : `${format.format(total)} plus`}>
    <span aria-hidden="true">{total === undefined ? "—" : `${format.format(value)}+`}</span>
  </strong>;
}
