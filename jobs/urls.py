from django.urls import path
from . import views
from . import workflow_api

# URL patterns for the jobs app
urlpatterns = [
    path('api/v1/saved-jobs/', views.saved_jobs_api, name='saved_jobs_api'),
    path('api/v1/workflow/<path:route>/', workflow_api.workflow_api, name='workflow_api'),
    path('api/v1/applications/<int:application_id>/document/<str:field>/', workflow_api.open_application_document, name='application_document'),
    path('api/v1/jobs/', views.public_jobs_api, name='public_jobs_api'),
    path('api/v1/jobs/<int:job_id>/', views.job_detail_api, name='job_detail_api'),
    path('api/v1/viewer/', views.portal_viewer_api, name='portal_viewer_api'),
    path('api/v1/auth/csrf/', views.account_csrf_api, name='account_csrf_api'),
    path('api/v1/auth/login/', views.account_login_api, name='account_login_api'),
    path('api/v1/auth/register/', views.account_register_api, name='account_register_api'),
    # Home and job detail pages
    path('', views.home, name='home'),
    path('job/<int:job_id>/', views.job_detail, name='job_detail'),

    # Job posting and management (recruiter)
    path('post/', views.post_job, name='post_job'),
    path('job/<int:job_id>/edit/', views.edit_job, name='edit_job'),
    path('job/<int:job_id>/delete/', views.delete_job, name='delete_job'),

    # Job application (candidate)
    path('apply/<int:job_id>/', views.apply_job, name='apply_job'),
    path('application/<int:application_id>/withdraw/', views.withdraw_application, name='withdraw_application'),
    path('application/<int:application_id>/', views.view_application, name='view_application'),
    path('application/<int:application_id>/details/', views.view_application_details, name='view_application_details'),

    # User authentication and dashboard
    path('register/', views.register, name='register'),
    path('login/', views.login_view, name='login'),
    path('dashboard/', views.dashboard, name='dashboard'),
    path('application/<int:application_id>/status/', views.update_application_status, name='update_application_status'),
    path('profile/', views.profile, name='profile'),

    # AJAX: check if user has applied for a job
    path('job/<int:job_id>/apply/', views.apply_job, name='apply_job'),
    path('job/<int:job_id>/apply/check_application/', views.check_application, name='check_application'),

    # Profile Education CRUD
    path('profile/education/', views.profile_education_list, name='profile_education_list'),
    path('profile/education/add/', views.profile_education_add, name='profile_education_add'),
    path('profile/education/<int:pk>/edit/', views.profile_education_edit, name='profile_education_edit'),
    path('profile/education/<int:pk>/delete/', views.profile_education_delete, name='profile_education_delete'),

    # Profile Work Experience CRUD
    path('profile/work/', views.profile_work_list, name='profile_work_list'),
    path('profile/work/add/', views.profile_work_add, name='profile_work_add'),
    path('profile/work/<int:pk>/edit/', views.profile_work_edit, name='profile_work_edit'),
    path('profile/work/<int:pk>/delete/', views.profile_work_delete, name='profile_work_delete'),

    # Job list page
    path('jobs/', views.job_list, name='job_list'),
]
