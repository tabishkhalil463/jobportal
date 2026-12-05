import type { MetadataRoute } from "next";
import { privacy, terms } from "./legal-documents";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = process.env.PORTAL_PUBLIC_ORIGIN ?? "http://localhost:3000";
  return [
    { url: new URL("/", origin).href },
    { url: new URL("/jobs/", origin).href },
    ...[privacy, terms].map(document => ({
      url: new URL(`/${document.slug}/`, origin).href,
      lastModified: document.updated,
    })),
  ];
}
