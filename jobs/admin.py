from django.contrib import admin
from .models import JobCategory, Job, CandidateApplication, EducationDetail, WorkExperience, JobApplication, UserProfile

# Admin customization for Job model: controls list display, filters, and search
class JobAdmin(admin.ModelAdmin):
    list_display = ('title', 'company', 'location', 'is_active', 'posted_on')
    list_filter = ('is_active', 'job_type', 'category', 'currency')
    search_fields = ('title', 'company', 'location', 'description', 'requirements')
    date_hierarchy = 'posted_on'

# Admin customization for JobApplication model
class JobApplicationAdmin(admin.ModelAdmin):
    list_display = ('job', 'candidate_application', 'status', 'applied_on')
    list_filter = ('status', 'job')
    search_fields = ('job__title', 'candidate_application__first_name', 'candidate_application__last_name')
    date_hierarchy = 'applied_on'

# Admin customization for UserProfile model
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ('user', 'role', 'phone')
    list_filter = ('role',)
    search_fields = ('user__username', 'user__email', 'user__first_name', 'user__last_name', 'phone')

# Admin customization for CandidateApplication model
class CandidateApplicationAdmin(admin.ModelAdmin):
    list_display = ('first_name', 'last_name', 'email', 'phone', 'applicant')
    search_fields = ('first_name', 'last_name', 'email', 'phone', 'applicant__username')
    list_filter = ('referral_source',)

# Admin customization for EducationDetail model
class EducationDetailAdmin(admin.ModelAdmin):
    list_display = ('user', 'university', 'degree', 'major', 'cgpa', 'graduation_year')
    search_fields = ('user__username', 'university', 'degree', 'major')
    list_filter = ('degree', 'major', 'graduation_year')

# Admin customization for WorkExperience model
class WorkExperienceAdmin(admin.ModelAdmin):
    list_display = ('user', 'company', 'position', 'location', 'start_date', 'end_date', 'currently_working')
    search_fields = ('user__username', 'company', 'position', 'location')
    list_filter = ('currently_working', 'company', 'position')

# Admin customization for JobCategory model
class JobCategoryAdmin(admin.ModelAdmin):
    list_display = ('name',)
    search_fields = ('name',)

# Register all models with their custom admin classes
admin.site.register(JobCategory, JobCategoryAdmin)
admin.site.register(Job, JobAdmin)
admin.site.register(CandidateApplication, CandidateApplicationAdmin)
admin.site.register(EducationDetail, EducationDetailAdmin)
admin.site.register(WorkExperience, WorkExperienceAdmin)
admin.site.register(JobApplication, JobApplicationAdmin)
admin.site.register(UserProfile, UserProfileAdmin)
