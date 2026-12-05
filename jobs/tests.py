from unittest.mock import patch
from tempfile import TemporaryDirectory
from io import BytesIO, StringIO
from phonenumbers import SUPPORTED_REGIONS
from PIL import Image

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.management import call_command
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase, TransactionTestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from .legal import CURRENT_VERSIONS, DOCUMENTS
from .models import CandidateApplication, Job, JobApplication, JobCategory, LegalAcceptance, SavedJob, WorkExperience


class HiringWorkflowTests(TestCase):
    def test_job_rich_text_sanitization_and_salary_derivation(self):
        from .forms import JobForm
        data = {**self.job_data, "salary": "150,000 / month",
                "description": '<h2 onclick="bad()">Role</h2><p class="align-center"><strong>Build</strong><script>alert(1)</script><a href="javascript:bad()">unsafe</a></p>',
                "requirements": "<ul><li>Python</li><li>SQL</li></ul>"}
        form = JobForm(data)
        self.assertTrue(form.is_valid(), form.errors)
        self.assertEqual(form.instance.salary_amount, 150000)
        clean = form.cleaned_data["description"]
        self.assertIn("<h2>Role</h2>", clean)
        self.assertIn('class="align-center"', clean)
        self.assertNotIn("onclick", clean)
        self.assertNotIn("script", clean)
        self.assertNotIn("javascript", clean)
        empty = JobForm({**data, "description": "<p><br></p>"})
        self.assertFalse(empty.is_valid())
        self.assertIn("description", empty.errors)
        too_long = JobForm({**data, "requirements": "<p>" + "x" * 20001 + "</p>"})
        self.assertFalse(too_long.is_valid())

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
            "category": str(cls.category.public_id),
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

    def test_public_ids_are_stable_unique_and_internal_keys_remain_integers(self):
        import uuid
        from django.core.exceptions import ValidationError
        public_id = self.job.public_id
        self.assertEqual(public_id.version, 4)
        self.assertIsInstance(self.job.pk, int)
        slug = self.job.slug
        self.job.title = "Renamed Django role"
        self.job.save()
        self.job.refresh_from_db()
        self.assertEqual(self.job.public_id, public_id)
        self.assertEqual(self.job.slug, slug)
        self.job.public_id = uuid.uuid4()
        with self.assertRaises(ValidationError):
            self.job.save()
        with self.assertRaises(ValidationError):
            Job.objects.filter(pk=self.job.pk).update(public_id=uuid.uuid4())

    def test_public_payload_and_company_routes_do_not_expose_primary_keys(self):
        import uuid
        data = self.client.get(reverse("public_jobs_api")).json()
        job = data["jobs"][0]
        self.assertEqual(uuid.UUID(job["id"]), self.job.public_id)
        self.assertIn(self.job.public_key, job["path"])
        self.assertIn(str(self.category.public_id), [category["id"] for category in data["categories"]])
        company = self.job.company_record
        result = self.client.get(reverse("company_api", args=[company.public_key])).json()
        self.assertEqual(result["id"], str(company.public_id))
        self.assertEqual(result["jobs"][0]["path"], job["path"])
        self.assertEqual(self.client.get(reverse("public_jobs_api"), {"category": self.category.pk}).status_code, 400)

    def test_legacy_links_redirect_but_private_resources_still_require_ownership(self):
        expected = reverse("job_detail", args=[self.job.public_key])
        self.assertEqual(self.client.get(f"/job/{self.job.pk}/")["Location"], expected)
        self.assertEqual(self.client.get(f"/job/{self.job.pk}/").status_code, 301)
        self.client.force_login(self.other_recruiter)
        self.assertEqual(self.client.get(f"/job/{self.job.pk}/edit/").status_code, 403)
        self.assertEqual(self.client.post(reverse("edit_job", args=[self.job.public_key]), self.job_data).status_code, 403)
        self.client.force_login(self.recruiter)
        self.assertEqual(self.client.get(f"/job/{self.job.pk}/edit/")["Location"], expected + "edit/")
        self.assertEqual(self.client.post(f"/job/{self.job.pk}/edit/", self.job_data).status_code, 410)

    def test_public_profile_formsets_reject_another_users_uuid(self):
        from django.forms import modelformset_factory
        from .forms import PublicModelFormSet
        own = WorkExperience.objects.create(user=self.candidate, position="Developer")
        other = WorkExperience.objects.create(user=self.other_recruiter, position="Private")
        factory = modelformset_factory(WorkExperience, fields=["position"], extra=0, formset=PublicModelFormSet)
        data = {"form-TOTAL_FORMS":"1", "form-INITIAL_FORMS":"1", "form-0-id":str(other.public_id), "form-0-position":"Tampered"}
        formset = factory(data, queryset=WorkExperience.objects.filter(user=self.candidate))
        self.assertFalse(formset.is_valid())
        data["form-0-id"] = str(own.public_id)
        self.assertTrue(factory(data, queryset=WorkExperience.objects.filter(user=self.candidate)).is_valid())
        self.client.force_login(self.candidate)
        result = self.client.get("/api/v1/workflow/profile/").json()
        work = result["forms"][0]["formsets"][1]["forms"][0]
        self.assertEqual(next(field["value"] for field in work["fields"] if field["name"].endswith("-id")), str(own.public_id))

    def test_saved_jobs_are_private_idempotent_and_removable(self):
        endpoint = reverse("saved_jobs_api")
        self.assertEqual(self.client.get(endpoint).status_code, 401)
        self.client.force_login(self.candidate)
        payload = {"job_id": str(self.job.public_id), "saved": "true"}
        self.assertEqual(self.client.post(endpoint, payload).status_code, 200)
        self.client.post(endpoint, payload)
        self.assertEqual(self.client.get(endpoint).json()["ids"], [str(self.job.public_id)])
        directory_card = next(job for job in self.client.get(reverse("public_jobs_api")).json()["jobs"]
                              if job["id"] == str(self.job.public_id))
        self.assertEqual(self.client.get(endpoint, {"include": "jobs"}).json()["jobs"], [directory_card])
        other = Client()
        other.force_login(self.other_recruiter)
        self.assertEqual(other.get(endpoint).json()["ids"], [])
        self.assertEqual(other.get(endpoint, {"include": "jobs"}).json()["jobs"], [])
        self.job.is_active = False
        self.job.save(update_fields=["is_active"])
        closed_card = self.client.get(endpoint, {"include": "jobs"}).json()["jobs"][0]
        self.assertIsNone(closed_card["path"])
        self.assertNotIn("summary", closed_card)
        self.client.post(endpoint, {**payload, "saved": "false"})
        self.assertEqual(self.client.get(endpoint).json()["ids"], [])
        self.assertEqual(self.client.post(endpoint, {**payload, "saved": "invalid"}).status_code, 400)
        protected = Client(enforce_csrf_checks=True)
        protected.force_login(self.candidate)
        self.assertEqual(protected.post(endpoint, payload).status_code, 403)

    def test_saved_jobs_pagination_and_sorting(self):
        saved = [self.job]
        saved.extend(Job.objects.create(
            employer=self.recruiter, **{**self.job_data, "category": self.category, "title": f"Saved role {index}"},
        ) for index in range(16))
        for job in saved:
            SavedJob.objects.create(user=self.candidate, job=job)

        self.client.force_login(self.candidate)
        endpoint = reverse("saved_jobs_api")
        for number, expected in ((1, saved[:8]), (2, saved[8:16]), (3, saved[16:])):
            result = self.client.get(endpoint, {"include": "jobs", "sort": "oldest", "page": number}).json()
            self.assertEqual((result["count"], result["page"], result["pages"]), (17, number, 3))
            self.assertEqual([job["id"] for job in result["jobs"]], [str(job.public_id) for job in expected])

        recent = self.client.get(endpoint, {"include": "jobs"}).json()
        self.assertEqual([job["id"] for job in recent["jobs"]], [str(job.public_id) for job in saved[::-1][:8]])
        self.client.post(endpoint, {"job_id": str(saved[-1].public_id), "saved": "false"})
        last = self.client.get(endpoint, {"include": "jobs", "page": 3}).json()
        self.assertEqual((last["count"], last["page"], last["pages"], len(last["jobs"])), (16, 2, 2, 8))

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
            {"category": str(self.category.public_id)},
            {"location": "lahore"},
            {"category": str(self.category.public_id), "location": "lahore"},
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
        self.assertEqual([job["id"] for job in result.json()["jobs"]], [str(self.job.public_id)])
        self.assertEqual(self.client.post(url).status_code, 405)

    def test_directory_multi_select_and_ordering(self):
        other = JobCategory.objects.create(name="Design")
        contract = Job.objects.create(
            employer=self.recruiter,
            **{**self.job_data, "title": "Contract role", "category": other, "job_type": "Contract"},
        )
        url = reverse("public_jobs_api")
        result = self.client.get(url, {
            "category": [str(self.category.public_id), str(other.public_id)],
            "job_type": ["Full-time", "Contract"], "sort": "oldest",
        }).json()
        self.assertEqual([job["id"] for job in result["jobs"]], [str(self.job.public_id), str(contract.public_id)])
        result = self.client.get(url, {"category": str(other.public_id), "job_type": "Contract", "days": "1"}).json()
        self.assertEqual([job["id"] for job in result["jobs"]], [str(contract.public_id)])

    def test_job_detail_api_limits_closed_listings_to_owner(self):
        self.job.is_active = False
        self.job.save(update_fields=["is_active"])
        url = reverse("job_detail_api", args=[str(self.job.public_id)])
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.force_login(self.other_recruiter)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.force_login(self.recruiter)
        result = self.client.get(url)
        self.assertEqual(result.status_code, 200)
        self.assertTrue(result.json()["can_manage"])
        self.assertFalse(result.json()["can_apply"])

    def test_job_detail_exposes_company_summary_and_requirement_items(self):
        self.job.company_description = "<p>Builds tools &amp; reports for local teams.</p>"
        self.job.description = "<p>Build data pipelines.</p><p>Review results with operations.</p>"
        self.job.requirements = "<ul><li>Python</li><li>SQL &amp; relational databases</li></ul>\n• Clear communication"
        self.job.workplace = "Hybrid"
        self.job.experience_level = "Mid"
        self.job.department = "Analytics"
        self.job.save()
        detail = self.client.get(reverse("job_detail_api", args=[self.job.public_key])).json()
        self.assertEqual(detail["company_description"], "Builds tools & reports for local teams.")
        self.assertEqual(detail["description"], "Build data pipelines.\n\nReview results with operations.")
        self.assertEqual(detail["requirement_items"], ["Python", "SQL & relational databases", "Clear communication"])
        self.assertEqual(detail["workplace"], "Hybrid")
        self.assertEqual(detail["experience_level"], "Mid level")
        self.assertEqual(detail["department"], "Analytics")
        self.assertEqual(detail["location"], self.job.location)

    def test_demo_refresh_updates_only_demo_text_and_preserves_listing_identity(self):
        output = StringIO()
        call_command("seed_demo_jobs", target=Job.objects.filter(is_active=True).count() + 1, stdout=output)
        demo = Job.objects.get(employer__username="jobportal_demo_employer")
        original = (demo.public_key, demo.salary, demo.posted_on)
        self.assertTrue(demo.company_description)
        Job.objects.filter(pk=demo.pk).update(description="Old demo description", requirements="Old demo requirements")
        call_command("seed_demo_jobs", refresh_details=True, target=0, stdout=output)
        demo.refresh_from_db()
        self.job.refresh_from_db()
        self.assertEqual((demo.public_key, demo.salary, demo.posted_on), original)
        self.assertNotEqual(demo.description, "Old demo description")
        self.assertEqual(len(demo.requirements.splitlines()), 7)
        self.assertGreaterEqual(len(demo.company_description.split()), 85)
        self.assertGreaterEqual(len(demo.description.split()), 80)
        self.assertEqual(demo.department, "Platform Engineering")
        self.assertEqual(self.job.description, self.job_data["description"])
        self.assertEqual(self.job.requirements, self.job_data["requirements"])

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
        invalid = browser.post(url, {**credentials, "email": "invalid", "password": ""}, HTTP_X_CSRFTOKEN=token)
        self.assertEqual(invalid.status_code, 400)
        self.assertTrue({"email", "password"}.issubset(invalid.json()["errors"]))
        wrong_password = browser.post(url, {**credentials, "password": "wrong"}, HTTP_X_CSRFTOKEN=token)
        self.assertEqual(wrong_password.status_code, 400)
        self.assertIn("__all__", wrong_password.json()["errors"])
        self.assertFalse(browser.get(reverse("portal_viewer_api")).json()["authenticated"])
        result = browser.post(url, credentials, HTTP_X_CSRFTOKEN=token)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["redirect"], reverse("home"))
        self.assertTrue(browser.get(reverse("portal_viewer_api")).json()["recruiter"])
        token = browser.get(reverse("account_csrf_api")).json()["csrf_token"]
        for destination in ("", "/profile/"):
            result = browser.post(url, {**credentials, "next": destination}, HTTP_X_CSRFTOKEN=token)
            self.assertEqual(result.json()["redirect"], destination or reverse("home"))
            token = browser.get(reverse("account_csrf_api")).json()["csrf_token"]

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
                "legal_acceptance": "on",
                **CURRENT_VERSIONS,
            },
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(result.status_code, 201)
        self.assertEqual(result.json()["redirect"], reverse("home"))
        self.assertEqual(
            browser.get(reverse("portal_viewer_api")).json(),
            {"authenticated": True, "recruiter": False, "legal_renewal_requested": False},
        )
        acceptance = LegalAcceptance.objects.get(user__email="new-applicant@example.test")
        for field, version in CURRENT_VERSIONS.items():
            self.assertEqual(getattr(acceptance, field), version)
        self.assertTrue(timezone.is_aware(acceptance.terms_accepted_at))
        self.assertEqual(acceptance.terms_accepted_at, acceptance.privacy_acknowledged_at)

    @override_settings(JOB_NOTIFICATIONS_ENABLED=False)
    def test_registration_rejects_missing_false_and_outdated_acceptance(self):
        payload = {
            "first_name": "Demo", "last_name": "Recruiter", "email": "new-recruiter@example.test",
            "password1": "A-demo-password-752!", "password2": "A-demo-password-752!",
            "role": "recruiter", **CURRENT_VERSIONS,
        }
        route = reverse("account_register_api")
        for value in (None, "false", "0", "arbitrary"):
            with self.subTest(value=value):
                data = payload if value is None else {**payload, "legal_acceptance": value}
                response = self.client.post(route, data)
                self.assertEqual(response.status_code, 400)
                self.assertIn("legal_acceptance", response.json()["errors"])
        outdated = self.client.post(route, {**payload, "legal_acceptance": "on", "terms_version": "old"})
        self.assertEqual(outdated.status_code, 400)
        self.assertIn("__all__", outdated.json()["errors"])
        legacy = self.client.post(reverse("register"), payload)
        self.assertContains(legacy, "acknowledge the Privacy Policy to continue")
        self.assertFalse(get_user_model().objects.filter(email=payload["email"]).exists())
        self.assertFalse(LegalAcceptance.objects.exists())
        accepted = self.client.post(reverse("register"), {**payload, "legal_acceptance": "on"})
        self.assertRedirects(accepted, reverse("home"), fetch_redirect_response=False)
        self.assertTrue(LegalAcceptance.objects.filter(user__email=payload["email"], user__userprofile__role="recruiter").exists())

    def test_direct_registration_validates_account_fields_and_passwords(self):
        route = reverse("account_register_api")
        browser = Client(enforce_csrf_checks=True)
        payload = {
            "first_name": "Demo", "last_name": "Applicant", "email": "validation@example.test",
            "password1": "A-demo-password-753!", "password2": "A-demo-password-753!",
            "role": "candidate", "legal_acceptance": "on", **CURRENT_VERSIONS,
        }
        self.assertEqual(browser.post(route, payload).status_code, 403)
        token = browser.get(reverse("account_csrf_api")).json()["csrf_token"]
        for changes, field in [
            ({"first_name": "   "}, "first_name"),
            ({"last_name": "a" * 31}, "last_name"),
            ({"email": "invalid"}, "email"),
            ({"email": self.recruiter.email}, "email"),
            ({"role": "admin"}, "role"),
            ({"password2": "Different-password-753!"}, "password2"),
            ({"password1": "short", "password2": "short"}, "password2"),
            ({"password1": "password", "password2": "password"}, "password2"),
        ]:
            with self.subTest(changes=changes):
                response = browser.post(route, {**payload, **changes}, HTTP_X_CSRFTOKEN=token)
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.json()["errors"])
        self.assertFalse(get_user_model().objects.filter(email=payload["email"]).exists())
        self.assertFalse(LegalAcceptance.objects.exists())

    def test_legal_pages_and_renewal(self):
        for name, title in (("privacy_policy", "Privacy Policy"), ("terms_and_conditions", "Terms &amp; Conditions")):
            response = self.client.get(reverse(name))
            self.assertContains(response, f"<h1>{title}</h1>")
            for legal_route in ("privacy_policy", "terms_and_conditions"):
                self.assertContains(response, f'href="{reverse(legal_route)}"')

        browser = Client(enforce_csrf_checks=True)
        route = reverse("legal_acceptance_api")
        data = {**CURRENT_VERSIONS, "legal_acceptance": "on"}
        token = browser.get(reverse("account_csrf_api")).json()["csrf_token"]
        self.assertEqual(browser.post(route, data, HTTP_X_CSRFTOKEN=token).status_code, 401)
        browser.force_login(self.candidate)
        token = browser.get(reverse("account_csrf_api")).json()["csrf_token"]
        self.assertEqual(browser.post(route, data).status_code, 403)
        with patch.dict(DOCUMENTS["terms"], {"requestRenewal": True}):
            viewer = reverse("portal_viewer_api")
            self.assertTrue(browser.get(viewer).json()["legal_renewal_requested"])
            self.assertFalse(LegalAcceptance.objects.filter(user=self.candidate).exists())
            previous = LegalAcceptance.objects.create(
                user=self.candidate, terms_version="old", privacy_version="old",
                terms_accepted_at=timezone.now(), privacy_acknowledged_at=timezone.now(),
            )
            self.assertEqual(browser.post(route, CURRENT_VERSIONS, HTTP_X_CSRFTOKEN=token).status_code, 400)
            self.assertEqual(browser.post(route, data, HTTP_X_CSRFTOKEN=token).status_code, 200)
            accepted_at = LegalAcceptance.objects.get(user=self.candidate, **CURRENT_VERSIONS).terms_accepted_at
            self.assertEqual(browser.post(route, data, HTTP_X_CSRFTOKEN=token).status_code, 200)
            self.assertFalse(browser.get(viewer).json()["legal_renewal_requested"])
            self.assertEqual(LegalAcceptance.objects.filter(user=self.candidate).count(), 2)
            self.assertEqual(LegalAcceptance.objects.get(user=self.candidate, **CURRENT_VERSIONS).terms_accepted_at, accepted_at)
            self.assertTrue(LegalAcceptance.objects.filter(pk=previous.pk, terms_version="old").exists())

    @override_settings(JOB_NOTIFICATIONS_ENABLED=False)
    def test_recruiter_controls_listing_visibility_and_keeps_applications(self):
        base = "/api/v1/workflow"
        self.client.force_login(self.recruiter)
        posting = self.client.get(f"{base}/post/").json()["forms"][0]["fields"]
        fields = {field["name"]: field for field in posting}
        self.assertEqual(fields["location"]["kind"], "text")
        self.assertEqual(fields["is_active"]["kind"], "checkbox")
        self.assertIs(fields["is_active"]["value"], True)
        created = self.client.post(f"{base}/post/", {
            **self.job_data, "title": "Draft role", "location": "Dublin, Ireland", "is_active": "false",
        })
        self.assertEqual(created.json()["redirect"], "/dashboard/?tab=inactive#inactive-listings")
        job = Job.objects.get(title="Draft role")
        self.assertEqual(job.location, "Dublin, Ireland")
        self.assertFalse(job.is_active)
        application_data = CandidateApplication.objects.create(
            applicant=self.candidate, first_name="Test", email="candidate@example.test",
        )
        application = JobApplication.objects.create(job=job, candidate_application=application_data)
        public = Client()
        directory = reverse("public_jobs_api")
        self.assertEqual(public.get(directory, {"keyword": job.title}).json()["count"], 0)
        toggle = base + reverse("set_job_active", args=[job.public_key])
        self.assertEqual(public.post(toggle, {"active": "true"}).status_code, 401)
        other = Client()
        other.force_login(self.other_recruiter)
        self.assertEqual(other.post(toggle, {"active": "true"}).status_code, 404)
        other.force_login(self.candidate)
        self.assertEqual(other.post(toggle, {"active": "true"}).status_code, 403)
        self.assertEqual(self.client.post(toggle, {"active": "invalid"}).status_code, 400)
        result = self.client.post(toggle, {"active": "true"}).json()
        self.assertEqual([table["title"] for table in result["tables"]], [
            "Active Jobs", "Inactive Jobs", "Applications Received",
        ])
        self.assertIn(job.title, [row["values"][0] for row in result["tables"][0]["rows"]])
        self.assertEqual(public.get(directory, {"keyword": job.title}).json()["count"], 1)
        result = self.client.post(toggle, {"active": "false"}).json()
        self.assertIn(job.title, [row["values"][0] for row in result["tables"][1]["rows"]])
        self.assertIn(job.title, [row["values"][0] for row in result["tables"][2]["rows"]])
        self.assertTrue(JobApplication.objects.filter(pk=application.pk).exists())
        self.assertEqual(public.get(directory, {"keyword": job.title}).json()["count"], 0)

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
                url = reverse(route, args=[str(self.job.public_id)])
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
        apply_url = f"{api}/job/{self.job.public_key}/apply/"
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
            document = reverse("application_document", args=[application.public_id, "resume"])
            download = self.client.get(document)
            self.assertEqual(download.status_code, 200)
            self.assertEqual(b"".join(download.streaming_content), b"%PDF-test")
            self.assertEqual(self.client.get(f"/media/{application.candidate_application.resume.name}").status_code, 404)
            self.assertIn("already applied", self.client.get(apply_url).json()["description"])
            self.client.force_login(self.other_recruiter)
            self.assertEqual(self.client.get(document).status_code, 403)
            self.assertEqual(self.client.get(f"{api}/application/{application.public_id}/details/").status_code, 403)
            self.client.force_login(self.recruiter)
            download = self.client.get(document)
            self.assertEqual(download.status_code, 200)
            self.assertEqual(b"".join(download.streaming_content), b"%PDF-test")
            result = self.client.post(f"{api}/application/{application.public_id}/status/", {"status": "Shortlisted"})
            self.assertEqual(result.json()["redirect"], "/dashboard/")
            application.refresh_from_db()
            self.assertEqual(application.status, "Shortlisted")
            self.client.force_login(self.candidate)
            self.assertEqual(self.client.post(f"{api}/application/{application.public_id}/withdraw/").json()["redirect"], "/dashboard/")
            self.assertFalse(JobApplication.objects.filter(pk=application.pk).exists())

    @override_settings(JOB_NOTIFICATIONS_ENABLED=False)
    def test_react_recruiter_listing_management(self):
        self.client.force_login(self.recruiter)
        api = "/api/v1/workflow"
        result = self.client.post(f"{api}/post/", {**self.job_data, "title": "New role"})
        self.assertEqual(result.json()["redirect"], "/dashboard/")
        job = Job.objects.get(title="New role", employer=self.recruiter)
        edit = f"{api}/job/{job.public_key}/edit/"
        self.assertEqual(self.client.get(edit).json()["title"], "Edit job")
        result = self.client.post(edit, {**self.job_data, "title": "Updated role"})
        self.assertEqual(result.json()["redirect"], f"/job/{job.public_key}/")
        job.refresh_from_db()
        self.assertEqual(job.title, "Updated role")
        self.assertEqual(self.client.post(f"{api}/job/{job.public_key}/delete/").json()["redirect"], "/dashboard/")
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
        self.assertEqual(self.client.get(f"{api}/profile/work/{experience.public_id}/edit/").status_code, 200)
        self.client.force_login(self.other_recruiter)
        self.assertEqual(self.client.get(f"{api}/profile/work/{experience.public_id}/edit/").status_code, 404)

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        PORTAL_PUBLIC_ORIGIN="https://jobs.example.test",
    )
    def test_react_password_reset_uses_django_token_and_public_origin(self):
        self.recruiter.set_password("Old-demo-password-513!")
        self.recruiter.save(update_fields=["password"])
        api = "/api/v1/workflow"
        browser = Client(enforce_csrf_checks=True)
        request_url = f"{api}/password_reset/"
        self.assertEqual(browser.post(request_url, {"email": self.recruiter.email}).status_code, 403)
        invalid = self.client.post(request_url, {"email": "invalid"})
        self.assertEqual(invalid.status_code, 400)
        self.assertTrue(invalid.json()["forms"][0]["fields"][0]["errors"])
        unknown = self.client.post(request_url, {"email": "unknown@example.test"})
        self.assertEqual(unknown.json()["redirect"], "/password_reset/done/")
        self.assertEqual(len(mail.outbox), 0)
        result = self.client.post(f"{api}/password_reset/", {"email": self.recruiter.email})
        self.assertEqual(result.json()["redirect"], "/password_reset/done/")
        reset_url = next(line.strip() for line in mail.outbox[0].body.splitlines()
                         if line.startswith("https://jobs.example.test/reset/"))
        token_route = reset_url.removeprefix("https://jobs.example.test")
        clean_route = self.client.get(f"{api}{token_route}").json()["redirect"]
        self.assertTrue(clean_route.endswith("/set-password/"))
        self.assertEqual(self.client.get(f"{api}{clean_route}").json()["title"], "Set a new password")
        for passwords in (("Strong-password-639!", "Different-password-639!"), ("password", "password")):
            invalid = self.client.post(f"{api}{clean_route}", {
                "new_password1": passwords[0], "new_password2": passwords[1],
            })
            self.assertEqual(invalid.status_code, 400)
            fields = invalid.json()["forms"][0]["fields"]
            self.assertTrue(any(field["errors"] for field in fields))
            self.assertTrue(all(field["value"] is None for field in fields))
        result = self.client.post(f"{api}{clean_route}", {
            "new_password1": "New-demo-password-639!", "new_password2": "New-demo-password-639!",
        })
        self.assertEqual(result.json()["redirect"], "/reset/done/")
        self.recruiter.refresh_from_db()
        self.assertTrue(self.recruiter.check_password("New-demo-password-639!"))


