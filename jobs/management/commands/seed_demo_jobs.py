from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from jobs.models import Job, JobCategory


def sample_job_terms(title):
    """Coherent illustrative data, not salary survey estimates."""
    level = "Senior" if title.startswith("Senior ") else "Mid" if title.startswith("Mid-Level ") else "Entry"
    role = title.removeprefix("Senior ").removeprefix("Mid-Level ").removeprefix("Junior ")
    bases = {
        "Django Developer": 110000, "React Developer": 100000,
        "Product Designer": 95000, "Marketing Specialist": 70000,
        "Financial Analyst": 90000, "Support Specialist": 55000,
        "HR Coordinator": 65000, "Project Engineer": 95000,
        "Healthcare Coordinator": 65000, "Learning Specialist": 70000,
        "QA Engineer": 90000, "Data Analyst": 100000,
    }
    amount = bases.get(role, 80000) * {"Entry": 1, "Mid": 2, "Senior": 3.5}[level]
    amount = int(round(amount / 5000) * 5000)
    experience = {"Entry": "0–2", "Mid": "3–5", "Senior": "6+"}[level]
    workplace = "On-site" if role in {"Healthcare Coordinator", "Project Engineer"} else "Remote" if role == "Support Specialist" else "Hybrid"
    return {
        "job_type": "Full-time", "experience_level": level, "workplace": workplace,
        "salary": f"{amount:,} / month", "salary_amount": amount, "currency": "PKR",
        "requirements": f"{experience} years of relevant experience, role-specific skills, clear communication, and collaborative problem solving. This is a fictional vacancy.",
    }


class Command(BaseCommand):
    help = "Create fictional public job listings for local or portfolio demos."

    def add_arguments(self, parser):
        parser.add_argument("--target", type=int, default=50, help="Target total active listings, including existing jobs.")

        parser.add_argument("--refresh-existing", action="store_true", help="Correct employment and salary data on this command's fictional listings only.")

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

        if options["refresh_existing"]:
            updated = 0
            for job in Job.objects.filter(employer=employer):
                terms = sample_job_terms(job.title)
                for field, value in terms.items():
                    setattr(job, field, value)
                job.save(update_fields=list(terms))
                updated += 1
            self.stdout.write(f"Corrected {updated} fictional listings.")

        target = options["target"]
        if not 1 <= target <= 500:
            raise CommandError("Target must be between 1 and 500.")
        listings = [
            ("Django Developer", "Information Technology", "Build reliable Django APIs and improve backend performance."),
            ("React Developer", "Information Technology", "Build accessible React interfaces and reusable components."),
            ("Product Designer", "Design", "Design intuitive product experiences and test interactive prototypes."),
            ("Marketing Specialist", "Marketing", "Plan campaigns, analyze engagement, and improve content strategy."),
            ("Financial Analyst", "Finance", "Prepare financial reports and support budgeting decisions."),
            ("Support Specialist", "Customer Service", "Help customers resolve issues and improve support documentation."),
            ("HR Coordinator", "Human Resources", "Coordinate recruitment, onboarding, and employee operations."),
            ("Project Engineer", "Engineering", "Coordinate engineering projects and maintain quality standards."),
            ("Healthcare Coordinator", "Healthcare", "Coordinate patient services and support care teams."),
            ("Learning Specialist", "Education", "Develop learning materials and support training programs."),
            ("QA Engineer", "Information Technology", "Test web applications and improve automated quality checks."),
            ("Data Analyst", "Information Technology", "Turn operational data into clear reports and practical insights."),
        ]
        locations = ["Lahore, Pakistan", "Karachi, Pakistan", "Islamabad, Pakistan", "Rawalpindi, Pakistan", "Faisalabad, Pakistan"]
        needed = max(0, target - Job.objects.filter(is_active=True).count())
        created_count = 0
        index = 0
        while created_count < needed:
            title, category_name, description = listings[index % len(listings)]
            prefix = ["Junior", "Mid-Level", "Senior"][(index // 3) % 3]
            title = f"{prefix} {title}"
            company = ["Talent Studio", "Digital Works", "Career Labs", "People Hub"][index % 4]
            if index >= 36:
                company += f" Division {index // 36 + 1}"
            category, _ = JobCategory.objects.get_or_create(name=category_name)
            _, created = Job.objects.get_or_create(
                employer=employer, title=title, company=company,
                defaults={
                    "location": locations[index % len(locations)], "category": category,
                    **sample_job_terms(title),
                    "description": f"{description} Work with a collaborative team to deliver high-quality results and improve everyday processes. This is a fictional listing for demonstration purposes.",
                },
            )
            created_count += created
            index += 1
        self.stdout.write(self.style.SUCCESS(f"Created {created_count} sample jobs. Active total: {Job.objects.filter(is_active=True).count()}."))
