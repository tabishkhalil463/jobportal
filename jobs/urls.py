from django.urls import path, register_converter
from .contact import contact_api
from .profile_settings import profile_settings_api
from .profile_photos import profile_photo_api
from . import views
from . import workflow_api

from .identifiers import JobKeyConverter, legacy_redirect
from .models import Job, JobApplication, EducationDetail, WorkExperience
from functools import partial

register_converter(JobKeyConverter, "jobkey")

# URL patterns for the jobs app
urlpatterns = [
    path("api/v1/profile/photo/", profile_photo_api, name="profile_photo_api"),
    path("api/v1/profile/settings/", profile_settings_api, name="profile_settings_api"),
    path("api/v1/contact/", contact_api, name="contact_api"),
    path("api/v1/companies/<jobkey:company_id>/", views.company_api, name="company_api"),
    path('api/v1/saved-jobs/', views.saved_jobs_api, name='saved_jobs_api'),
    path('api/v1/workflow/<path:route>/', workflow_api.workflow_api, name='workflow_api'),
    path('api/v1/applications/<int:application_id>/document/<str:field>/', partial(legacy_redirect, model=JobApplication, route="application_document", parameter="application_id"), name='legacy_application_document'),
    path('api/v1/applications/<uuid:application_id>/document/<str:field>/', workflow_api.open_application_document, name='application_document'),
    path('api/v1/jobs/', views.public_jobs_api, name='public_jobs_api'),
    path('api/v1/jobs/<int:job_id>/', partial(legacy_redirect, model=Job, route="job_detail_api", parameter="job_id"), name='legacy_job_detail_api'),
    path('api/v1/jobs/<jobkey:job_id>/', views.job_detail_api, name='job_detail_api'),
    path('api/v1/viewer/', views.portal_viewer_api, name='portal_viewer_api'),
    path('api/v1/auth/csrf/', views.account_csrf_api, name='account_csrf_api'),
    path('api/v1/auth/login/', views.account_login_api, name='account_login_api'),
    path('api/v1/auth/register/', views.account_register_api, name='account_register_api'),
    path('api/v1/auth/legal-acceptance/', views.legal_acceptance_api, name='legal_acceptance_api'),
    path('privacy-policy/', views.legal_document, {"key": "privacy"}, name='privacy_policy'),
    path('terms-and-conditions/', views.legal_document, {"key": "terms"}, name='terms_and_conditions'),
    # Home and job detail pages
    path('', views.home, name='home'),
    path('job/<int:job_id>/', partial(legacy_redirect, model=Job, route="job_detail", parameter="job_id"), name='legacy_job_detail'),
    path('job/<jobkey:job_id>/', views.job_detail, name='job_detail'),

    # Job posting and management (recruiter)
    path('post/', views.post_job, name='post_job'),
    path('job/<int:job_id>/edit/', partial(legacy_redirect, model=Job, route="edit_job", parameter="job_id"), name='legacy_edit_job'),
    path('job/<jobkey:job_id>/edit/', views.edit_job, name='edit_job'),
    path('job/<jobkey:job_id>/status/', views.set_job_active, name='set_job_active'),
    path('job/<int:job_id>/delete/', partial(legacy_redirect, model=Job, route="delete_job", parameter="job_id"), name='legacy_delete_job'),
    path('job/<jobkey:job_id>/delete/', views.delete_job, name='delete_job'),

    # Job application (candidate)
    path('apply/<int:job_id>/', partial(legacy_redirect, model=Job, route="apply_job", parameter="job_id"), name='legacy_apply_job'),
    path('apply/<jobkey:job_id>/', views.apply_job, name='apply_job'),
    path('application/<int:application_id>/withdraw/', partial(legacy_redirect, model=JobApplication, route="withdraw_application", parameter="application_id"), name='legacy_withdraw_application'),
    path('application/<uuid:application_id>/withdraw/', views.withdraw_application, name='withdraw_application'),
    path('application/<int:application_id>/', partial(legacy_redirect, model=JobApplication, route="view_application", parameter="application_id"), name='legacy_view_application'),
    path('application/<uuid:application_id>/', views.view_application, name='view_application'),
    path('application/<int:application_id>/details/', partial(legacy_redirect, model=JobApplication, route="view_application_details", parameter="application_id"), name='legacy_view_application_details'),
    path('application/<uuid:application_id>/details/', views.view_application_details, name='view_application_details'),

    # User authentication and dashboard
    path('register/', views.register, name='register'),
    path('login/', views.login_view, name='login'),
    path('dashboard/', views.dashboard, name='dashboard'),
    path('application/<int:application_id>/status/', partial(legacy_redirect, model=JobApplication, route="update_application_status", parameter="application_id"), name='legacy_update_application_status'),
    path('application/<uuid:application_id>/status/', views.update_application_status, name='update_application_status'),
    path('profile/', views.profile, name='profile'),

    # AJAX: check if user has applied for a job
    path('job/<int:job_id>/apply/', partial(legacy_redirect, model=Job, route="apply_job", parameter="job_id"), name='legacy_apply_job'),
    path('job/<jobkey:job_id>/apply/', views.apply_job, name='apply_job'),
    path('job/<int:job_id>/apply/check_application/', partial(legacy_redirect, model=Job, route="check_application", parameter="job_id"), name='legacy_check_application'),
    path('job/<jobkey:job_id>/apply/check_application/', views.check_application, name='check_application'),

    # Profile Education CRUD
    path('profile/education/', views.profile_education_list, name='profile_education_list'),
    path('profile/education/add/', views.profile_education_add, name='profile_education_add'),
    path('profile/education/<int:pk>/edit/', partial(legacy_redirect, model=EducationDetail, route="profile_education_edit", parameter="pk"), name='legacy_profile_education_edit'),
    path('profile/education/<uuid:pk>/edit/', views.profile_education_edit, name='profile_education_edit'),
    path('profile/education/<int:pk>/delete/', partial(legacy_redirect, model=EducationDetail, route="profile_education_delete", parameter="pk"), name='legacy_profile_education_delete'),
    path('profile/education/<uuid:pk>/delete/', views.profile_education_delete, name='profile_education_delete'),

    # Profile Work Experience CRUD
    path('profile/work/', views.profile_work_list, name='profile_work_list'),
    path('profile/work/add/', views.profile_work_add, name='profile_work_add'),
    path('profile/work/<int:pk>/edit/', partial(legacy_redirect, model=WorkExperience, route="profile_work_edit", parameter="pk"), name='legacy_profile_work_edit'),
    path('profile/work/<uuid:pk>/edit/', views.profile_work_edit, name='profile_work_edit'),
    path('profile/work/<int:pk>/delete/', partial(legacy_redirect, model=WorkExperience, route="profile_work_delete", parameter="pk"), name='legacy_profile_work_delete'),
    path('profile/work/<uuid:pk>/delete/', views.profile_work_delete, name='profile_work_delete'),

    # Job list page
    path('jobs/', views.job_list, name='job_list'),
]