class PublicIdentifierMigrationTests(TransactionTestCase):
    def test_existing_records_receive_distinct_ids_without_changing_relations(self):
        from django.db import connection
        from django.db.migrations.executor import MigrationExecutor
        old_target = [("jobs", "0023_savedjob")]
        new_target = [("jobs", "0025_backfill_public_identifiers")]
        executor = MigrationExecutor(connection)
        executor.migrate(old_target)
        try:
            apps = executor.loader.project_state(old_target).apps
            user = apps.get_model("auth", "User").objects.create(username="migration-recruiter")
            category = apps.get_model("jobs", "JobCategory").objects.create(name="Technology")
            model = apps.get_model("jobs", "Job")
            jobs = [model.objects.create(title=f"Engineer {index}", company="Migration Studio", employer_id=user.pk, category_id=category.pk, location="Lahore", salary="100000", description="Role", requirements="Skills", job_type="Full-time") for index in range(2)]
            saved = apps.get_model("jobs", "SavedJob").objects.create(user_id=user.pk, job_id=jobs[0].pk)
            executor = MigrationExecutor(connection)
            executor.migrate(new_target)
            upgraded_model = executor.loader.project_state(new_target).apps.get_model("jobs", "Job")
            upgraded = list(upgraded_model.objects.filter(pk__in=[job.pk for job in jobs]))
            self.assertEqual(len({job.public_id for job in upgraded}), 2)
            self.assertTrue(all(job.public_id.version == 4 and job.slug for job in upgraded))
            self.assertEqual(upgraded[0].category_id, category.pk)
            self.assertEqual(upgraded[0].employer_id, user.pk)
            self.assertEqual(upgraded[0].company_record_id, upgraded[1].company_record_id)
            saved_model = executor.loader.project_state(new_target).apps.get_model("jobs", "SavedJob")
            self.assertEqual(saved_model.objects.get(pk=saved.pk).job_id, jobs[0].pk)
        finally:
            executor = MigrationExecutor(connection)
            executor.migrate(executor.loader.graph.leaf_nodes())


