/*
 * Lucide Camera icon, ISC License
 * Copyright (c) 2026 Lucide Icons and Contributors
 *
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */
export default function SectionIcon({ name }: { name: string }) {
  const key = name.toLowerCase();
  let shape = <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V4h8v3M3 12h18M10 12v3h4v-3" /></>;
  if (key === "applications") shape = <><rect x="8" y="2" width="8" height="4" rx="1" /><path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M8 11h1m3 0h4m-8 5h1m3 0h4" /></>;
  else if (key === "profile") shape = <><circle cx="12" cy="8" r="3.5" /><path d="M5 21v-2a7 7 0 0 1 14 0v2" /></>;
  else if (key === "settings") shape = <><path d="M4 6h16M4 12h16M4 18h16" /><path d="M9 3v6m6 0v6m-6 0v6" /></>;
  else if (key === "saved") shape = <path d="M6 3h12v18l-6-4-6 4Z" />;
  else if (key === "lock") shape = <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" /></>;
  else if (key === "camera") shape = <><path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z" /><circle cx="12" cy="13" r="3" /></>;
  else if (key === "edit") shape = <><path d="m14 6 4 4M4 16l-1 5 5-1L21 7l-4-4Z" /></>;
  else if (key === "upload") shape = <path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5" />;
  else if (key === "delete") shape = <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" /></>;
  else if (key === "eye") shape = <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" /></>;
  else if (key === "eye-off") shape = <><path d="m3 3 18 18M10.5 6.1A12 12 0 0 1 12 6c6.5 0 10 6 10 6a14 14 0 0 1-3 3.4M6.2 7.7A15.4 15.4 0 0 0 2 12s3.5 6 10 6a12 12 0 0 0 4.3-.8" /><path d="M9.9 10a2.7 2.7 0 0 0 4 3.7" /></>;
  else if (key === "conversation") shape = <path d="M4 4h9a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7l-5 4V6a2 2 0 0 1 2-2Zm6 12v1a2 2 0 0 0 2 2h5l5 3V11a2 2 0 0 0-2-2h-2" />;
  else if (/people|human|candidates/.test(key)) shape = <><circle cx="9" cy="7" r="3" /><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 4a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 5" /></>;
  else if (/categor/.test(key)) shape = <>{[4,14].flatMap(x => [4,14].map(y => <rect key={`${x}-${y}`} x={x} y={y} width="6" height="6" rx="2" />))}</>;
  else if (/compan/.test(key)) shape = <><path d="M2 21h20M5 21V5h9v16M14 10h5v11M8 8h3M8 12h3M8 16h3" /></>;
  else if (/technology|information|engineering/.test(key)) shape = <path d="m8 6-5 6 5 6m8-12 5 6-5 6m-3-14-2 16" />;
  else if (/design/.test(key)) shape = <><circle cx="12" cy="12" r="9" /><circle cx="8" cy="9" r="1" /><circle cx="13" cy="7" r="1" /><circle cx="17" cy="11" r="1" /><path d="M5 16h7l3 4" /></>;
  else if (/health/.test(key)) shape = <><path d="M20 5c-3-3-6-1-8 1-2-2-5-4-8-1-5 5 2 11 8 16 6-5 13-11 8-16Z" /><path d="M3 12h5l2-4 3 8 2-4h6" /></>;
  else if (/service|support/.test(key)) shape = <><path d="M4 14v-3a8 8 0 0 1 16 0v3" /><rect x="3" y="12" width="4" height="8" rx="2" /><rect x="17" y="12" width="4" height="8" rx="2" /></>;
  else if (/finance/.test(key)) shape = <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 9h18M16 13h5v4h-5Z" /></>;
  else if (/marketing|sales/.test(key)) shape = <><path d="m3 10 17-5v14L3 14Zm4 5 2 6h4l-2-5M20 9h2" /></>;
  return <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={key === "camera" ? 2 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shape}</svg>;
}
