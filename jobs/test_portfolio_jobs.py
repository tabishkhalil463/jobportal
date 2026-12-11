from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from jobs.models import Job, JobCategory
from jobs.portfolio_jobs import CATALOG, PORTFOLIO_EMPLOYER


class PortfolioJobTests(TestCase):
    def test_catalog_coverage_and_repeat_safety(self):
        owner = get_user_model().objects.create_user(username="real-recruiter")
        category, _ = JobCategory.objects.get_or_create(name="Information Technology")
        original = Job.objects.create(
            employer=owner, title="Existing role", company="Existing company",
            category=category, location="Lahore, Pakistan",
            salary="100,000 / month", job_type="Full-time", description="Original content",
        )
        call_command("seed_portfolio_jobs", stdout=StringIO())
        jobs = Job.objects.filter(employer__username=PORTFOLIO_EMPLOYER)
        self.assertEqual(jobs.count(), 100)
        self.assertEqual(set(jobs.values_list("category__name", flat=True)), {row[0] for row in CATALOG})
        self.assertEqual(set(jobs.values_list("job_type", flat=True)), {value for value, _ in Job.JOB_TYPE})
        self.assertEqual(set(jobs.values_list("workplace", flat=True)), {"On-site", "Hybrid", "Remote"})
        self.assertEqual(set(jobs.values_list("experience_level", flat=True)), {"Entry", "Mid", "Senior"})
        self.assertEqual(set(jobs.values_list("currency", flat=True)), {"PKR", "USD"})
        self.assertEqual(jobs.values("location").distinct().count(), 8)
        before = list(jobs.order_by("pk").values_list("public_id", "posted_on"))
        for job in jobs:
            self.assertEqual(len(job.requirements.splitlines()), 8)
            self.assertGreater(len(job.company_description.split()), 100)
            self.assertGreater(len(job.description.split()), 130)
            self.assertGreater(job.salary_amount, 0)
            self.assertLessEqual(job.posted_on, timezone.now())
            if job.job_type == "Internship":
                self.assertEqual(job.experience_level, "Entry")
            if job.currency == "USD":
                self.assertEqual(job.workplace, "Remote")
        call_command("seed_portfolio_jobs", stdout=StringIO())
        self.assertEqual(jobs.count(), 100)
        self.assertEqual(before, list(jobs.order_by("pk").values_list("public_id", "posted_on")))
        original.refresh_from_db()
        self.assertEqual(original.description, "Original content")
        self.assertFalse(get_user_model().objects.get(username=PORTFOLIO_EMPLOYER).has_usable_password())
