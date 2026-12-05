import uuid
import logging
from concurrent.futures import ThreadPoolExecutor
from html import unescape
from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.shortcuts import redirect, get_object_or_404, render as render_template
from django.contrib.auth.decorators import login_required
from django.contrib.auth import login, logout
from django.contrib import messages
from .models import Job, JobApplication, JobCategory, UserProfile, EducationDetail, WorkExperience
from .forms import JobForm, CandidateApplicationForm, EducationDetailFormSet, WorkExperienceFormSet, CustomUserCreationForm, ProfileForm, EmailAuthenticationForm, ProfileEducationForm, ProfileWorkExperienceForm, ProfileEducationFormSet
from django.db import transaction
from django.http import Http404, JsonResponse
from django.middleware.csrf import get_token
from django.core.exceptions import PermissionDenied
from django.urls import reverse
from django.contrib.auth.forms import PasswordChangeForm
from django.template.loader import render_to_string
from django.conf import settings
from django.forms import modelformset_factory
from django.views.decorators.http import require_POST
from django.views.decorators.http import require_safe
from django.views.decorators.cache import never_cache
from django.utils.html import strip_tags
from django.utils.http import url_has_allowed_host_and_scheme
from django.core.paginator import Paginator
from django.db.models import Count, Q
from django.utils import timezone
from jobs.tasks import send_email_task
from .workflow_api import render
from .forms import PublicModelFormSet
from .models import SavedJob, Company
from django.views.decorators.http import require_http_methods
from .legal import DOCUMENTS, LegalAcceptanceForm, renewal_requested
from .listing_content import listing_text, requirement_items
from .profile_photos import photo_url
from .rich_text import render_html, render_requirements

notification_dispatcher = ThreadPoolExecutor(max_workers=2, thread_name_prefix="job-notification")


def queue_notification(*args, **kwargs):
    try:
        send_email_task.apply_async(args=args, kwargs=kwargs, retry=False)
    except Exception:
        logging.getLogger(__name__).exception("Could not queue application notification")


def job_card_data(job):
    return {
        "id": str(job.public_id),
        "path": reverse("job_detail", args=[job.public_key]),
        "title": job.title,
        "company": job.company,
        "company_path": f"/companies/{job.company_record.public_key}/" if job.company_record else None,
        "category": job.category.name,
        "location": job.location,
        "type": job.job_type,
        "workplace": job.workplace,
        "experience_level": job.get_experience_level_display(),
        "salary": f"{job.currency} {job.salary}",
        "summary": " ".join(unescape(strip_tags(job.description)).split())[:360],
        "posted_on": job.posted_on.date().isoformat(),
    }


