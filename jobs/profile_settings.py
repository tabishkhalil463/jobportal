import logging
import re
from functools import partial

import phonenumbers
from django import forms
from django.contrib.auth import get_user_model, logout
from django.contrib.auth.forms import PasswordChangeForm
from django.db import transaction
from django.db.models import Exists, OuterRef, Q
from django.http import JsonResponse
from django.urls import reverse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from .legal import AffirmativeCheckbox
from .models import CandidateApplication, JobApplication
from .profile_photos import photo_url
from .workflow_api import form_schema


logger = logging.getLogger(__name__)
COUNTRY_CODES = tuple(
    (region, f"+{phonenumbers.country_code_for_region(region)}")
    for region in sorted(phonenumbers.SUPPORTED_REGIONS)
)


class AccountProfileForm(forms.Form):
    first_name = forms.CharField(max_length=30)
    last_name = forms.CharField(max_length=30)
    email = forms.EmailField(max_length=254)
    country_code = forms.ChoiceField(choices=COUNTRY_CODES, label="Country code")
    phone = forms.CharField(
        max_length=30, required=False, label="Phone number",
        widget=forms.TextInput(attrs={"type": "tel", "autocomplete": "tel-national"}),
    )
    bio = forms.CharField(max_length=1000, required=False, widget=forms.Textarea(attrs={"rows": 4}))

    def __init__(self, user, *args, **kwargs):
        self.user = user
        self.profile = user.userprofile
        phone = self.profile.phone or ""
        region = "PK"
        local_phone = phone
        if phone:
            try:
                parsed = phonenumbers.parse(phone, "PK")
                if phonenumbers.is_valid_number(parsed):
                    region = phonenumbers.region_code_for_number(parsed) or "existing"
                    if region in phonenumbers.SUPPORTED_REGIONS:
                        local_phone = phonenumbers.national_significant_number(parsed)
                    else:
                        region = "existing"
                else:
                    region = "existing"
            except phonenumbers.NumberParseException:
                region = "existing"
        super().__init__(*args, initial={
            "first_name": user.first_name,
            "last_name": user.last_name,
            "email": user.email,
            "country_code": region,
            "phone": local_phone,
            "bio": self.profile.bio,
        }, **kwargs)
        if region == "existing":
            self.fields["country_code"].choices = (*COUNTRY_CODES, ("existing", "Existing international number"))

    def clean_email(self):
        email = self.cleaned_data["email"]
        if get_user_model().objects.exclude(pk=self.user.pk).filter(email__iexact=email).exists():
            raise forms.ValidationError("This email address is already in use.")
        return email

    def clean(self):
        data = super().clean()
        phone = data.get("phone")
        code = data.get("country_code")
        if not phone or not code:
            return data
        if code == "existing" and phone == self.profile.phone:
            return data
        number = None
        if re.fullmatch(r"\+?[0-9\s().-]+", phone):
            try:
                number = phonenumbers.parse(phone, code)
            except phonenumbers.NumberParseException:
                pass
        if not number or not phonenumbers.is_valid_number_for_region(number, code):
            self.add_error("phone", "Enter a valid local phone number for the selected country code.")
        else:
            data["phone"] = phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.E164)
        return data

    def save(self):
        for field in ("first_name", "last_name", "email"):
            setattr(self.user, field, self.cleaned_data[field])
        self.user.save(update_fields=["first_name", "last_name", "email"])
        self.profile.phone = self.cleaned_data["phone"]
        self.profile.bio = self.cleaned_data["bio"]
        self.profile.save(update_fields=["phone", "bio"])


class DeleteAccountForm(forms.Form):
    delete_password = forms.CharField(label="Current password", strip=False, widget=forms.PasswordInput)
    confirm_delete = forms.BooleanField(
        label="I understand that deleting my account is permanent.",
        widget=AffirmativeCheckbox,
    )

    def __init__(self, user, *args, **kwargs):
        self.user = user
        super().__init__(*args, **kwargs)

    def clean_delete_password(self):
        password = self.cleaned_data["delete_password"]
        if not self.user.check_password(password):
            raise forms.ValidationError("Your current password is incorrect.")
        return password


def profile_forms(user, action=None, data=None):
    return {
        "profile": AccountProfileForm(user, data if action == "profile" else None),
        "password": PasswordChangeForm(user, data if action == "password" else None),
        "delete": DeleteAccountForm(user, data if action == "delete" else None),
    }


def remove_application_files(files):
    for storage, name in files:
        try:
            if not CandidateApplication.objects.filter(Q(resume=name) | Q(cover_letter=name)).exists():
                storage.delete(name)
        except Exception:
            logger.warning("Account deletion could not clean up an application file.")


def delete_account(user):
    other_listings = JobApplication.objects.filter(candidate_application=OuterRef("pk")).exclude(job__employer=user)
    employer_applications = CandidateApplication.objects.filter(jobapplication__job__employer=user).exclude(Exists(other_listings))
    applications = CandidateApplication.objects.filter(Q(applicant=user) | Q(pk__in=employer_applications))
    files = {
        (field.storage, field.name)
        for application in applications
        for field in (application.resume, application.cover_letter)
        if field
    }
    applications.delete()
    user.delete()
    transaction.on_commit(partial(remove_application_files, files))


@require_http_methods(["GET", "POST"])
@never_cache
def profile_settings_api(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Sign in to continue."}, status=401)
    if request.method == "GET":
        account_forms = profile_forms(request.user)
        return JsonResponse({
            "forms": {name: form_schema(form) for name, form in account_forms.items()},
            "photo": photo_url(getattr(request.user, "userprofile", None)),
        })

    action = request.POST.get("action")
    if action not in {"profile", "password", "delete"}:
        return JsonResponse({"error": "Choose a valid account action."}, status=400)
    with transaction.atomic():
        user = get_user_model().objects.select_for_update().filter(pk=request.user.pk).first()
        if user is None:
            return JsonResponse({"error": "Sign in to continue."}, status=401)
        form = profile_forms(user, action, request.POST)[action]
        if not form.is_valid():
            return JsonResponse({"errors": dict(form.errors)}, status=400)
        if action in {"profile", "password"}:
            form.save()
        else:
            delete_account(user)
    if action == "profile":
        return JsonResponse({"message": "Profile updated.", "form": form_schema(AccountProfileForm(user))})
    logout(request)
    return JsonResponse({"redirect": reverse("login") if action == "password" else reverse("home")})
