from django.contrib import admin
from django.urls import path, include
from django.contrib.auth import views as auth_views
from jobs import views
from django.conf import settings
from django.conf.urls.static import static

# Main URL patterns for the project
urlpatterns = [
    # Django admin site
    path('admin/', admin.site.urls),

    # Include all app-specific URLs from jobs app
    path('', include('jobs.urls')),

    # User registration and authentication
    path('register/', views.register, name='register'),
    path('login/', auth_views.LoginView.as_view(template_name='jobs/login.html'), name='login'),
    path('logout/', auth_views.LogoutView.as_view(next_page='home'), name='logout'),

    # Password reset workflow
    path('password_reset/', auth_views.PasswordResetView.as_view(template_name='jobs/password_reset_form.html'), name='password_reset'),
    path('password_reset/done/', auth_views.PasswordResetDoneView.as_view(template_name='jobs/password_reset_done.html'), name='password_reset_done'),
    path('reset/<uidb64>/<token>/', auth_views.PasswordResetConfirmView.as_view(template_name='jobs/password_reset_confirm.html'), name='password_reset_confirm'),
    path('reset/done/', auth_views.PasswordResetCompleteView.as_view(template_name='jobs/password_reset_complete.html'), name='password_reset_complete'),
]
# Serve media files during development
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
