import uuid
from django.core.exceptions import PermissionDenied
from django.http import Http404, HttpResponsePermanentRedirect, JsonResponse
from django.shortcuts import get_object_or_404
from django.urls import reverse
from .models import Job, JobApplication


class JobKeyConverter:
    regex = r"(?:[a-z0-9_-]+--)?[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"

    def to_python(self, value):
        return uuid.UUID(value.rsplit("--", 1)[-1])

    def to_url(self, value):
        return str(value)


def authorize_legacy(request, obj, route):
    role = getattr(getattr(request.user, "userprofile", None), "role", None)
    if isinstance(obj, Job) and route in {"job_detail", "job_detail_api", "apply_job", "check_application"}:
        if not obj.is_active and not (role == "recruiter" and obj.employer_id == request.user.pk):
            raise Http404
        return
    if not request.user.is_authenticated:
        raise Http404
    if isinstance(obj, Job):
        allowed = role == "recruiter" and obj.employer_id == request.user.pk
    elif isinstance(obj, JobApplication):
        candidate = role == "candidate" and obj.candidate_application.applicant_id == request.user.pk
        recruiter = role == "recruiter" and obj.job.employer_id == request.user.pk
        allowed = (candidate or recruiter) if route == "application_document" else candidate if route in {"view_application", "withdraw_application"} else recruiter
    else:
        allowed = obj.user_id == request.user.pk
    if not allowed:
        raise PermissionDenied


def legacy_redirect(request, model, route, parameter, **kwargs):
    obj = get_object_or_404(model, pk=kwargs[parameter])
    authorize_legacy(request, obj, route)
    if request.method not in {"GET", "HEAD"}:
        return JsonResponse({"error": "Use the public identifier URL for this action."}, status=410)
    kwargs[parameter] = obj.public_key if isinstance(obj, Job) else obj.public_id
    return HttpResponsePermanentRedirect(reverse(route, kwargs=kwargs))
