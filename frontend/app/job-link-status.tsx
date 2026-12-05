"use client";

import { useLinkStatus } from "next/link";

export default function JobLinkStatus() {
  const { pending } = useLinkStatus();
  return (
    <>
      <span aria-hidden="true">{pending ? "Opening…" : "View role"}</span>
      <span className="sr-only" role="status">{pending ? "Opening job details…" : ""}</span>
      <span aria-hidden="true">→</span>
    </>
  );
}
