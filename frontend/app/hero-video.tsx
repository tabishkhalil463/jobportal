"use client";

import { useEffect, useRef } from "react";

export default function HeroVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    function applyPreference() {
      if (!video) return;
      if (preference.matches) {
        video.pause();
        video.currentTime = 0;
      }
      else void video.play().catch(() => {});
    }
    applyPreference();
    preference.addEventListener("change", applyPreference);
    return () => preference.removeEventListener("change", applyPreference);
  }, []);

  return (
    <video ref={videoRef} className="hero-video" muted loop playsInline preload="none"
      poster="/hero-poster.jpg" aria-hidden="true">
      <source src="/hero-motion.mp4" type="video/mp4" />
    </video>
  );
}
