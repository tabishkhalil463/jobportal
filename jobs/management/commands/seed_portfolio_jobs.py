import os
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from jobs.models import Job, JobCategory
from jobs.portfolio_jobs import PORTFOLIO_EMPLOYER, portfolio_listings


class Command(BaseCommand):
    help = "Create 100 realistic fictional portfolio jobs across 39 categories; never changes recruiter-owned listings."

    def add_arguments(self, parser):
        parser.add_argument("--if-enabled", action="store_true", help="Only seed when SEED_PORTFOLIO_JOBS=true.")

    @transaction.atomic
    def handle(self, *args, **options):
        if options["if_enabled"] and os.getenv("SEED_PORTFOLIO_JOBS", "false").lower() != "true":
            self.stdout.write("Portfolio seeding disabled.")
            return
        employer, created = get_user_model().objects.get_or_create(
            username=PORTFOLIO_EMPLOYER, defaults={"email": "portfolio-employer@example.test"},
        )
        if created:
            employer.set_unusable_password()
            employer.save(update_fields=["password"])
            employer.userprofile.role = "recruiter"
            employer.userprofile.save(update_fields=["role"])
        elif employer.has_usable_password() or employer.email != "portfolio-employer@example.test":
            raise CommandError("The reserved portfolio account belongs to another user.")
        # Serialize repeat runs without requiring a schema change or a global job lock.
        get_user_model().objects.select_for_update().get(pk=employer.pk)
        created_count = 0
        for entry in portfolio_listings():
            category, _ = JobCategory.objects.get_or_create(name=entry.pop("category_name"))
            age_days = entry.pop("age_days")
            title, company = entry.pop("title"), entry.pop("company")
            job, new = Job.objects.get_or_create(
                employer=employer, title=title, company=company, defaults={**entry, "category": category},
            )
            if new:
                Job.objects.filter(pk=job.pk).update(posted_on=timezone.now() - timedelta(days=age_days))
                created_count += 1
        self.stdout.write(self.style.SUCCESS(f"Created {created_count} portfolio jobs. Repeated runs do not duplicate or reset existing listings."))
