import { privacy, terms } from "./legal-documents";

export function LegalAcceptanceFields({ errors }: { errors?: string[] }) {
  return (
    <>
      <input type="hidden" name="terms_version" value={terms.version} />
      <input type="hidden" name="privacy_version" value={privacy.version} />
      <div className="legal-checkbox">
        <input type="checkbox" id="legal_acceptance" name="legal_acceptance" required
          aria-labelledby="legal-acceptance-label" aria-invalid={errors?.length ? true : undefined}
          aria-describedby={errors?.length ? "legal-acceptance-errors" : undefined} />
        <span id="legal-acceptance-label">
          <label htmlFor="legal_acceptance">I agree to the</label>{" "}
          <a href={`/${terms.slug}/`} target="_blank" rel="noopener"
            aria-label="Terms & Conditions (opens in a new tab)">{terms.title}</a>{" "}
          and acknowledge the{" "}
          <a href={`/${privacy.slug}/`} target="_blank" rel="noopener"
            aria-label="Privacy Policy (opens in a new tab)">{privacy.title}</a>.
        </span>
        {!!errors?.length && <ul className="errorlist" id="legal-acceptance-errors" role="alert">
          {errors.map(error => <li key={error}>{error}</li>)}
        </ul>}
      </div>
    </>
  );
}