@require_http_methods(["GET", "POST"])
@never_cache
def saved_jobs_api(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Sign in to save jobs."}, status=401)
    if request.method == "GET":
        saved_jobs = SavedJob.objects.filter(user=request.user)
        if request.GET.get("include") == "jobs":
            order = "pk" if request.GET.get("sort") == "oldest" else "-pk"
            page = Paginator(saved_jobs.select_related("job__category", "job__company_record").order_by(order), 8)
            current = page.get_page(request.GET.get("page"))
            return JsonResponse({"jobs": [job_card_data(entry.job) if entry.job.is_active else {
                "id": str(entry.job.public_id),
                "title": entry.job.title,
                "company": entry.job.company,
                "location": entry.job.location,
                "path": None,
            } for entry in current], "count": page.count, "page": current.number, "pages": page.num_pages})
        return JsonResponse({"ids": list(saved_jobs.values_list("job__public_id", flat=True))})
    try:
        job_id = uuid.UUID(request.POST.get("job_id", ""))
    except (ValueError, TypeError, AttributeError):
        return JsonResponse({"error": "Invalid job."}, status=400)
    saved = request.POST.get("saved")
    if saved not in {"true", "false"}:
        return JsonResponse({"error": "Specify whether to save the job."}, status=400)
    if saved == "true":
        job = get_object_or_404(Job, public_id=job_id, is_active=True)
        SavedJob.objects.get_or_create(user=request.user, job=job)
    else:
        SavedJob.objects.filter(user=request.user, job__public_id=job_id).delete()
    return JsonResponse({"saved": saved == "true"})


@require_safe
@never_cache
def account_csrf_api(request):
    return JsonResponse({"csrf_token": get_token(request)})


@require_POST
@never_cache
def account_login_api(request):
    form = EmailAuthenticationForm(request.POST)
    if not form.is_valid():
        return JsonResponse({"errors": dict(form.errors)}, status=400)

    login(request, form.cleaned_data["user"])
    return JsonResponse({"redirect": login_destination(request)})


def login_destination(request):
    destination = request.POST.get("next", request.GET.get("next", ""))
    if destination.startswith("/") and url_has_allowed_host_and_scheme(destination, allowed_hosts=set()):
        return destination
    return reverse("home")


@require_POST
@never_cache
def account_register_api(request):
    form = CustomUserCreationForm(request.POST)
    if not form.is_valid():
        return JsonResponse({"errors": dict(form.errors)}, status=400)

    register_user(request, form)
    return JsonResponse({"redirect": reverse("home")}, status=201)


@require_safe
@never_cache
def portal_viewer_api(request):
    profile = getattr(request.user, "userprofile", None)
    role = getattr(profile, "role", None)
    viewer = {
        "authenticated": request.user.is_authenticated,
        "recruiter": role == "recruiter",
        "legal_renewal_requested": renewal_requested(request.user),
    }
    if request.user.is_authenticated and request.GET.get("include") == "contact":
        viewer["contact"] = {"name": request.user.get_full_name(), "email": request.user.email}
    avatar = photo_url(profile)
    if avatar:
        viewer["photo"] = avatar
    return JsonResponse(viewer)


@require_POST
@never_cache
def legal_acceptance_api(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Sign in to update your legal acceptance."}, status=401)
    form = LegalAcceptanceForm(request.POST)
    if not form.is_valid():
        return JsonResponse({"errors": dict(form.errors)}, status=400)
    form.record_acceptance(request.user)
    return JsonResponse({"accepted": True})


@require_safe
def legal_document(request, key):
    document = DOCUMENTS[key]
    origin = settings.PORTAL_PUBLIC_ORIGIN.rstrip("/")
    return render_template(request, "jobs/legal_document.html", {
        "document": document,
        "related": DOCUMENTS["privacy" if key == "terms" else "terms"],
        "canonical_url": f"{origin}/{document['slug']}/" if origin else request.build_absolute_uri(request.path),
    })


@require_safe
@never_cache
def job_detail_api(request, job_id):
    job = get_object_or_404(Job.objects.select_related("category", "company_record"), public_id=job_id)
    role = getattr(getattr(request.user, "userprofile", None), "role", None)
    can_manage = role == "recruiter" and request.user.pk == job.employer_id
    if not job.is_active and not can_manage:
        return JsonResponse({"detail": "Job not found."}, status=404)

    return JsonResponse({
        "id": str(job.public_id),
        "path": reverse("job_detail", args=[job.public_key]),
        "title": job.title,
        "company": job.company,
        "company_description": listing_text(job.company_description),
        "company_path": f"/companies/{job.company_record.public_key}/" if job.company_record else None,
        "location": job.location,
        "type": job.job_type,
        "salary": f"{job.currency} {job.salary}",
        "workplace": job.get_workplace_display(),
        "experience_level": job.get_experience_level_display(),
        "department": job.department,
        "category": job.category.name,
        "description": listing_text(job.description),
        "company_html": render_html(job.company_description),
        "description_html": render_html(job.description),
        "requirements_html": render_requirements(job.requirements),
        "requirements": listing_text(job.requirements),
        "requirement_items": requirement_items(job.requirements),
        "posted_on": job.posted_on.date().isoformat(),
        "can_manage": can_manage,
        "can_apply": job.is_active and role == "candidate",
    })


@require_safe
def public_jobs_api(request):
    jobs = Job.objects.filter(is_active=True).select_related("category", "company_record").order_by("-posted_on", "-pk")
    keyword = request.GET.get("keyword", "").strip()[:120]
    location = request.GET.get("location", "").strip()[:100]
    categories = []
    for value in request.GET.getlist("category")[:50]:
        try:
            categories.append(uuid.UUID(value))
        except (ValueError, TypeError, AttributeError):
            return JsonResponse({"error": "Invalid category identifier."}, status=400)

    types = [value for value in request.GET.getlist("job_type") if value in dict(Job.JOB_TYPE)]
    if keyword:
        jobs = jobs.filter(Q(title__icontains=keyword) | Q(company__icontains=keyword) | Q(description__icontains=keyword))
    if location:
        jobs = jobs.filter(location__icontains=location)
    if categories:
        jobs = jobs.filter(category__public_id__in=categories)
    if types:
        jobs = jobs.filter(job_type__in=types)
    days = request.GET.get("days")
    if days in {"1", "7", "30"}:
        jobs = jobs.filter(posted_on__gte=timezone.now() - timedelta(days=int(days)))
    for field, choices in (
        ("workplace", dict(Job._meta.get_field("workplace").choices)),
        ("experience_level", dict(Job._meta.get_field("experience_level").choices)),
    ):
        selected = [value for value in request.GET.getlist(field) if value in choices]
        if selected:
            jobs = jobs.filter(**{f"{field}__in": selected})
    minimum = request.GET.get("salary_min", "")
    maximum = request.GET.get("salary_max", "")
    currency = request.GET.get("currency", "PKR")
    if minimum or maximum:
        if currency not in dict(Job.CURRENCY_CHOICES):
            return JsonResponse({"error": "Select a supported currency."}, status=400)
        try:
            lower = Decimal(minimum or "0")
            upper = Decimal(maximum or "999999999999.99")
            if not lower.is_finite() or not upper.is_finite() or lower < 0 or upper < lower or upper > Decimal("999999999999.99"):
                raise ValueError
        except (InvalidOperation, ValueError):
            return JsonResponse({"error": "Enter a valid salary range."}, status=400)
        jobs = jobs.filter(currency=currency, salary_amount__gte=lower, salary_amount__lte=upper)
    ordering = ("posted_on", "pk") if request.GET.get("sort") == "oldest" else ("-posted_on", "-pk")
    jobs = jobs.order_by(*ordering)
    page = Paginator(jobs, 8).get_page(request.GET.get("page"))
    return JsonResponse({
        "count": page.paginator.count,
        "page": page.number,
        "pages": page.paginator.num_pages,
        "page_size": page.paginator.per_page,
        "categories": [{"id": str(category.public_id), "name": category.name, "job_count": category.job_count} for category in JobCategory.objects.annotate(job_count=Count("job", filter=Q(job__is_active=True))).order_by("name")],
        "job_types": [value for value, _ in Job.JOB_TYPE],
        "workplaces": [{"value": value, "label": label} for value, label in Job._meta.get_field("workplace").choices],
        "experience_levels": [{"value": value, "label": label} for value, label in Job._meta.get_field("experience_level").choices],
        "currencies": [value for value, _ in Job.CURRENCY_CHOICES],
        "statistics": {
            "jobs": Job.objects.filter(is_active=True).count(),
            "companies": Job.objects.filter(is_active=True).values("company").distinct().count(),
            "candidates": UserProfile.objects.filter(role="candidate").count(),
            "categories": JobCategory.objects.count(),
        },
        "jobs": [job_card_data(job) for job in page],
    })

# Home page view: shows latest jobs and job categories
def home(request):
    jobs = Job.objects.filter(is_active=True).order_by('-posted_on')
    categories = JobCategory.objects.annotate(
        active_job_count=Count('job', filter=Q(job__is_active=True))
    )
    category_id = request.GET.get('category')
    location = request.GET.get('location')
    if category_id:
        try:
            category_id = uuid.UUID(category_id)
        except (ValueError, TypeError, AttributeError):
            from django.http import Http404
            raise Http404("Invalid category identifier.")
        jobs = jobs.filter(category__public_id=category_id)
    if location:
        jobs = jobs.filter(location__icontains=location)
    return render(request, 'jobs/home.html', {'jobs': jobs[:3], 'categories': categories})

# Job detail page: shows details for a specific job
def job_detail(request, job_id):
    job = get_object_or_404(Job, public_id=job_id)
    from .identifiers import authorize_legacy
    authorize_legacy(request, job, "job_detail")
    canonical = reverse("job_detail", args=[job.public_key])
    if request.path != canonical:
        return redirect(canonical, permanent=True)
    return render(request, 'jobs/job_detail.html', {
        'job': job,
        'company_description': listing_text(job.company_description),
        'company_html': render_html(job.company_description),
        'role_html': render_html(job.description),
        'requirements_html': render_requirements(job.requirements),
        'role_description': listing_text(job.description),
        'requirements': requirement_items(job.requirements),
    })

# Post a new job (recruiter only)
@login_required
def post_job(request):
    if getattr(getattr(request.user, "userprofile", None), "role", None) != "recruiter":
        raise PermissionDenied("Only recruiters can post jobs.")

    if request.method == 'POST':
        form = JobForm(request.POST)
        if form.is_valid():
            job = form.save(commit=False)
            job.employer = request.user
            job.save()
            messages.success(request, 'Job posted successfully!' if job.is_active else 'Job saved as inactive.')
            
            # Send email notification to recruiter
            send_notification_email(
                subject=f'Job Posted Successfully: {job.title}',
                to_email=request.user.email,
                template='jobs/emails/job_posted.html',
                context={
                    'recruiter': request.user,
                    'job': job,
                    'description': job.description,
                    'requirements': job.requirements,
                }
            )
            
            if not job.is_active:
                return redirect(f"{reverse('dashboard')}?tab=inactive#inactive-listings")
            return redirect('dashboard')
    else:
        form = JobForm()
    return render(request, 'jobs/post_job.html', {'form': form})

# Edit an existing job (recruiter only, must be owner)
@login_required
def edit_job(request, job_id):
    job = get_object_or_404(Job, public_id=job_id)
    try:
        user_profile = request.user.userprofile
        if user_profile.role != 'recruiter' or job.employer != request.user:
            raise PermissionDenied('You are not authorized to edit this job.')
    except UserProfile.DoesNotExist:  # type: ignore
        raise PermissionDenied('User profile not found. Please contact support.')
    
    if request.method == 'POST':
        form = JobForm(request.POST, instance=job)
        if form.is_valid():
            form.save()
            messages.success(request, 'Job updated successfully!')
            return redirect('job_detail', job_id=job.public_key)
    else:
        form = JobForm(instance=job)
    return render(request, 'jobs/edit_job.html', {'form': form, 'job': job})


@login_required
@require_POST
def set_job_active(request, job_id):
    if getattr(getattr(request.user, "userprofile", None), "role", None) != "recruiter":
        raise PermissionDenied("Only recruiters can change listing availability.")
    status = request.POST.get("active")
    if status not in {"true", "false"}:
        return JsonResponse({"error": "Choose whether the listing is active."}, status=400)
    active = status == "true"
    if not Job.objects.filter(public_id=job_id, employer=request.user).update(is_active=active):
        raise Http404("Listing unavailable.")
    message = "Listing activated." if active else "Listing made inactive."
    if hasattr(request, "workflow_path"):
        request.job_status_message = message
        return dashboard(request)
    messages.success(request, message)
    return redirect(f"{reverse('dashboard')}?tab={'inactive' if active else 'active'}")

# Delete a job (recruiter only, must be owner)
@login_required
def delete_job(request, job_id):
    job = get_object_or_404(Job, public_id=job_id)
    try:
        user_profile = request.user.userprofile
        if user_profile.role != 'recruiter' or job.employer != request.user:
            raise PermissionDenied('You are not authorized to delete this job.')
    except UserProfile.DoesNotExist:  # type: ignore
        raise PermissionDenied('User profile not found. Please contact support.')
    
    if request.method == 'POST':
        job.delete()
        messages.success(request, 'Job deleted successfully!')
        return redirect('dashboard')
    return render(request, 'jobs/job_detail.html', {'job': job})

# Apply for a job (candidate only)
@login_required
def apply_job(request, job_id):
    job = get_object_or_404(Job, public_id=job_id, is_active=True)
    
    # Check if user is a recruiter
    try:
        user_profile = request.user.userprofile
        if user_profile.role == 'recruiter':
            messages.error(request, 'Recruiters cannot apply for jobs.')
            return redirect('job_detail', job_id=job.public_key)
    except UserProfile.DoesNotExist:  # type: ignore
        messages.error(request, 'User profile not found. Please contact support.')
        return redirect('home')

    # Check if user has already applied
    if JobApplication.objects.filter(job=job, candidate_application__applicant=request.user).exists():
        return render(request, 'jobs/apply_job.html', {
            'job': job,
            'already_applied': True
        })

    try:
        if request.method == 'POST':
            # Process the candidate form
            candidate_form = CandidateApplicationForm(request.POST, request.FILES, user=request.user)
            if not candidate_form.is_valid():
                return JsonResponse({
                    'success': False,
                    'errors': candidate_form.errors,
                    'details': {
                        'candidate': {
                            'errors': candidate_form.errors
                        }
                    }
                }, status=400)

            with transaction.atomic():
                locked_job = Job.objects.select_for_update().filter(pk=job.pk, is_active=True).first()
                if locked_job is None:
                    return JsonResponse({"error": "This listing has closed."}, status=409)
                if JobApplication.objects.filter(job=locked_job, candidate_application__applicant=request.user).exists():
                    return JsonResponse({"error": "You have already applied for this role."}, status=409)
                candidate = candidate_form.save(commit=False)
                candidate.applicant = request.user
                candidate.save()
                JobApplication.objects.create(job=locked_job, candidate_application=candidate)

            # Notify candidate
            send_notification_email(
                subject=f'Application Submitted for {job.title}',
                to_email=request.user.email,
                template='jobs/emails/application_submitted.html',
                context={'user': request.user, 'job': job},
                background=True,
            )

            # Keep applicant information in the signed-in recruiter workflow.
            send_notification_email(
                subject=f'New Application for {job.title}',
                to_email=job.employer.email,
                template='jobs/emails/application_details.html',
                context={
                    'recruiter': job.employer,
                    'job': job,
                },
                background=True,
            )

            if hasattr(request, "workflow_path"):
                return JsonResponse({'success': True, 'message': 'Your application has been submitted successfully.'})
            return JsonResponse({'success': True, 'redirect_url': reverse('home')})

        else:
            # Initialize forms for GET request
            candidate_form = CandidateApplicationForm(user=request.user)

            return render(request, 'jobs/apply_job.html', {
                'job': job,
                'candidate_form': candidate_form,
                'already_applied': False
            })

    except Exception:
        return JsonResponse({
            'success': False,
            'errors': 'We could not complete your application. Check your applications before trying again.'
        }, status=500)

# Withdraw a job application (candidate only)
@login_required
def withdraw_application(request, application_id):
    application = get_object_or_404(JobApplication, public_id=application_id)
    try:
        user_profile = request.user.userprofile
        if user_profile.role != 'candidate' or application.candidate_application.applicant != request.user:
            raise PermissionDenied('You are not authorized to withdraw this application.')
    except UserProfile.DoesNotExist:  # type: ignore
        raise PermissionDenied('User profile not found. Please contact support.')
    
    if request.method == 'POST':
        candidate_app = application.candidate_application
        # Notify recruiter before deleting
        send_notification_email(
            subject=f'Application Withdrawn for {application.job.title}',
            to_email=application.job.employer.email,
            template='jobs/emails/application_withdrawn.html',
            context={'recruiter': application.job.employer, 'job': application.job, 'candidate': candidate_app},
            background=True
        )
        # Notify candidate as well
        send_notification_email(
            subject=f'You have withdrawn your application for {application.job.title}',
            to_email=candidate_app.applicant.email,
            template='jobs/emails/candidate_withdrawn.html',
            context={'candidate': candidate_app, 'job': application.job},
            background=True
        )
        application.delete()
        candidate_app.delete()
        if hasattr(request, "workflow_path"):
            request.job_status_message = 'Application withdrawn successfully!'
            return dashboard(request)
        messages.success(request, 'Application withdrawn successfully!')
        return redirect('dashboard')
    return redirect('dashboard')

# View a specific application (candidate only)
@login_required
def view_application(request, application_id):
    application = get_object_or_404(JobApplication, public_id=application_id)
    try:
        user_profile = request.user.userprofile
        if user_profile.role != 'candidate' or application.candidate_application.applicant != request.user:
            raise PermissionDenied('You are not authorized to view this application.')
    except UserProfile.DoesNotExist:  # type: ignore
        raise PermissionDenied('User profile not found. Please contact support.')
    
    return render(request, 'jobs/view_application.html', {'application': application})

# View application details (recruiter only, must be job owner)
@login_required
def view_application_details(request, application_id):
    application = get_object_or_404(JobApplication, public_id=application_id)
    try:
        user_profile = request.user.userprofile
        if user_profile.role != 'recruiter' or application.job.employer != request.user:
            raise PermissionDenied('You are not authorized to view this application.')
    except UserProfile.DoesNotExist:  # type: ignore
        raise PermissionDenied('User profile not found. Please contact support.')
    
    return render(request, 'jobs/view_application_details.html', {'application': application})

# User registration view
def register_user(request, form):
    with transaction.atomic():
        user = form.save()
        form.record_acceptance(user)
    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    send_notification_email(
        subject="Welcome to JobPortal",
        to_email=user.email,
        template="jobs/emails/welcome.html",
        context={"user": user},
    )


def register(request):
    if request.method == 'POST':
        form = CustomUserCreationForm(request.POST)
        if form.is_valid():
            register_user(request, form)
            messages.success(request, 'Registration successful!')
            return redirect('home')
        else:
            messages.error(request, 'Please correct the errors below.')
    else:
        form = CustomUserCreationForm()
    return render(request, 'jobs/register.html', {'form': form})

# User login view
def login_view(request):
    if request.method == 'POST':
        form = EmailAuthenticationForm(request.POST)
        if form.is_valid():
            user = form.cleaned_data['user']
            login(request, user)
            messages.success(request, 'Logged in successfully!')
            return redirect(login_destination(request))
        else:
            messages.error(request, 'Invalid email or password.')
    else:
        form = EmailAuthenticationForm()
    return render(request, 'jobs/login.html', {'form': form})

# Dashboard for recruiter/candidate
@login_required
def dashboard(request):
    try:
        user_profile = request.user.userprofile
        if user_profile.role == 'recruiter':
            jobs = Job.objects.filter(employer=request.user).order_by("-posted_on", "-pk")
            applications = JobApplication.objects.filter(job__employer=request.user).select_related('job', 'candidate_application')  # type: ignore
            return render(request, 'jobs/dashboard.html', {
                'jobs': jobs.filter(is_active=True),
                'inactive_jobs': jobs.filter(is_active=False),
                'applications': applications,
                'role': 'recruiter',
                'active_tab': 'inactive' if request.GET.get("tab") == "inactive" else 'active',
                'status_message': getattr(request, "job_status_message", ""),
            })
        else:
            applications = JobApplication.objects.filter(candidate_application__applicant=request.user).select_related('job', 'candidate_application')  # type: ignore
            return render(request, 'jobs/dashboard.html', {
                'applications': applications,
                'role': 'candidate',
                'status_message': getattr(request, "job_status_message", ""),
            })
    except UserProfile.DoesNotExist:  # type: ignore
        raise PermissionDenied('User profile not found. Please contact support.')

# Update application status (recruiter only)
@login_required
def update_application_status(request, application_id):
    application = get_object_or_404(JobApplication, public_id=application_id)
    try:
        user_profile = request.user.userprofile
        if user_profile.role != 'recruiter' or application.job.employer != request.user:
            raise PermissionDenied('You are not authorized to update this application.')
    except UserProfile.DoesNotExist:  # type: ignore
        raise PermissionDenied('User profile not found. Please contact support.')
    
    if request.method == 'POST':
        status = request.POST.get('status')
        if status in dict(JobApplication.STATUS_CHOICES):
            application.status = status
            application.save()
            messages.success(request, f'Application status updated to {status}.')
            # Notify candidate
            if status == 'Rejected':
                send_notification_email(
                    subject=f'Update on Your Application for {application.job.title}',
                    to_email=application.candidate_application.applicant.email,
                    template='jobs/emails/rejection_courtesy.html',
                    context={
                        'candidate': application.candidate_application,
                        'job': application.job,
                        'status': status
                    },
                    background=True,
                )
            else:
                send_notification_email(
                    subject=f'Application Status Updated for {application.job.title}',
                    to_email=application.candidate_application.applicant.email,
                    template='jobs/emails/status_changed.html',
                    context={
                        'candidate': application.candidate_application,
                        'job': application.job,
                        'status': status
                    },
                    background=True,
                )
            # Notify recruiter
            send_notification_email(
                subject=f'You updated an application status for {application.job.title}',
                to_email=application.job.employer.email,
                template='jobs/emails/recruiter_status_update.html',
                context={
                    'recruiter': application.job.employer,
                    'candidate': application.candidate_application,
                    'job': application.job,
                    'status': status
                },
                background=True,
            )
            if hasattr(request, "workflow_path"):
                result = render(request, 'jobs/view_application_details.html', {'application': application})
                return result
        elif hasattr(request, "workflow_path"):
            return JsonResponse({'error': 'Select a valid application status.'}, status=400)
        return redirect('dashboard')
    return redirect('dashboard')

# User profile view and update
@login_required
def profile(request):
    try:
        user_profile = request.user.userprofile
    except UserProfile.DoesNotExist:  # type: ignore
        raise PermissionDenied('User profile not found. Please contact support.')

    password_form = PasswordChangeForm(user=request.user)
    education_qs = EducationDetail.objects.filter(user=request.user)  # type: ignore
    work_qs = WorkExperience.objects.filter(user=request.user)  # type: ignore
    edu_extra_forms = 1 if not education_qs.exists() else 0
    ProfileEducationFormSet = modelformset_factory(EducationDetail, form=ProfileEducationForm, formset=PublicModelFormSet, extra=edu_extra_forms, can_delete=True)
    WorkFormSet = modelformset_factory(WorkExperience, form=ProfileWorkExperienceForm, formset=PublicModelFormSet, extra=0, can_delete=True)
    form = ProfileForm(instance=user_profile, user=request.user)
    education_formset = ProfileEducationFormSet(queryset=education_qs, prefix='education_formset')
    work_formset = WorkFormSet(queryset=work_qs, prefix='work_formset')

    if request.method == 'POST' and (request.headers.get('x-requested-with') == 'XMLHttpRequest' or 'update_profile' in request.POST):
        form = ProfileForm(request.POST, request.FILES, instance=user_profile, user=request.user)
        education_formset = ProfileEducationFormSet(request.POST, queryset=education_qs, prefix='education_formset')
        work_formset = WorkFormSet(request.POST, queryset=work_qs, prefix='work_formset')
        
        try:
            if form.is_valid() and education_formset.is_valid() and work_formset.is_valid():
                # Save profile
                form.save()
                
                # Save education details
                educations = education_formset.save(commit=False)
                for edu in educations:
                    edu.user = request.user
                    edu.save()
                for obj in education_formset.deleted_objects:
                    obj.delete()
                
                # Save work experience
                works = work_formset.save(commit=False)
                for work in works:
                    work.user = request.user
                    work.save()
                for obj in work_formset.deleted_objects:
                    obj.delete()
                
                if request.headers.get('x-requested-with') == 'XMLHttpRequest':
                    return JsonResponse({'success': True})
                else:
                    messages.success(request, 'Profile updated successfully!')
                    return redirect('profile')
            else:
                errors = {}
                if not form.is_valid():
                    errors['form'] = form.errors
                if not education_formset.is_valid():
                    errors['education_formset'] = education_formset.errors
                if not work_formset.is_valid():
                    errors['work_formset'] = work_formset.errors
                
                if request.headers.get('x-requested-with') == 'XMLHttpRequest':
                    return JsonResponse({'success': False, 'errors': errors}, status=400)
                messages.error(request, 'Please correct the errors below.')
        except Exception:
            if request.headers.get('x-requested-with') == 'XMLHttpRequest':
                return JsonResponse({'success': False, 'error': 'We could not save your profile.'}, status=500)
            messages.error(request, 'We could not save your profile.')
    elif request.method == 'POST' and 'change_password' in request.POST:
        password_form = PasswordChangeForm(user=request.user, data=request.POST)
        if password_form.is_valid():
            password_form.save()
            logout(request)
            messages.success(request, 'Password changed successfully! Please log in again.')
            return redirect('login')
        else:
            messages.error(request, 'Please correct the errors below.')
    
    return render(request, 'jobs/profile.html', {
        'form': form,
        'role': user_profile.role,
        'password_form': password_form,
        'education_formset': education_formset,
        'work_formset': work_formset,
        'user_profile': user_profile,
    })

# Check if user has already applied for a job (AJAX)
@login_required
def check_application(request, job_id):
    job = get_object_or_404(Job, public_id=job_id, is_active=True)
    has_applied = JobApplication.objects.filter(
        job=job,
        candidate_application__applicant=request.user,
    ).exists()
    
    return JsonResponse({
        'has_applied': has_applied,
        'job_id': str(job.public_id)
    })

# List and edit education details in profile
@login_required
def profile_education_list(request):
    qs = EducationDetail.objects.filter(user=request.user)  # type: ignore
    if request.method == 'POST':
        formset = ProfileEducationFormSet(request.POST, queryset=qs)
        if formset.is_valid():
            educations = formset.save(commit=False)
            # Set user for new entries
            for edu in educations:
                edu.user = request.user
                edu.save()
            # Delete removed entries
            for obj in formset.deleted_objects:
                obj.delete()
            return redirect(f"{reverse('profile')}?tab=education#education")
    else:
        formset = ProfileEducationFormSet(queryset=qs)
    return render(request, 'jobs/profile_education_settings.html', {'formset': formset})

# Add education detail to profile
@login_required
def profile_education_add(request):
    next_url = request.GET.get('next', '#education')
    if request.method == 'POST':
        form = ProfileEducationForm(request.POST)
        if form.is_valid():
            edu = form.save(commit=False)
            edu.user = request.user
            edu.save()
            return redirect(f"{reverse('profile')}?tab=education{next_url}")
        # Render as full page
        return render(request, 'jobs/profile_education_form_page.html', {'form': form})
    else:
        form = ProfileEducationForm()
        return render(request, 'jobs/profile_education_form_page.html', {'form': form})

# Edit education detail in profile
@login_required
def profile_education_edit(request, pk):
    next_url = request.GET.get('next', '#education')
    edu = get_object_or_404(EducationDetail, public_id=pk, user=request.user)
    if request.method == 'POST':
        form = ProfileEducationForm(request.POST, instance=edu)
        if form.is_valid():
            form.save()
            return redirect(f"{reverse('profile')}?tab=education{next_url}")
        return render(request, 'jobs/profile_education_form_page.html', {'form': form})
    else:
        form = ProfileEducationForm(instance=edu)
        return render(request, 'jobs/profile_education_form_page.html', {'form': form})

# Delete education detail from profile
@login_required
def profile_education_delete(request, pk):
    next_url = request.GET.get('next', '#education')
    edu = get_object_or_404(EducationDetail, public_id=pk, user=request.user)
    if request.method == 'POST':
        edu.delete()
        return redirect(f"{reverse('profile')}?tab=education{next_url}")
    return redirect(f"{reverse('profile')}?tab=education{next_url}")

# List work experiences in profile
@login_required
def profile_work_list(request):
    works = WorkExperience.objects.filter(user=request.user)  # type: ignore
    return render(request, 'jobs/profile_work_list_page.html', {'works': works})

# Add work experience to profile
@login_required
def profile_work_add(request):
    next_url = request.GET.get('next', '#work')
    if request.method == 'POST':
        form = ProfileWorkExperienceForm(request.POST)
        if form.is_valid():
            work = form.save(commit=False)
            work.user = request.user
            work.save()
            return redirect(f"{reverse('profile')}?tab=work{next_url}")
        return render(request, 'jobs/profile_work_form_page.html', {'form': form})
    else:
        form = ProfileWorkExperienceForm()
        return render(request, 'jobs/profile_work_form_page.html', {'form': form})

# Edit work experience in profile
@login_required
def profile_work_edit(request, pk):
    next_url = request.GET.get('next', '#work')
    work = get_object_or_404(WorkExperience, public_id=pk, user=request.user)
    if request.method == 'POST':
        form = ProfileWorkExperienceForm(request.POST, instance=work)
        if form.is_valid():
            work = form.save(commit=False)
            work.save()
            return redirect(f"{reverse('profile')}?tab=work{next_url}")
        return render(request, 'jobs/profile_work_form_page.html', {'form': form})
    else:
        form = ProfileWorkExperienceForm(instance=work)
        return render(request, 'jobs/profile_work_form_page.html', {'form': form})

# Delete work experience from profile
@login_required
def profile_work_delete(request, pk):
    next_url = request.GET.get('next', '#work')
    work = get_object_or_404(WorkExperience, public_id=pk, user=request.user)
    if request.method == 'POST':
        work.delete()
        return redirect(f"{reverse('profile')}?tab=work{next_url}")
    return redirect(f"{reverse('profile')}?tab=work{next_url}")

# Save work experience formset (AJAX)
@require_POST
@login_required
def save_work_experience(request):
    work_qs = WorkExperience.objects.filter(user=request.user)  # type: ignore
    WorkFormSet = modelformset_factory(WorkExperience, form=ProfileWorkExperienceForm, formset=PublicModelFormSet, extra=0, can_delete=True)
    formset = WorkFormSet(request.POST, queryset=work_qs)
    if formset.is_valid():
        works = formset.save(commit=False)
        for work in works:
            work.user = request.user
            work.save()
        for obj in formset.deleted_objects:
            obj.delete()
        return JsonResponse({'success': True})
    else:
        errors = formset.errors
        return JsonResponse({'success': False, 'errors': errors}, status=400)

# Utility: send notification email using a template
def send_notification_email(subject, to_email, template, context, background=False):
    if not settings.JOB_NOTIFICATIONS_ENABLED:
        return

    message = render_to_string(template, context)
    if background:
        notification_dispatcher.submit(queue_notification, subject, '', settings.DEFAULT_FROM_EMAIL,
                                       [to_email], html_message=message, fail_silently=False)
        return
    send_email_task.delay(
        subject,
        '',  # Plain text fallback (optional)
        settings.DEFAULT_FROM_EMAIL,
        [to_email],
        html_message=message,
        fail_silently=False,
    )

# Job list page with filters and pagination
def job_list(request):
    jobs = Job.objects.filter(is_active=True).order_by('-posted_on')
    category_id = request.GET.get('category')
    location = request.GET.get('location')
    job_type = request.GET.get('job_type')
    keyword = request.GET.get('keyword')

    if category_id:
        try:
            category_id = uuid.UUID(category_id)
        except (ValueError, TypeError, AttributeError):
            from django.http import Http404
            raise Http404("Invalid category identifier.")
        jobs = jobs.filter(category__public_id=category_id)
    if location:
        jobs = jobs.filter(location__icontains=location)
    if job_type:
        jobs = jobs.filter(job_type=job_type)
    if keyword:
        jobs = jobs.filter(
            Q(title__icontains=keyword) |
            Q(company__icontains=keyword) |
            Q(description__icontains=keyword)
        )

    categories = JobCategory.objects.all()
    paginator = Paginator(jobs, 8)
    page_number = request.GET.get('page')
    page_obj = paginator.get_page(page_number)
    return render(request, 'jobs/job_list.html', {
        'page_obj': page_obj,
        'jobs': page_obj.object_list,
        'categories': categories,
    })


@require_safe
def company_api(request, company_id):
    company = get_object_or_404(Company, public_id=company_id)
    return JsonResponse({
        "id": str(company.public_id), "name": company.name,
        "path": f"/companies/{company.public_key}/",
        "jobs": [{"id": str(job.public_id), "title": job.title, "path": reverse("job_detail", args=[job.public_key]), "location": job.location} for job in company.jobs.filter(is_active=True).order_by("-posted_on")[:50]],
    })
