import { legalMetadata, privacy, terms } from "../legal-documents";
import LegalPage from "../legal-page";

export const metadata = legalMetadata(privacy);

export default function PrivacyPolicyPage() {
  return <LegalPage document={privacy} related={terms} />;
}
