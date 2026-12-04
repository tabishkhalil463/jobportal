from unittest.mock import patch
from tempfile import TemporaryDirectory

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase, override_settings
from django.urls import reverse

from .models import Job, JobApplication, JobCategory, WorkExperience


class HiringWorkflowTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.candidate = users.create_user(username="candidate")
        cls.recruiter = users.create_user(username="recruiter", email="recruiter@example.test")
        cls.other_recruiter = users.create_user(username="other-recruiter")
        for recruiter in (cls.recruiter, cls.other_recruiter):
            recruiter.userprofile.role = "recruiter"
            recruiter.userprofile.save(update_fields=["role"])
        cls.category = JobCategory.objects.create(name="Technology")
        cls.job_data = {
            "title": "Django Developer",
            "company": "Example Hiring Studio",
            "location": "Lahore, Punjab, Pakistan",
            "category": cls.category.pk,
            "salary": "120000",
            "currency": "PKR",
            "description": "Maintain a Django application.",
            "requirements": "Experience with Python.",
            "job_type": "Full-time",
        }
        cls.job = Job.objects.create(
            employer=cls.recruiter,
            **{**cls.job_data, "category": cls.category},
        )

    def test_saved_jobs_are_private_idempotent_and_removable(self):
        endpoint = reverse("saved_jobs_api")
        self.assertEqual(self.client.get(endpoint).status_code, 401)
        self.client.force_login(self.candidate)
        payload = {"job_id": self.job.pk, "saved": "true"}
        self.assertEqual(self.client.post(endpoint, payload).status_code, 200)
        self.client.post(endpoint, payload)
        self.assertEqual(self.client.get(endpoint).json()["ids"], [self.job.pk])
        other = Client()
        other.force_login(self.other_recruiter)
        self.assertEqual(other.get(endpoint).json()["ids"], [])
        self.client.post(endpoint, {**payload, "saved": "false"})
        self.assertEqual(self.client.get(endpoint).json()["ids"], [])
        self.assertEqual(self.client.post(endpoint, {**payload, "saved": "invalid"}).status_code, 400)
        protected = Client(enforce_csrf_checks=True)
        protected.force_login(self.candidate)
        self.assertEqual(protected.post(endpoint, payload).status_code, 403)

    def test_home_applies_filters_before_limiting_results(self):
        other_category = JobCategory.objects.create(name="Design")
        for index in range(4):
            Job.objects.create(
                employer=self.recruiter,
                **{
                    **self.job_data,
                    "title": f"Designer {index}",
                    "category": other_category,
                    "location": "Karachi",
                },
            )
        for filters in (
            {"category": self.category.pk},
            {"location": "lahore"},
            {"category": self.category.pk, "location": "lahore"},
        ):
            with self.subTest(filters=filters):
                response = self.client.get(reverse("home"), filters)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(list(response.context["jobs"]), [self.job])
        self.assertEqual(len(self.client.get(reverse("home")).context["jobs"]), 3)

    def test_public_jobs_api_filters_active_listings(self):
        Job.objects.create(
            employer=self.recruiter,
            is_active=False,
            **{**self.job_data, "title": "Django Draft", "category": self.category},
        )
        url = reverse("public_jobs_api")
        result = self.client.get(url, {"keyword": "Django", "location": "Lahore"})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["count"], 1)
        self.assertEqual([job["id"] for job in result.json()["jobs"]], [self.job.pk])
        self.assertEqual(self.client.post(url).status_code, 405)

    def test_directory_multi_select_and_ordering(self):
        other = JobCategory.objects.create(name="Design")
        contract = Job.objects.create(
            employer=self.recruiter,
            **{**self.job_data, "title": "Contract role", "category": other, "job_type": "Contract"},
        )
        url = reverse("public_jobs_api")
        result = self.client.get(url, {
            "category": [self.category.pk, other.pk],
            "job_type": ["Full-time", "Contract"], "sort": "oldest",
        }).json()
        self.assertEqual([job["id"] for job in result["jobs"]], [self.job.pk, contract.pk])
        result = self.client.get(url, {"category": other.pk, "job_type": "Contract", "days": "1"}).json()
        self.assertEqual([job["id"] for job in result["jobs"]], [contract.pk])

    def test_job_detail_api_limits_closed_listings_to_owner(self):
        self.job.is_active = False
        self.job.save(update_fields=["is_active"])
        url = reverse("job_detail_api", args=[self.job.pk])
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.force_login(self.other_recruiter)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.force_login(self.recruiter)
        result = self.client.get(url)
        self.assertEqual(result.status_code, 200)
        self.assertTrue(result.json()["can_manage"])
        self.assertFalse(result.json()["can_apply"])

    def test_login_api_requires_csrf_and_rejects_an_external_redirect(self):
        self.recruiter.set_password("A-demo-password-513!")
        self.recruiter.save(update_fields=["password"])
        browser = Client(enforce_csrf_checks=True)
        url = reverse("account_login_api")
        credentials = {
            "email": self.recruiter.email,
            "password": "A-demo-password-513!",
            "next": "//example.test/",
        }
        self.assertEqual(browser.post(url, credentials).status_code, 403)
        token = browser.get(reverse("account_csrf_api")).json()["csrf_token"]
        result = browser.post(url, credentials, HTTP_X_CSRFTOKEN=token)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["redirect"], reverse("dashboard"))
        self.assertTrue(browser.get(reverse("portal_viewer_api")).json()["recruiter"])

    @override_settings(JOB_NOTIFICATIONS_ENABLED=False)
    def test_registration_api_creates_an_authenticated_candidate_session(self):
        browser = Client(enforce_csrf_checks=True)
        token = browser.get(reverse("account_csrf_api")).json()["csrf_token"]
        result = browser.post(
            reverse("account_register_api"),
            {
                "first_name": "Demo",
                "last_name": "Applicant",
                "email": "new-applicant@example.test",
                "password1": "A-demo-password-751!",
                "password2": "A-demo-password-751!",
                "role": "candidate",
            },
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(result.status_code, 201)
        self.assertEqual(result.json()["redirect"], reverse("dashboard"))
        self.assertEqual(
            browser.get(reverse("portal_viewer_api")).json(),
            {"authenticated": True, "recruiter": False},
        )

    def test_signed_out_job_post_redirects_to_login(self):
        post_url = reverse("post_job")
        self.assertRedirects(self.client.get(post_url), f"{reverse('login')}?next={post_url}")

    def test_candidate_cannot_open_or_submit_job_post(self):
        self.client.force_login(self.candidate)
        url = reverse("post_job")
        self.assertEqual(self.client.get(url).status_code, 403)
        self.assertEqual(self.client.post(url, self.job_data).status_code, 403)
        self.assertEqual(Job.objects.count(), 1)

    def test_recruiter_cannot_edit_or_delete_another_recruiters_job(self):
        self.client.force_login(self.other_recruiter)
        for route in ("edit_job", "delete_job"):
            with self.subTest(route=route):
                url = reverse(route, args=[self.job.pk])
                self.assertEqual(self.client.post(url, self.job_data).status_code, 403)
        self.assertTrue(Job.objects.filter(pk=self.job.pk, employer=self.recruiter).exists())

    @override_settings(JOB_NOTIFICATIONS_ENABLED=False)
    @patch("jobs.views.send_email_task.delay")
    def test_recruiter_can_post_without_email_or_redis(self, enqueue_email):
        self.client.force_login(self.recruiter)
        response = self.client.post(
            reverse("post_job"), {**self.job_data, "title": "Backend Engineer"}
        )
        self.assertRedirects(response, reverse("dashboard"))
        self.assertTrue(
            Job.objects.filter(title="Backend Engineer", employer=self.recruiter).exists()
        )
        enqueue_email.assert_not_called()

    @override_settings(JOB_NOTIFICATIONS_ENABLED=False)
    def test_react_workflow_uses_django_permissions_and_transactions(self):
        api = "/api/v1/workflow"
        apply_url = f"{api}/job/{self.job.pk}/apply/"
        self.assertEqual(self.client.get(apply_url).status_code, 401)
        self.client.force_login(self.candidate)
        self.assertEqual(self.client.get(f"{api}/post/").status_code, 403)
        schema = self.client.get(apply_url).json()["forms"][0]
        self.assertIn("resume", [field["name"] for field in schema["fields"]])
        self.assertEqual([group["prefix"] for group in schema["formsets"]], ["education", "work"])
        with TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            submitted = self.client.post(apply_url, {
                "first_name": "Test", "last_name": "Candidate", "email": "candidate@example.test",
                "phone": "03001234567", "country": "Pakistan", "province": "Punjab", "city": "Lahore",
                "skills": ["Django"], "resume": SimpleUploadedFile("resume.pdf", b"%PDF-test"),
                "education-TOTAL_FORMS": "1", "education-INITIAL_FORMS": "0",
                "education-0-university": "Other", "education-0-other_university": "Sample University",
                "education-0-degree": "BS", "education-0-major": "Computer Science",
                "education-0-cgpa": "3.5", "education-0-graduation_year": "2025-05-01",
                "work-TOTAL_FORMS": "1", "work-INITIAL_FORMS": "0",
                "work-0-position": "Developer", "work-0-company": "Example Studio",
                "work-0-currently_working": "on", "work-0-start_date": "2025-06-01",
            })
            self.assertTrue(submitted.json().get("success"), submitted.content)
            application = JobApplication.objects.get(job=self.job, candidate_application__applicant=self.candidate)
            self.assertEqual(application.candidate_application.education_details.get().university, "Sample University")
            self.assertEqual(application.candidate_application.work_experiences.get().position, "Developer")
            document = reverse("application_document", args=[application.pk, "resume"])
            download = self.client.get(document)
            self.assertEqual(download.status_code, 200)
            self.assertEqual(b"".join(download.streaming_content), b"%PDF-test")
            self.assertEqual(self.client.get(f"/media/{application.candidate_application.resume.name}").status_code, 404)
            self.assertIn("already applied", self.client.get(apply_url).json()["description"])
            self.client.force_login(self.other_recruiter)
            self.assertEqual(self.client.get(document).status_code, 403)
            self.assertEqual(self.client.get(f"{api}/application/{application.pk}/details/").status_code, 403)
            self.client.force_login(self.recruiter)
            download = self.client.get(document)
            self.assertEqual(download.status_code, 200)
            self.assertEqual(b"".join(download.streaming_content), b"%PDF-test")
            result = self.client.post(f"{api}/application/{application.pk}/status/", {"status": "Shortlisted"})
            self.assertEqual(result.json()["redirect"], "/dashboard/")
            application.refresh_from_db()
            self.assertEqual(application.status, "Shortlisted")
            self.client.force_login(self.candidate)
            self.assertEqual(self.client.post(f"{api}/application/{application.pk}/withdraw/").json()["redirect"], "/dashboard/")
            self.assertFalse(JobApplication.objects.filter(pk=application.pk).exists())

    @override_settings(JOB_NOTIFICATIONS_ENABLED=False)
    def test_react_recruiter_listing_management(self):
        self.client.force_login(self.recruiter)
        api = "/api/v1/workflow"
        result = self.client.post(f"{api}/post/", {**self.job_data, "title": "New role"})
        self.assertEqual(result.json()["redirect"], "/dashboard/")
        job = Job.objects.get(title="New role", employer=self.recruiter)
        edit = f"{api}/job/{job.pk}/edit/"
        self.assertEqual(self.client.get(edit).json()["title"], "Edit job")
        result = self.client.post(edit, {**self.job_data, "title": "Updated role"})
        self.assertEqual(result.json()["redirect"], f"/job/{job.pk}/")
        job.refresh_from_db()
        self.assertEqual(job.title, "Updated role")
        self.assertEqual(self.client.post(f"{api}/job/{job.pk}/delete/").json()["redirect"], "/dashboard/")
        self.assertFalse(Job.objects.filter(pk=job.pk).exists())

    def test_react_profile_edit_serializes_fields_and_saves_experience(self):
        self.client.force_login(self.candidate)
        api = "/api/v1/workflow"
        profile = self.client.get(f"{api}/profile/")
        self.assertEqual(profile.status_code, 200)
        self.assertEqual([form["title"] for form in profile.json()["forms"]], ["Personal information", "Change password"])
        result = self.client.post(f"{api}/profile/work/add/", {
            "position": "Developer", "company": "Example Studio", "location": "Lahore",
            "start_date": "2025-01-01", "currently_working": "on",
        })
        self.assertIn("redirect", result.json())
        experience = WorkExperience.objects.get(user=self.candidate)
        self.assertEqual(experience.location, "Lahore")
        self.assertEqual(self.client.get(f"{api}/profile/work/{experience.pk}/edit/").status_code, 200)
        self.client.force_login(self.other_recruiter)
        self.assertEqual(self.client.get(f"{api}/profile/work/{experience.pk}/edit/").status_code, 404)

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        PORTAL_PUBLIC_ORIGIN="https://jobs.example.test",
    )
    def test_react_password_reset_uses_django_token_and_public_origin(self):
        self.recruiter.set_password("Old-demo-password-513!")
        self.recruiter.save(update_fields=["password"])
        api = "/api/v1/workflow"
        result = self.client.post(f"{api}/password_reset/", {"email": self.recruiter.email})
        self.assertEqual(result.json()["redirect"], "/password_reset/done/")
        reset_url = next(line.strip() for line in mail.outbox[0].body.splitlines()
                         if line.startswith("https://jobs.example.test/reset/"))
        token_route = reset_url.removeprefix("https://jobs.example.test")
        clean_route = self.client.get(f"{api}{token_route}").json()["redirect"]
        self.assertTrue(clean_route.endswith("/set-password/"))
        self.assertEqual(self.client.get(f"{api}{clean_route}").json()["title"], "Set a new password")
        result = self.client.post(f"{api}{clean_route}", {
            "new_password1": "New-demo-password-639!", "new_password2": "New-demo-password-639!",
        })
        self.assertEqual(result.json()["redirect"], "/reset/done/")
        self.recruiter.refresh_from_db()
        self.assertTrue(self.recruiter.check_password("New-demo-password-639!"))
