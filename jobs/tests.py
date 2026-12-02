from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import Client, TestCase, override_settings
from django.urls import reverse

from .models import Job, JobCategory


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
