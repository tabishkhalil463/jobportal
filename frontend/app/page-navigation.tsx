import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";

export default function PageNavigation({ current, parent, back }: {
  current: string;
  parent?: { label: string; href: string };
  back?: { label: string; href: string };
}) {
  const destination = back ?? parent ?? { label: "Home", href: "/" };
  return <div className="page-navigation">
    <nav aria-label="Breadcrumb"><ol>
      <li><Link href="/">Home</Link></li>
      {parent && parent.href !== "/" && <li><ChevronRight size={14} aria-hidden="true" /><Link href={parent.href}>{parent.label}</Link></li>}
      <li><ChevronRight size={14} aria-hidden="true" /><span aria-current="page">{current}</span></li>
    </ol></nav>
    <Link className="jp-back-link" href={destination.href}><ArrowLeft size={16} aria-hidden="true" />Back to {destination.label.toLowerCase()}</Link>
  </div>;
}
