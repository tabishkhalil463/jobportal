"use client";

import { useEffect, useRef, useState } from "react";

export default function HeroVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    function applyPreference() {
      if (!video) return;
      if (preference.matches) video.pause();
      else void video.play().catch(() => {});
    }
    applyPreference();
    preference.addEventListener("change", applyPreference);
    return () => preference.removeEventListener("change", applyPreference);
  }, []);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => {});
    else video.pause();
  }

  return (
    <>
      <video ref={videoRef} className="hero-video" muted loop playsInline preload="none"
        poster="/hero-poster.jpg" aria-hidden="true"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}>
        <source src="/hero-motion.mp4" type="video/mp4" />
      </video>
      <button className="motion-control" type="button" onClick={togglePlayback}>
        {playing ? "Pause video" : "Play video"}
      </button>
    </>
  );
}
