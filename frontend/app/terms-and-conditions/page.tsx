import { legalMetadata, privacy, terms } from "../legal-documents";
import LegalPage from "../legal-page";

export const metadata = legalMetadata(terms);

export default function TermsAndConditionsPage() {
  return <LegalPage document={terms} related={privacy} />;
}
