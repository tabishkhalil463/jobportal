from html import unescape
import re

from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.contrib.auth import login, authenticate, update_session_auth_hash, logout
from django.contrib import messages
from .models import Job, JobApplication, JobCategory, UserProfile, CandidateApplication, EducationDetail, WorkExperience
from .forms import JobForm, CandidateApplicationForm, EducationDetailFormSet, WorkExperienceFormSet, CustomUserCreationForm, ProfileForm, EmailAuthenticationForm, ProfileEducationForm, ProfileWorkExperienceForm, ProfileEducationFormSet
from django.db import transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.core.exceptions import PermissionDenied, ValidationError
from django.urls import reverse
from django.contrib.auth.forms import PasswordChangeForm
from django.core.mail import send_mail
from django.template.loader import render_to_string
from django.conf import settings
from django.forms import modelformset_factory
from django.views.decorators.http import require_POST
from django.views.decorators.http import require_safe
from django.views.decorators.cache import never_cache
from django.utils.html import strip_tags
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.csrf import csrf_exempt
from django.core.paginator import Paginator
from django.db.models import Count, Q
from jobs.tasks import send_email_task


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
    destination = request.POST.get("next", "")
    if not destination.startswith("/") or not url_has_allowed_host_and_scheme(destination, allowed_hosts=set()):
        destination = reverse("dashboard")
    return JsonResponse({"redirect": destination})


@require_POST
@never_cache
def account_register_api(request):
    form = CustomUserCreationForm(request.POST)
    if not form.is_valid():
        return JsonResponse({"errors": dict(form.errors)}, status=400)

    register_user(request, form)
    return JsonResponse({"redirect": reverse("dashboard")}, status=201)


@require_safe
@never_cache
def portal_viewer_api(request):
    role = getattr(getattr(request.user, "userprofile", None), "role", None)
    return JsonResponse({
        "authenticated": request.user.is_authenticated,
        "recruiter": role == "recruiter",
    })


@require_safe
@never_cache
def job_detail_api(request, job_id):
    job = get_object_or_404(Job.objects.select_related("category"), pk=job_id)
    role = getattr(getattr(request.user, "userprofile", None), "role", None)
    can_manage = role == "recruiter" and request.user.pk == job.employer_id
    if not job.is_active and not can_manage:
        return JsonResponse({"detail": "Job not found."}, status=404)

    def description_text(value):
        with_breaks = re.sub(r"</(?:p|div|li|h[1-6])\s*>|<br\s*/?>", "\n", value, flags=re.I)
        return unescape(strip_tags(with_breaks)).strip()

    return JsonResponse({
        "id": job.pk,
        "title": job.title,
        "company": job.company,
        "location": job.location,
        "type": job.job_type,
        "salary": f"{job.currency} {job.salary}",
        "category": job.category.name,
        "description": description_text(job.description),
        "requirements": description_text(job.requirements),
        "posted_on": job.posted_on.date().isoformat(),
        "can_manage": can_manage,
        "can_apply": job.is_active and role == "candidate",
    })


