import documents from "../legal-documents.json";
import type { Metadata } from "next";

export type LegalDocument = (typeof documents)[keyof typeof documents];
export const { privacy, terms } = documents;

export function legalMetadata(document: LegalDocument): Metadata {
  return {
    title: `${document.title} | JobPortal`,
    description: document.description,
    alternates: { canonical: `/${document.slug}/` },
  };
}