class ProfileSettingsTests(TestCase):
    def setUp(self):
        users = get_user_model().objects
        self.password = "Current-phrase-834!"
        self.user = users.create_user(username="settings-account", email="settings@example.test", password=self.password)
        self.other = users.create_user(username="other-account", email="other@example.test")
        self.url = reverse("profile_settings_api")

    def test_profile_validation_and_saved_phone(self):
        self.assertEqual(self.client.get(self.url).status_code, 401)
        browser = Client(enforce_csrf_checks=True)
        browser.force_login(self.user)
        data = {
            "action": "profile", "first_name": "Sam", "last_name": "Taylor", "email": self.user.email,
            "country_code": "PK", "phone": "0300 1234567", "bio": "Python developer.",
        }
        self.assertEqual(browser.post(self.url, data).status_code, 403)
        token = browser.get(reverse("account_csrf_api")).json()["csrf_token"]
        for changes, field in [
            ({"first_name": "  "}, "first_name"),
            ({"email": self.other.email.upper()}, "email"),
            ({"country_code": "ZZ"}, "country_code"),
            ({"country_code": "GB", "phone": "+923001234567"}, "phone"),
            ({"phone": "not a number"}, "phone"),
        ]:
            with self.subTest(changes=changes):
                rejected = browser.post(self.url, {**data, **changes}, HTTP_X_CSRFTOKEN=token)
                self.assertEqual(rejected.status_code, 400)
                self.assertIn(field, rejected.json()["errors"])
        result = browser.post(self.url, data, HTTP_X_CSRFTOKEN=token)
        self.assertEqual(result.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.get_full_name(), "Sam Taylor")
        self.assertEqual(self.user.userprofile.phone, "+923001234567")
        fields = {field["name"]: field for field in browser.get(self.url).json()["forms"]["profile"]["fields"]}
        self.assertEqual(fields["phone"]["kind"], "tel")
        self.assertEqual(fields["phone"]["value"], "3001234567")
        self.assertEqual(fields["country_code"]["value"], "PK")
        self.assertEqual(len(fields["country_code"]["options"]), len(SUPPORTED_REGIONS))
        self.assertIn({"value": "ZW", "label": "+263"}, fields["country_code"]["options"])
        self.assertEqual(fields["bio"]["value"], "Python developer.")

    def test_profile_photo_is_private_validated_and_removed_with_account(self):
        from pathlib import Path

        def image_file(name, size):
            buffer = BytesIO()
            Image.new("RGB", size, "teal").save(buffer, format="PNG")
            return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")

        endpoint = reverse("profile_photo_api")
        self.assertEqual(self.client.get(endpoint).status_code, 401)
        browser = Client(enforce_csrf_checks=True)
        browser.force_login(self.user)
        self.assertEqual(browser.post(endpoint, {"action": "remove"}).status_code, 403)
        token = browser.get(reverse("account_csrf_api")).json()["csrf_token"]

        with TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            rejected = browser.post(endpoint, {
                "action": "save", "photo": SimpleUploadedFile("fake.jpg", b"<script>alert(1)</script>"),
                "original": image_file("original.png", (640, 480)),
            }, HTTP_X_CSRFTOKEN=token)
            self.assertEqual(rejected.status_code, 400)
            self.assertEqual(browser.get(endpoint).status_code, 404)

            saved = browser.post(endpoint, {
                "action": "save", "photo": image_file("crop.png", (320, 320)),
                "original": image_file("original.png", (2000, 1500)),
            }, HTTP_X_CSRFTOKEN=token)
            self.assertEqual(saved.status_code, 200)
            url = saved.json()["photo"]
            self.assertEqual(browser.get(reverse("portal_viewer_api")).json()["photo"], url)
            photos = browser.get(self.url).json()
            self.assertEqual(photos["photo"], url)
            avatar = browser.get(url)
            self.assertEqual(avatar["Content-Type"], "image/jpeg")
            self.assertIn("no-store", avatar["Cache-Control"])
            with Image.open(BytesIO(b"".join(avatar.streaming_content))) as image:
                self.assertEqual(image.size, (320, 320))
            original = browser.get(endpoint, {"original": "1"})
            with Image.open(BytesIO(b"".join(original.streaming_content))) as image:
                self.assertEqual(image.size, (1600, 1200))
            self.client.force_login(self.other)
            self.assertEqual(self.client.get(url).status_code, 404)
            self.assertEqual(self.client.get(endpoint, {"original": "1"}).status_code, 404)

            self.user.refresh_from_db()
            first_files = [Path(field.path) for field in (self.user.userprofile.photo, self.user.userprofile.photo_original)]
            with self.captureOnCommitCallbacks(execute=True):
                result = browser.post(endpoint, {"action": "remove"}, HTTP_X_CSRFTOKEN=token)
            self.assertIsNone(result.json()["photo"])
            self.assertEqual(browser.get(endpoint).status_code, 404)
            self.assertFalse(any(path.exists() for path in first_files))

            browser.post(endpoint, {
                "action": "save", "photo": image_file("crop.png", (320, 320)),
                "original": image_file("original.png", (640, 480)),
            }, HTTP_X_CSRFTOKEN=token)
            self.user.refresh_from_db()
            second_files = [Path(field.path) for field in (self.user.userprofile.photo, self.user.userprofile.photo_original)]
            with self.captureOnCommitCallbacks(execute=True):
                result = browser.post(self.url, {
                    "action": "delete", "delete_password": self.password, "confirm_delete": "on",
                }, HTTP_X_CSRFTOKEN=token)
            self.assertEqual(result.status_code, 200)
            self.assertFalse(any(path.exists() for path in second_files))

    def test_password_change_requires_current_and_matching_strong_password(self):
        self.client.force_login(self.user)
        new = "Updated-phrase-936!"
        data = {"action": "password", "old_password": self.password, "new_password1": new, "new_password2": new}
        for changes, field in [
            ({"old_password": "wrong"}, "old_password"),
            ({"new_password2": "mismatch"}, "new_password2"),
        ]:
            result = self.client.post(self.url, {**data, **changes})
            self.assertEqual(result.status_code, 400)
            self.assertIn(field, result.json()["errors"])
        result = self.client.post(self.url, data)
        self.assertEqual(result.json()["redirect"], reverse("login"))
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(new))
        self.assertEqual(self.client.get(self.url).status_code, 401)

    def test_delete_requires_password_and_confirmation_and_cleans_recruiter_applications(self):
        self.user.userprofile.role = "recruiter"
        self.user.userprofile.save(update_fields=["role"])
        self.client.force_login(self.user)
        data = {"action": "delete", "delete_password": self.password, "confirm_delete": "on"}
        for changes, field in [
            ({"delete_password": "wrong"}, "delete_password"),
            ({"confirm_delete": "false"}, "confirm_delete"),
        ]:
            result = self.client.post(self.url, {**data, **changes})
            self.assertEqual(result.status_code, 400)
            self.assertIn(field, result.json()["errors"])
            self.assertTrue(get_user_model().objects.filter(pk=self.user.pk).exists())

        with TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            from pathlib import Path
            application = CandidateApplication.objects.create(
                applicant=self.other, first_name="Applicant", email=self.other.email,
                resume=SimpleUploadedFile("resume.pdf", b"sample file"),
            )
            job = Job.objects.create(
                employer=self.user, title="Test role", company="Test company", location="Lahore",
                category=JobCategory.objects.create(name="Test category"), salary="100000",
                description="Description", requirements="Requirements", job_type="Full-time",
            )
            JobApplication.objects.create(job=job, candidate_application=application)
            file_path = Path(application.resume.path)
            self.assertTrue(file_path.exists())
            with self.captureOnCommitCallbacks(execute=True):
                result = self.client.post(self.url, data)
            self.assertEqual(result.json()["redirect"], reverse("home"))
            self.assertFalse(CandidateApplication.objects.filter(pk=application.pk).exists())
            self.assertFalse(file_path.exists())
        self.assertFalse(get_user_model().objects.filter(pk=self.user.pk).exists())
        self.assertTrue(get_user_model().objects.filter(pk=self.other.pk).exists())
        self.assertEqual(self.client.get(self.url).status_code, 401)


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", CONTACT_EMAIL_ENABLED=True, CONTACT_RECIPIENT_EMAIL="owner@example.test", DEFAULT_FROM_EMAIL="portal@example.test")
class ContactFormTests(TestCase):
    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.payload = {"name":"A Candidate", "email":"candidate@example.test", "subject":"Account question", "message":"Please help me understand how to update my profile."}
        self.url = reverse("contact_api")

    def test_contact_delivers_to_owner_with_visitor_reply_to_and_csrf(self):
        client = Client(enforce_csrf_checks=True)
        self.assertEqual(client.post(self.url, self.payload).status_code, 403)
        token = client.get(reverse("account_csrf_api")).json()["csrf_token"]
        response = client.post(self.url, self.payload, HTTP_X_CSRFTOKEN=token)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["owner@example.test"])
        self.assertEqual(mail.outbox[0].from_email, "portal@example.test")
        self.assertEqual(mail.outbox[0].reply_to, [self.payload["email"]])
        self.assertIn(self.payload["message"], mail.outbox[0].body)
        self.assertEqual(client.post(self.url, self.payload, HTTP_X_CSRFTOKEN=token).status_code, 429)

    def test_contact_validates_input_and_blocks_honeypot_and_header_injection(self):
        for changes in [{"message":"   "}, {"subject":"   "}, {"email":"invalid"}, {"subject":"Question\nBcc: other@example.test"}, {"website":"spam.example"}]:
            with self.subTest(changes=changes):
                self.assertEqual(self.client.post(self.url, {**self.payload, **changes}).status_code, 400)
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(self.client.get(self.url).status_code, 405)

    def test_contact_does_not_claim_success_when_disabled_or_delivery_fails(self):
        with override_settings(CONTACT_EMAIL_ENABLED=False):
            self.assertEqual(self.client.post(self.url, self.payload).status_code, 503)
        with patch("jobs.contact.EmailMessage.send", side_effect=OSError("SMTP unavailable")):
            self.assertEqual(self.client.post(self.url, self.payload).status_code, 503)
        self.assertEqual(self.client.post(self.url, self.payload).status_code, 200)


    def test_contact_accepts_single_character_subject_and_message(self):
        response = self.client.post(self.url, {**self.payload, "subject":"Q", "message":"H"})
        self.assertEqual(response.status_code, 200)
        self.assertIn("\n\nH", mail.outbox[0].body)

    def test_contact_rejects_oversized_fields(self):
        for field, size in [("name",101), ("email",255), ("subject",161), ("message",2001)]:
            with self.subTest(field=field):
                response = self.client.post(self.url, {**self.payload, field:"x" * size})
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.json()["errors"])
        self.assertEqual(len(mail.outbox), 0)

    def test_contact_accepts_2000_characters_with_normalized_line_breaks(self):
        message = "🌟" * 1998 + "\r\nX"
        response = self.client.post(self.url, {**self.payload, "message": message})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(mail.outbox[0].body.endswith(message.replace("\r\n", "\n")))

    def test_invalid_contact_attempts_count_toward_address_rate_limit(self):
        for _ in range(20):
            self.assertEqual(self.client.post(self.url, {}).status_code, 400)
        result = self.client.post(self.url, self.payload)
        self.assertEqual(result.status_code, 429)
        self.assertEqual(result.headers["Retry-After"], "600")
        self.assertEqual(len(mail.outbox), 0)

    def test_contact_prefill_is_opt_in_and_requires_a_session(self):
        viewer_url = reverse("portal_viewer_api")
        self.assertNotIn("contact", self.client.get(viewer_url, {"include": "contact"}).json())
        user = get_user_model().objects.create_user(
            username="contact-user", first_name="Sam", last_name="Taylor", email="sam@example.test",
        )
        self.client.force_login(user)
        self.assertNotIn("contact", self.client.get(viewer_url).json())
        response = self.client.get(viewer_url, {"include": "contact"})
        self.assertEqual(response.json()["contact"], {"name": "Sam Taylor", "email": "sam@example.test"})
        self.assertIn("no-store", response.headers["Cache-Control"])
