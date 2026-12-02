import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "../styles/portal-shell.css";

export const metadata: Metadata = {
  title: "Find your next role | JobPortal",
  description: "Explore jobs by role, company, and location.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
