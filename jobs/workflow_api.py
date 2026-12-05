from datetime import date, datetime
from pathlib import PurePosixPath
from urllib.parse import urlsplit

from django import forms
from django.conf import settings
from django.contrib.auth import views as auth_views
from django.core.exceptions import PermissionDenied
from django.http import FileResponse, Http404, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render as render_template
from django.urls import Resolver404, resolve, reverse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods, require_safe

from .models import JobApplication
from .rich_text import render_html


def field_schema(field):
    widget = field.field.widget
    value = field.value()
    model_id = getattr(value, "value", value)
    if field.name == "category" and field.form.__class__.__name__ == "JobForm" and not field.form.is_bound:
        category = getattr(field.form.instance, "category", None)
        model_id = str(category.public_id) if category else ""
    if isinstance(model_id, (date, datetime)):
        model_id = model_id.isoformat()
    if isinstance(widget, (forms.PasswordInput, forms.FileInput)):
        model_id = None
    kind = "date" if isinstance(field.field, forms.DateField) else getattr(widget, "input_type", "text")
    if isinstance(widget, forms.Textarea):
        kind = "textarea"
        if field.form.__class__.__name__ == "JobForm" and field.name in {"company_description", "description", "requirements"}:
            kind = "richtext"
            model_id = render_html(str(value or ""))
    if isinstance(widget, forms.Select):
        kind = "multiple" if widget.allow_multiple_selected else "select"

    if field.name == "id" and isinstance(field.field, forms.ModelChoiceField) and model_id:
        model_id = str(field.form.instance.public_id)

    result = {
        "name": field.html_name,
        "label": str(field.label),
        "kind": "hidden" if field.is_hidden else kind,
        "required": field.field.required and field.form.use_required_attribute,
        "value": model_id,
        "errors": [str(message) for message in field.errors],
        "help": str(field.help_text or ""),
        "attrs": {key: widget.attrs[key] for key in ("min", "max", "step", "accept", "autocomplete", "maxlength", "placeholder", "pattern") if key in widget.attrs},
    }
    if isinstance(widget, forms.Select):
        result["options"] = [
            {"value": str(option["value"]), "label": str(option["label"])}
            for _, options, _ in widget.optgroups(field.html_name, widget.format_value(value))
            for option in options
        ]
        if field.name in {"university", "degree", "major"}:
            other_name = field.form.add_prefix(f"other_{field.name}")
            available = {option["value"] for option in result["options"]}
            custom_value = model_id if model_id and str(model_id) not in available else ""
            result["other"] = {"name": other_name, "value": field.form.data.get(other_name, custom_value)}
            if custom_value:
                result["value"] = "Other"
    return result


def form_schema(form, title="", submit="Save changes", extra=None):
    return {
        "title": title,
        "submit": submit,
        "fields": [field_schema(field) for field in form if field.name not in {"user", "application"}],
        "errors": [str(message) for message in form.non_field_errors()],
        **(extra or {}),
    }


def formset_schema(formset, title):
    return {
        "title": title,
        "prefix": formset.prefix,
        "management": [field_schema(field) for field in formset.management_form],
        "forms": [form_schema(form) for form in formset.forms],
        "empty": form_schema(formset.empty_form),
        "errors": [str(message) for message in formset.non_form_errors()],
    }


def action(label, url, method="GET", **extra):
    return {"label": label, "url": url, "method": method, **extra}


def page(title, description="", **extra):
    return {"title": title, "description": description, **extra}


def education_data(entry):
    return [entry.university, entry.degree, entry.major, str(entry.cgpa), entry.graduation_year.isoformat()]


def experience_data(entry):
    dates = f"{entry.start_date or '—'} to {'Present' if entry.currently_working else entry.end_date or '—'}"
    return [entry.position, entry.company or "—", entry.location or "—", dates, entry.description or "—"]


