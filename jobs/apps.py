from django.apps import AppConfig

# AppConfig for the jobs app, sets app name and default auto field
class JobsConfig(AppConfig):
    name = 'jobs'
    default_auto_field = 'django.db.models.BigAutoField'