@require_safe
def public_jobs_api(request):
    jobs = Job.objects.filter(is_active=True).order_by("-posted_on", "-pk")
    keyword = request.GET.get("keyword", "").strip()[:120]
    location = request.GET.get("location", "").strip()[:100]
    category = request.GET.get("category", "")
    job_type = request.GET.get("job_type", "")
    if keyword:
        jobs = jobs.filter(
            Q(title__icontains=keyword)
            | Q(company__icontains=keyword)
            | Q(description__icontains=keyword)
        )
    if location:
        jobs = jobs.filter(location__icontains=location)
    if re.fullmatch(r"[1-9]\d{0,18}", category) and int(category) <= 2**63 - 1:
        jobs = jobs.filter(category_id=category)
    if job_type in dict(Job.JOB_TYPE):
        jobs = jobs.filter(job_type=job_type)
    page = Paginator(jobs, 12).get_page(request.GET.get("page"))
    return JsonResponse({
        "count": page.paginator.count,
        "page": page.number,
        "pages": page.paginator.num_pages,
        "categories": list(JobCategory.objects.order_by("name").values("id", "name")),
        "job_types": [value for value, _ in Job.JOB_TYPE],
        "jobs": [
            {
                "id": job.pk,
                "title": job.title,
                "company": job.company,
                "location": job.location,
                "type": job.job_type,
                "salary": f"{job.currency} {job.salary}",
                "summary": " ".join(unescape(strip_tags(job.description)).split())[:360],
                "posted_on": job.posted_on.date().isoformat(),
                "path": reverse("job_detail", args=[job.pk]),
            }
            for job in page
        ],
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
        jobs = jobs.filter(category_id=category_id)
    if location:
        jobs = jobs.filter(location__icontains=location)
    return render(request, 'jobs/home.html', {'jobs': jobs[:3], 'categories': categories})

# Job detail page: shows details for a specific job
def job_detail(request, job_id):
    job = get_object_or_404(Job, pk=job_id)
    return render(request, 'jobs/job_detail.html', {'job': job})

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
            messages.success(request, 'Job posted successfully!')
            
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
            
            return redirect('dashboard')
    else:
        form = JobForm()
    return render(request, 'jobs/post_job.html', {'form': form})

# Edit an existing job (recruiter only, must be owner)
@login_required
def edit_job(request, job_id):
    job = get_object_or_404(Job, pk=job_id)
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
            return redirect('job_detail', job_id=job.id)
    else:
        form = JobForm(instance=job)
    return render(request, 'jobs/edit_job.html', {'form': form, 'job': job})

# Delete a job (recruiter only, must be owner)
@login_required
def delete_job(request, job_id):
    job = get_object_or_404(Job, pk=job_id)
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
    job = get_object_or_404(Job, id=job_id)
    
    # Check if user is a recruiter
    try:
        user_profile = request.user.userprofile
        if user_profile.role == 'recruiter':
            messages.error(request, 'Recruiters cannot apply for jobs.')
            return redirect('job_detail', job_id=job.id)
    except UserProfile.DoesNotExist:  # type: ignore
        messages.error(request, 'User profile not found. Please contact support.')
        return redirect('home')

    # Check if user has already applied
    try:
        existing_application = JobApplication.objects.get(  # type: ignore
            job=job,
            candidate_application__applicant=request.user
        )
        return render(request, 'jobs/apply_job.html', {
            'job': job,
            'already_applied': True
        })
    except JobApplication.DoesNotExist:  # type: ignore
        pass

    try:
        if request.method == 'POST':
            # Process the candidate form
            candidate_form = CandidateApplicationForm(request.POST, request.FILES, user=request.user)
            if not candidate_form.is_valid():
                print(candidate_form.errors)  # For server log
                return JsonResponse({
                    'success': False,
                    'errors': candidate_form.errors,
                    'details': {
                        'candidate': {
                            'errors': candidate_form.errors
                        }
                    }
                }, status=400)

            # Process the education formset
            education_formset = EducationDetailFormSet(request.POST, prefix='education')
            if not education_formset.is_valid():
                return JsonResponse({
                    'success': False,
                    'errors': 'Invalid education data.',
                    'details': {
                        'education': [{'errors': form.errors} for form in education_formset]
                    }
                }, status=400)

            # Process the work experience formset
            work_formset = WorkExperienceFormSet(request.POST, prefix='work')
            if not work_formset.is_valid():
                return JsonResponse({
                    'success': False,
                    'errors': 'Invalid work experience data.',
                    'details': {
                        'work': [{'errors': form.errors} for form in work_formset]
                    }
                }, status=400)

            # Save the candidate form
            candidate = candidate_form.save(commit=False)
            if not request.user.pk:
                request.user.save()
            candidate.applicant = request.user
            candidate.save()

            # Save the education formset (handles add, update, delete)
            education_formset.instance = candidate
            education_formset.save()

            # Save the work experience formset (handles add, update, delete)
            work_formset.instance = candidate
            work_formset.save()

            # Create the application
            application = JobApplication.objects.create(  # type: ignore
                job=job,
                candidate_application=candidate,
                status='Applied'
            )

            # Notify candidate
            send_notification_email(
                subject=f'Application Submitted for {job.title}',
                to_email=request.user.email,
                template='jobs/emails/application_submitted.html',
                context={'user': request.user, 'job': job}
            )

            # Notify recruiter with detailed application information
            send_notification_email(
                subject=f'New Application for {job.title}',
                to_email=job.employer.email,
                template='jobs/emails/application_details.html',
                context={
                    'recruiter': job.employer,
                    'job': job,
                    'candidate': candidate
                }
            )

            return JsonResponse({
                'success': True,
                'redirect_url': reverse('home')
            })

        else:
            # Initialize forms for GET request
            candidate_form = CandidateApplicationForm(user=request.user)
            education_formset = EducationDetailFormSet(prefix='education')
            work_formset = WorkExperienceFormSet(prefix='work')

            return render(request, 'jobs/apply_job.html', {
                'job': job,
                'candidate_form': candidate_form,
                'education_formset': education_formset,
                'work_formset': work_formset,
                'already_applied': False
            })

    except Exception as e:
        print("Error in apply_job:", str(e))
        return JsonResponse({
            'success': False,
            'errors': str(e)
        }, status=500)

# Withdraw a job application (candidate only)
@login_required
def withdraw_application(request, application_id):
    application = get_object_or_404(JobApplication, pk=application_id)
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
            context={'recruiter': application.job.employer, 'job': application.job, 'candidate': candidate_app}
        )
        # Notify candidate as well
        send_notification_email(
            subject=f'You have withdrawn your application for {application.job.title}',
            to_email=candidate_app.applicant.email,
            template='jobs/emails/candidate_withdrawn.html',
            context={'candidate': candidate_app, 'job': application.job}
        )
        application.delete()
        candidate_app.delete()
        messages.success(request, 'Application withdrawn successfully!')
        return redirect('dashboard')
    return redirect('dashboard')

# View a specific application (candidate only)
@login_required
def view_application(request, application_id):
    application = get_object_or_404(JobApplication, pk=application_id)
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
    application = get_object_or_404(JobApplication, pk=application_id)
    try:
        user_profile = request.user.userprofile
        if user_profile.role != 'recruiter' or application.job.employer != request.user:
            raise PermissionDenied('You are not authorized to view this application.')
    except UserProfile.DoesNotExist:  # type: ignore
        raise PermissionDenied('User profile not found. Please contact support.')
    
    return render(request, 'jobs/view_application_details.html', {'application': application})

# User registration view
def register_user(request, form):
    user = form.save()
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
            return redirect('home')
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
            jobs = Job.objects.filter(employer=request.user, is_active=True)  # type: ignore
            applications = JobApplication.objects.filter(job__employer=request.user).select_related('job', 'candidate_application')  # type: ignore
            return render(request, 'jobs/dashboard.html', {
                'jobs': jobs,
                'applications': applications,
                'role': 'recruiter'
            })
        else:
            applications = JobApplication.objects.filter(candidate_application__applicant=request.user).select_related('job', 'candidate_application')  # type: ignore
            return render(request, 'jobs/dashboard.html', {
                'applications': applications,
                'role': 'candidate'
            })
    except UserProfile.DoesNotExist:  # type: ignore
        raise PermissionDenied('User profile not found. Please contact support.')

# Update application status (recruiter only)
@login_required
def update_application_status(request, application_id):
    application = get_object_or_404(JobApplication, pk=application_id)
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
                    }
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
                    }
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
                }
            )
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
    ProfileEducationFormSet = modelformset_factory(EducationDetail, form=ProfileEducationForm, extra=edu_extra_forms, can_delete=True)

    if request.method == 'POST' and (request.headers.get('x-requested-with') == 'XMLHttpRequest' or 'update_profile' in request.POST):
        form = ProfileForm(request.POST, request.FILES, instance=user_profile, user=request.user)
        education_formset = ProfileEducationFormSet(request.POST, queryset=education_qs, prefix='education_formset')
        work_formset = modelformset_factory(WorkExperience, form=ProfileWorkExperienceForm, extra=0, can_delete=True)(request.POST, queryset=work_qs, prefix='work_formset')
        
        try:
            if form.is_valid() and education_formset.is_valid() and work_formset.is_valid():
                # Handle resume removal
                if 'remove_resume' in request.POST and user_profile.resume:
                    user_profile.resume.delete()
                    user_profile.resume = None
                    user_profile.save()
                
                # Save profile
                profile = form.save()
                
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
        except Exception as e:
            if request.headers.get('x-requested-with') == 'XMLHttpRequest':
                return JsonResponse({'success': False, 'error': str(e)}, status=500)
            messages.error(request, f'An error occurred: {str(e)}')
    elif request.method == 'POST' and 'change_password' in request.POST:
        password_form = PasswordChangeForm(user=request.user, data=request.POST)
        if password_form.is_valid():
            password_form.save()
            logout(request)
            messages.success(request, 'Password changed successfully! Please log in again.')
            return redirect('login')
        else:
            messages.error(request, 'Please correct the errors below.')
    else:
        form = ProfileForm(instance=user_profile, user=request.user)
        education_formset = ProfileEducationFormSet(queryset=education_qs, prefix='education_formset')
        work_formset = modelformset_factory(WorkExperience, form=ProfileWorkExperienceForm, extra=0, can_delete=True)(queryset=work_qs, prefix='work_formset')
    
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
    job = get_object_or_404(Job, id=job_id)
    has_applied = CandidateApplication.objects.filter(  # type: ignore
        job=job,
        applicant=request.user
    ).exists()
    
    return JsonResponse({
        'has_applied': has_applied,
        'job_id': job.id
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
    edu = get_object_or_404(EducationDetail, pk=pk, user=request.user)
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
    edu = get_object_or_404(EducationDetail, pk=pk, user=request.user)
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
            work.skills = ', '.join(form.cleaned_data.get('skills', []))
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
    work = get_object_or_404(WorkExperience, pk=pk, user=request.user)
    if request.method == 'POST':
        form = ProfileWorkExperienceForm(request.POST, instance=work)
        if form.is_valid():
            work = form.save(commit=False)
            work.skills = ', '.join(form.cleaned_data.get('skills', []))
            work.save()
            return redirect(f"{reverse('profile')}?tab=work{next_url}")
        return render(request, 'jobs/profile_work_form_page.html', {'form': form})
    else:
        initial = {'skills': [s.strip() for s in (work.skills or '').split(',') if s.strip()]}
        form = ProfileWorkExperienceForm(instance=work, initial=initial)
        return render(request, 'jobs/profile_work_form_page.html', {'form': form})

# Delete work experience from profile
@login_required
def profile_work_delete(request, pk):
    next_url = request.GET.get('next', '#work')
    work = get_object_or_404(WorkExperience, pk=pk, user=request.user)
    if request.method == 'POST':
        work.delete()
        return redirect(f"{reverse('profile')}?tab=work{next_url}")
    return redirect(f"{reverse('profile')}?tab=work{next_url}")

# Save work experience formset (AJAX)
@require_POST
@login_required
def save_work_experience(request):
    work_qs = WorkExperience.objects.filter(user=request.user)  # type: ignore
    WorkFormSet = modelformset_factory(WorkExperience, form=ProfileWorkExperienceForm, extra=0, can_delete=True)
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
def send_notification_email(subject, to_email, template, context):
    if not settings.JOB_NOTIFICATIONS_ENABLED:
        return

    message = render_to_string(template, context)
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
        jobs = jobs.filter(category_id=category_id)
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
    paginator = Paginator(jobs, 10)
    page_number = request.GET.get('page')
    page_obj = paginator.get_page(page_number)
    return render(request, 'jobs/job_list.html', {
        'page_obj': page_obj,
        'jobs': page_obj.object_list,
        'categories': categories,
    })