def application_row(application, recruiter):
    candidate = application.candidate_application
    values = [
        application.job.title,
        f"{candidate.first_name} {candidate.last_name}" if recruiter else application.job.company,
        application.status,
        application.applied_on.date().isoformat(),
    ]
    route = "view_application_details" if recruiter else "view_application"
    actions = [action("View application", reverse(route, args=[application.public_id]), icon="view")] if recruiter else []
    if not recruiter:
        actions.append(action("Withdraw application", reverse("withdraw_application", args=[application.public_id]),
                              "POST", icon="withdraw",
                              confirm=f'Withdraw your application for "{application.job.title}"? This cannot be undone.'))
    return {"values": values, "actions": actions}


def dashboard_page(context):
    recruiter = context["role"] == "recruiter"
    tables = [{
        "title": "Applications Received" if recruiter else "Your applications",
        "id": "applications-received" if recruiter else "your-applications",
        "paginate": not recruiter,
        "columns": ["Role", "Candidate" if recruiter else "Company", "Status", "Applied"],
        "rows": [application_row(item, recruiter) for item in context["applications"]],
    }]
    actions = []
    if recruiter:
        for index, (title, table_id, jobs) in enumerate((
            ("Active Jobs", "your-open-listings", context["jobs"]),
            ("Inactive Jobs", "inactive-listings", context["inactive_jobs"]),
        )):
            tables.insert(index, {
                "id": table_id, "title": title, "jobListings": True,
                "columns": ["Role", "Company", "Department", "Location", "Posted Date"],
                "rows": [{
                    "values": [job.title, job.company, job.department or "—", job.location, job.posted_on.date().isoformat()],
                    "statusAction": action(f"Active listing: {job.title}", reverse("set_job_active", args=[job.public_key]),
                                           "POST", jobActive=job.is_active),
                    "actions": [
                        action("View listing", reverse("job_detail", args=[job.public_key]), icon="view"),
                        action("Edit", reverse("edit_job", args=[job.public_key]), icon="edit"),
                        action("Delete job", reverse("delete_job", args=[job.public_key]), "POST",
                               icon="delete", confirm=f'Delete "{job.title}"? This cannot be undone.'),
                    ],
                } for job in jobs],
            })
        actions = []
    return page("Recruiter dashboard" if recruiter else "Candidate dashboard", tables=tables, actions=actions,
                tableTabs=recruiter, message=context.get("status_message", ""))


def application_page(application, recruiter):
    candidate = application.candidate_application
    if not recruiter:
        return page(
            f"Application for {application.job.title}",
            facts=[["First name", candidate.first_name], ["Last name", candidate.last_name],
                   ["Email", candidate.email], ["Phone number", candidate.phone]],
            actions=[action("Download resume", reverse("application_document", args=[application.public_id, "resume"]), download=True)]
                    if candidate.resume else [],
        )
    actions = []
    for field, label in (("resume", "Download résumé"), ("cover_letter", "Download cover letter")):
        if getattr(candidate, field):
            actions.append(action(label, reverse("application_document", args=[application.public_id, field]), download=True))
    if recruiter:
        actions.append(action("Update status", reverse("update_application_status", args=[application.public_id]),
                              "POST", options=[value for value, _ in application.STATUS_CHOICES], value=application.status))
    else:
        actions.append(action("Withdraw application", reverse("withdraw_application", args=[application.public_id]),
                              "POST", confirm="Withdraw this application?"))
    return page(
        f"Application for {application.job.title}",
        f"{application.job.company} · {application.status}",
        facts=[
            ["Name", f"{candidate.first_name} {candidate.last_name}"],
            ["Email", candidate.email], ["Phone", candidate.phone],
            ["Location", ", ".join(filter(None, (candidate.city, candidate.province, candidate.country)))],
            ["Address", candidate.address or "—"], ["Skills", candidate.skills],
            ["Referral source", candidate.referral_source or "—"],
            ["Applied", application.applied_on.date().isoformat()],
        ],
        tables=[
            {"title": "Education", "columns": ["University", "Degree", "Major", "CGPA", "Graduated"],
             "rows": [{"values": education_data(item)} for item in candidate.education_details.all()]},
            {"title": "Work experience", "columns": ["Position", "Company", "Location", "Dates", "Description"],
             "rows": [{"values": experience_data(item)} for item in candidate.work_experiences.all()]},
        ],
        actions=actions,
    )


