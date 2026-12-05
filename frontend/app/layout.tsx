import type { Metadata } from "next";
import type { ReactNode } from "react";
import Script from "next/script";
import "./globals.css";
import "../styles/portal-shell.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.PORTAL_PUBLIC_ORIGIN ?? "http://localhost:3000"),
  title: "JobPortal",
  applicationName: "JobPortal",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  description: "Explore jobs by role, company, and location.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}<Script src="/shared/timed-feedback.js" strategy="afterInteractive" /></body></html>;
}
