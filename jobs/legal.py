import json
from pathlib import Path

from django import forms
from django.utils import timezone

from .models import LegalAcceptance

DOCUMENT_PATH = Path(__file__).resolve().parents[1] / "frontend" / "legal-documents.json"
DOCUMENTS = json.loads(DOCUMENT_PATH.read_text(encoding="utf-8"))
CURRENT_VERSIONS = {
    "terms_version": DOCUMENTS["terms"]["version"],
    "privacy_version": DOCUMENTS["privacy"]["version"],
}


class AffirmativeCheckbox(forms.CheckboxInput):
    def value_from_datadict(self, data, files, name):
        return data.get(name) == "on"


class LegalAcceptanceForm(forms.Form):
    legal_acceptance = forms.BooleanField(
        widget=AffirmativeCheckbox(attrs={"aria-labelledby": "legal-acceptance-label"}),
        error_messages={"required": "Agree to the Terms & Conditions and acknowledge the Privacy Policy to continue."},
    )
    terms_version = forms.CharField(widget=forms.HiddenInput, max_length=40, strip=False)
    privacy_version = forms.CharField(widget=forms.HiddenInput, max_length=40, strip=False)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.initial.update(CURRENT_VERSIONS)

    def clean(self):
        cleaned = super().clean()
        if any(cleaned.get(field) != value for field, value in CURRENT_VERSIONS.items()):
            self.add_error(None, "Refresh this page and review the current legal documents before continuing.")
        return cleaned

    def record_acceptance(self, user):
        if not self.is_valid():
            raise ValueError("Legal acceptance requires a valid affirmative submission.")
        accepted_at = timezone.now()
        LegalAcceptance.objects.get_or_create(
            user=user,
            terms_version=self.cleaned_data["terms_version"],
            privacy_version=self.cleaned_data["privacy_version"],
            defaults={"terms_accepted_at": accepted_at, "privacy_acknowledged_at": accepted_at},
        )


def renewal_requested(user):
    return (
        DOCUMENTS["terms"]["requestRenewal"]
        and user.is_authenticated
        and not LegalAcceptance.objects.filter(
            user=user, terms_version=CURRENT_VERSIONS["terms_version"],
        ).exists()
    )