def workflow_page(request, template, context):
    form = context.get("form")
    if template == "jobs/dashboard.html":
        return dashboard_page(context)
    if template in ("jobs/view_application.html", "jobs/view_application_details.html"):
        return application_page(context["application"], template == "jobs/view_application_details.html")
    if template == "jobs/apply_job.html":
        job = context["job"]
        if context["already_applied"]:
            return page(f"Apply for {job.title}", "You have already applied for this role.",
                        actions=[action("View your applications", reverse("dashboard"))])
        return page(f"Apply for {job.title}", job.company, forms=[
            form_schema(context["candidate_form"], "Your application", "Submit application")
        ])
    if template == "jobs/profile.html":
        return page("Your profile", "Manage your contact information, experience, and password.",
                    forms=[
                        form_schema(form, "Personal information", extra={
                            "flags": {"update_profile": "1"},
                            "formsets": [formset_schema(context["education_formset"], "Education"),
                                         formset_schema(context["work_formset"], "Work experience")],
                        }),
                        form_schema(context["password_form"], "Change password", "Update password",
                                    {"flags": {"change_password": "1"}}),
                    ], actions=[action("Education settings", reverse("profile_education_list")),
                                action("Work experience", reverse("profile_work_list"))])
    if template == "jobs/profile_education_settings.html":
        return page("Education", forms=[form_schema(forms.Form(), "Manage education", extra={
            "formsets": [formset_schema(context["formset"], "Education entries")],
        })])
    if template == "jobs/profile_work_list_page.html":
        return page("Work experience", actions=[action("Add experience", reverse("profile_work_add"))], tables=[{
            "title": "Your experience",
            "columns": ["Position", "Company", "Location", "Dates", "Description"],
            "rows": [{"values": experience_data(item), "actions": [
                action("Edit", reverse("profile_work_edit", args=[item.public_id])),
                action("Delete", reverse("profile_work_delete", args=[item.public_id]), "POST",
                       confirm="Delete this work experience?"),
            ]} for item in context["works"]],
        }])
    if template == "jobs/job_detail.html":
        return page(f"Delete {context['job'].title}", "Deleting this listing also removes its applications.",
                    actions=[action("Delete listing", request.workflow_path, "POST", confirm="Delete this listing?")])
    titles = {
        "jobs/post_job.html": ("Post a Job", "Publish Job"),
        "jobs/edit_job.html": ("Edit job", "Save listing"),
        "jobs/profile_education_form_page.html": ("Education details", "Save education"),
        "jobs/profile_work_form_page.html": ("Work experience", "Save experience"),
    }
    if template not in titles:
        raise Http404
    title, submit = titles[template]
    return page(title, "Create a job listing and find the right talent for your team." if template == "jobs/post_job.html" else "",
                forms=[form_schema(form, submit=submit)])


def render(request, template, context=None, **kwargs):
    if not hasattr(request, "workflow_path"):
        return render_template(request, template, context, **kwargs)
    return JsonResponse(workflow_page(request, template, context or {}))


@require_safe
@never_cache
def open_application_document(request, application_id, field):
    if field not in {"resume", "cover_letter"} or not request.user.is_authenticated:
        raise Http404
    application = get_object_or_404(JobApplication.objects.select_related("job", "candidate_application"), public_id=application_id)
    candidate = application.candidate_application
    role = getattr(getattr(request.user, "userprofile", None), "role", None)
    if not ((role == "candidate" and candidate.applicant_id == request.user.pk)
            or (role == "recruiter" and application.job.employer_id == request.user.pk)):
        raise PermissionDenied
    document = getattr(candidate, field)
    if not document:
        raise Http404
    try:
        stream = document.open("rb")
    except FileNotFoundError as exc:
        raise Http404 from exc
    return FileResponse(stream, as_attachment=True, filename=PurePosixPath(document.name).name)


