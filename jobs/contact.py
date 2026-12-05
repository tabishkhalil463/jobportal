import hashlib
import logging

from django import forms
from django.conf import settings
from django.core.cache import cache
from django.core.mail import EmailMessage, get_connection
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_POST

logger = logging.getLogger(__name__)
MESSAGE_LIMIT = 2000


class ContactMessageField(forms.CharField):
    def to_python(self, value):
        return super().to_python(value).replace("\r\n", "\n").replace("\r", "\n")


class ContactForm(forms.Form):
    name = forms.CharField(min_length=2, max_length=100)
    email = forms.EmailField(max_length=254)
    subject = forms.CharField(max_length=160)
    message = ContactMessageField(max_length=MESSAGE_LIMIT, strip=False)
    website = forms.CharField(required=False, widget=forms.HiddenInput)

    def clean_message(self):
        message = self.cleaned_data["message"].strip()
        if not message:
            raise forms.ValidationError("Enter a message.")
        return message

    def clean(self):
        cleaned = super().clean()
        if cleaned.get("website"):
            raise forms.ValidationError("Please check your message and try again.")
        # Prevent untrusted values from becoming mail header lines.
        for name in ("name", "email", "subject"):
            if any(char in cleaned.get(name, "") for char in ("\r", "\n")):
                self.add_error(name, "Enter a single line.")
        return cleaned


@require_POST
@never_cache
def contact_api(request):
    backend = settings.CONTACT_EMAIL_BACKEND or settings.EMAIL_BACKEND
    if (not settings.CONTACT_EMAIL_ENABLED or not settings.CONTACT_RECIPIENT_EMAIL
            or backend in {"django.core.mail.backends.console.EmailBackend", "django.core.mail.backends.dummy.EmailBackend", "django.core.mail.backends.filebased.EmailBackend"}):
        return JsonResponse({"error": "Messaging is currently unavailable. Please try again later."}, status=503)
    address = hashlib.sha256(request.META.get("REMOTE_ADDR", "unknown").encode()).hexdigest()
    quota = f"contact-address:{address}"
    cache.add(quota, 0, timeout=600)
    try:
        attempts = cache.incr(quota)
    except ValueError:
        cache.set(quota, 1, timeout=600)
        attempts = 1
    if attempts > 20:
        response = JsonResponse({"error": "Too many messages. Please try again later."}, status=429)
        response["Retry-After"] = "600"
        return response
    form = ContactForm(request.POST)
    if not form.is_valid():
        return JsonResponse({"errors": dict(form.errors)}, status=400)
    data = form.cleaned_data
    identity = hashlib.sha256(data["email"].lower().encode()).hexdigest()
    key = f"contact-email:{identity}"
    if not cache.add(key, True, timeout=60):
        response = JsonResponse({"error": "Please wait a minute before sending another message."}, status=429)
        response["Retry-After"] = "60"
        return response
    try:
        sent = EmailMessage(
            subject=f"[JobPortal contact] {data['subject']}",
            body=f"Name: {data['name']}\nEmail: {data['email']}\n\n{data['message']}",
            from_email=settings.DEFAULT_FROM_EMAIL,
            to=[settings.CONTACT_RECIPIENT_EMAIL],
            reply_to=[data["email"]],
            connection=get_connection(backend=backend),
        ).send(fail_silently=False)
        if sent != 1:
            raise RuntimeError("Contact email was not accepted by the mail backend.")
    except Exception:
        cache.delete(key)
        logger.warning("Contact email delivery failed.")
        return JsonResponse({"error": "Your message could not be sent. Please try again later."}, status=503)
    return JsonResponse({"message": "Your message has been sent. Thank you for contacting JobPortal."})
