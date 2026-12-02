from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from jobs.models import Job, JobCategory


class Command(BaseCommand):
    help = "Create fictional public job listings for local or portfolio demos."

    @transaction.atomic
    def handle(self, *args, **options):
        employer, created = get_user_model().objects.get_or_create(
            username="jobportal_demo_employer",
            defaults={
                "email": "recruiter@example.test",
                "password": make_password(None),
            },
        )
        if created:
            employer.userprofile.role = "recruiter"
            employer.userprofile.save(update_fields=["role"])
        elif employer.email != "recruiter@example.test" or employer.has_usable_password():
            raise CommandError("The reserved demo username belongs to another account.")

        listings = [
            ("Junior Django Developer", "Information Technology", "Lahore, Pakistan", "120000"),
            ("Product Designer", "Design", "Karachi, Pakistan", "150000"),
            ("Customer Support Specialist", "Customer Service", "Islamabad, Pakistan", "95000"),
        ]
        created_count = 0
        for title, category_name, location, salary in listings:
            category, _ = JobCategory.objects.get_or_create(name=category_name)
            _, created = Job.objects.get_or_create(
                employer=employer,
                title=title,
                defaults={
                    "company": "Example Hiring Studio",
                    "location": location,
                    "category": category,
                    "salary": salary,
                    "currency": "PKR",
                    "job_type": "Full-time",
                    "description": "This fictional position demonstrates how job listings appear.",
                    "requirements": "Sample requirement: communicate clearly and collaborate with a team.",
                },
            )
            created_count += created

        self.stdout.write(self.style.SUCCESS(f"Created {created_count} demo job(s)."))