class ResetRequestApi(auth_views.PasswordResetView):
    def render_to_response(self, context, **response_kwargs):
        form = context["form"]
        return JsonResponse(page("Reset your password", forms=[form_schema(form, submit="Send reset link")]),
                            status=400 if form.errors else 200)

    def form_valid(self, form):
        public_origin = getattr(settings, "PORTAL_PUBLIC_ORIGIN", "")
        if not public_origin:
            return super().form_valid(form)
        origin = urlsplit(public_origin)
        form.save(request=self.request, domain_override=origin.netloc,
                  use_https=origin.scheme == "https", email_template_name=self.email_template_name,
                  subject_template_name=self.subject_template_name, from_email=self.from_email)
        return redirect(self.get_success_url())


class ResetConfirmApi(auth_views.PasswordResetConfirmView):
    def render_to_response(self, context, **response_kwargs):
        if not context["validlink"]:
            return JsonResponse(page(
                "Reset link expired", "Request a new link to reset your password.",
                actions=[action("Request a new link", reverse("password_reset"))],
            ))
        form = context["form"]
        return JsonResponse(page("Set a new password", forms=[form_schema(form, submit="Set password")]),
                            status=400 if form.errors else 200)


RESET_ROUTES = {
    "password_reset": ResetRequestApi.as_view(),
    "password_reset_confirm": ResetConfirmApi.as_view(),
}
RESET_COMPLETE = {
    "password_reset_done": ("Check your inbox", "If that address has an account, you’ll receive a reset link."),
    "password_reset_complete": ("Password updated", "You can now sign in with your new password."),
}
WORKFLOW_ROUTES = {
    "dashboard", "profile", "post_job", "edit_job", "delete_job", "set_job_active", "apply_job",
    "withdraw_application", "view_application", "view_application_details", "update_application_status",
    "profile_education_list", "profile_education_add", "profile_education_edit", "profile_education_delete",
    "profile_work_list", "profile_work_add", "profile_work_edit", "profile_work_delete",
}


@require_http_methods(["GET", "POST"])
@never_cache
def workflow_api(request, route):
    canonical = "/" + route.rstrip("/") + "/"
    try:
        match = resolve(canonical)
    except Resolver404:
        return JsonResponse({"error": "Page not found."}, status=404)
    name = match.url_name
    if name.startswith("legacy_"):
        try:
            response = match.func(request, **match.kwargs)
        except Http404:
            return JsonResponse({"error": "Page not found."}, status=404)
        except PermissionDenied:
            return JsonResponse({"error": "Access denied."}, status=403)
        if response.status_code == 301:
            return JsonResponse({"redirect": response["Location"]})
        return response
    if name in RESET_COMPLETE:
        if request.method != "GET":
            return JsonResponse({"error": "Method not allowed."}, status=405)
        return JsonResponse(page(*RESET_COMPLETE[name], actions=[action("Sign in", reverse("login"))]))
    if name not in WORKFLOW_ROUTES and name not in RESET_ROUTES:
        return JsonResponse({"error": "Page not found."}, status=404)
    if name in WORKFLOW_ROUTES and not request.user.is_authenticated:
        return JsonResponse({"error": "Sign in to continue."}, status=401)

    request.workflow_path = canonical
    try:
        response = RESET_ROUTES.get(name, match.func)(request, *match.args, **match.kwargs)
    except Http404:
        return JsonResponse({"error": "Page not found."}, status=404)
    except PermissionDenied:
        return JsonResponse({"error": "You don’t have access to this page."}, status=403)
    if 300 <= response.status_code < 400 and response.get("Location"):
        destination = response["Location"].removeprefix("/api/v1/workflow")
        if not destination.startswith("/") or destination.startswith("//"):
            return JsonResponse({"error": "Invalid redirect."}, status=500)
        return JsonResponse({"redirect": destination})
    return response
