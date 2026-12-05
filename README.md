# Job Portal - Django Web Application

A comprehensive job portal built with Django that allows job seekers to browse and apply for jobs, and recruiters to post job opportunities.

## Features

### For Job Seekers
- Browse available job listings
- Apply for jobs with resume and cover letter
- Track application status
- Manage profile with education and work experience
- Receive email notifications for application updates

### For Recruiters
- Post new job opportunities
- Review and manage applications
- Update application status
- Send notifications to candidates
- Dashboard for job management

## Technology stack

Deployment guide: [Vercel, Render, Neon and private Supabase storage](DEPLOYMENT.md).

Python 3.13, Django 5.2 LTS, PostgreSQL or MySQL, Django templates and Bootstrap.
Celery can use Redis for asynchronous notifications.

## Local setup

Open PowerShell in the directory containing manage.py and run:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(50))"
```

Put the generated value in `DJANGO_SECRET_KEY` in the ignored `.env` file.
Set `DB_USER` and `DB_PASSWORD` for your local MySQL server and start MySQL.
Shell environment variables take precedence over `.env`.

With an existing, migrated database:

```powershell
.\.venv\Scripts\python.exe manage.py check --database default
.\.venv\Scripts\python.exe manage.py migrate --check
.\.venv\Scripts\python.exe manage.py runserver
```

Open http://127.0.0.1:8000/. By default, local email is printed to the
terminal and Celery runs those tasks directly without Redis.

For asynchronous SMTP delivery, configure `EMAIL_BACKEND`, `EMAIL_HOST`,
`EMAIL_PORT`, `EMAIL_USE_TLS`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`,
`DEFAULT_FROM_EMAIL`, and `CELERY_BROKER_URL`. Run Redis and a Celery
worker with `celery -A jobportal worker` in a supported environment.
Set `JOB_NOTIFICATIONS_ENABLED=false` to skip hiring notifications, including
registration welcome email. For a demo with all outgoing email disabled, also
set `EMAIL_BACKEND=django.core.mail.backends.dummy.EmailBackend` so password-reset
requests do not send email.

For live deployment with only password-reset and Contact Us emails enabled, set
`JOB_NOTIFICATIONS_ENABLED=false`,
`EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend`,
`CONTACT_EMAIL_ENABLED=true`, and `CONTACT_RECIPIENT_EMAIL` to your contact inbox.
Configure the SMTP settings listed above and set `PORTAL_PUBLIC_ORIGIN` to the
HTTPS frontend URL. Leave `CONTACT_EMAIL_BACKEND` unset to use the same SMTP
backend for both email flows. These flows do not require Celery or Redis workers.

### Start with a new PostgreSQL database

Create an empty database and a PostgreSQL login with permission to create
tables in that database. In `.env`, set `DB_ENGINE=postgresql`,
`DB_PORT=5432`, and the matching `DB_NAME`, `DB_USER`, `DB_PASSWORD`, and
`DB_HOST`. Set `DB_SSLMODE=require` if your provider requires TLS.

```powershell
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py populate_categories
.\.venv\Scripts\python.exe manage.py seed_demo_jobs
.\.venv\Scripts\python.exe manage.py runserver
```

The demo seed adds fictional listings and can be rerun sequentially without
duplicating them. Its sample recruiter account cannot be used to sign in.
After applying migration `0027`, run `python manage.py seed_demo_jobs --refresh-details --target 0`
to refresh existing demo listing text and departments without creating listings or editing recruiter postings.
Changing the database settings does not transfer existing MySQL data.

### Run the React frontend locally

Start Django on port 8001, then open a second PowerShell terminal in the
repository root and run the frontend with Node.js 24.

```powershell
Set-Location frontend
nvm use 24.13.1
node --version
npm ci
npm run dev
```

Open http://localhost:3000/ for the whole portal. Next.js renders the
user-facing pages and forwards Django APIs, Admin, and static assets
behind the same browser origin. Keep Django running on port 8001. Set `DJANGO_BASE_URL` in
`frontend/.env.local` if Django runs on a different origin. If Next.js uses
a different browser origin, add it to `DJANGO_CSRF_TRUSTED_ORIGINS` in
Django's `.env`.

Next.js also renders password reset, profiles, both dashboards,
applications, and recruiter listing management. Django owns form
validation, sessions, permissions, workflow actions, and database access.
Applicant files are served through an authorized download endpoint.
Django Admin remains at `/admin/` for staff.

### Legal documents and acceptance

The public Privacy Policy and Terms & Conditions are defined in
`frontend/legal-documents.json` and shared by Next.js and Django. Both registration
roles require the current versions and an affirmative submission. The migration
adds versioned, per-user acceptance records with server timestamps. Existing
accounts receive no historical records.

For a revision, update the document, assign a new version, and set its
publication, effective and last updated dates. Keep previous revisions in Git
and deploy Django and Next.js together when the revised version takes effect.
For material changes to the Terms, set `requestRenewal` to `true` on the revised
Terms to show signed-in users a review notice and collect a new acceptance.

Before publishing, confirm the operator's identity, applicable law, eligibility
and dispute terms, the production origin, and the document dates. Configure and
test the contact inbox and the process for responding to privacy requests.
Confirm hosting and email providers, data locations, retention and backup
schedules, and how staff remove uploaded files when handling deletion requests.
Verify HTTPS, secure session and CSRF cookie settings, private media storage,
and log retention for the actual deployment. Have the final documents reviewed
for the locations and users the service will cover.

For live password-reset email, configure Django's email backend and set
`PORTAL_PUBLIC_ORIGIN` to your HTTPS frontend address. With local debug
settings, reset links use `http://localhost:3000`.

The homepage background uses a 30-second edit of
[People Working in the Office](https://www.pexels.com/video/people-working-in-the-office-7438231/)
by cottonbro studio under the [Pexels license](https://www.pexels.com/license/).

## Project Structure

```
jobportal/
├── jobportal/          # Django project settings
├── jobs/              # Main application
│   ├── models.py      # Database models
│   ├── views.py       # View functions
│   ├── urls.py        # URL routing
│   ├── forms.py       # Form definitions
│   ├── admin.py       # Admin interface
│   ├── tasks.py       # Celery tasks
│   └── templates/     # HTML templates
├── static/            # Static files (CSS, JS, images)
├── media/             # User uploaded files
├── requirements.txt   # Python dependencies
└── manage.py         # Django management script
```

## Key Models

- **User**: Extended user model with profile information
- **Job**: Job postings with details like title, description, requirements
- **JobApplication**: Applications submitted by candidates
- **EducationDetail**: Educational background of users
- **WorkExperience**: Work history of users

## Usage

### For Job Seekers
1. Register an account
2. Complete your profile with education and work experience
3. Browse available jobs
4. Apply for jobs with your resume and cover letter
5. Track your application status

### For Recruiters
1. Register as a recruiter
2. Post job opportunities
3. Review incoming applications
4. Update application status
5. Communicate with candidates

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions, please open an issue on GitHub or contact the development team.


## Public identifiers

The database retains integer primary keys and foreign keys. Public API `id` values are UUID v4 strings. Jobs use `/job/<stable-slug>--<uuid>/`; companies use `/companies/<stable-slug>--<uuid>/`. Company records are backfilled from existing job company names, while the original company text remains compatible with job forms. Company pages list active vacancies only.

Applications, application documents, profile education, work experience, category filters, saved jobs and formset row identifiers use UUIDs. Administrative database relationships and Django's signed password-reset mechanism remain internal/framework-managed. Public identifiers are non-editable and ordinary model saves, queryset updates and bulk updates reject changes. Direct SQL access remains trusted database administration.

Migrations `0024` and `0025` first add nullable columns, backfill each existing row with a distinct UUID, then enforce non-null uniqueness with indexed constraints. Existing primary keys, application links and saved jobs are preserved. For another environment, back up the database and stop writes while running `python manage.py migrate`; deploy the frontend and backend together. Do not roll back to the old API client after deployment without restoring a compatible version. Slugs are generated once, so renaming a title does not break its canonical URL. Set `PORTAL_PUBLIC_ORIGIN` in the frontend environment to the live site origin for canonical metadata.

Legacy integer GET/HEAD resource URLs redirect permanently after applicable ownership checks. Legacy mutation URLs return `410` and require resubmission to the public URL; the server never silently repeats a mutation. Existing external API clients must switch category filters, job saves, and form submissions to UUID values. The React frontend redirects old job links to canonical slug–UUID routes. Random identifiers supplement, and never replace, candidate ownership, recruiter ownership, authenticated document access, and CSRF checks.

Development checks:

```powershell
python -m pip install -r requirements-dev.txt
python -m ruff check jobs
python manage.py makemigrations --check --dry-run
python manage.py test
cd frontend
npm ci
npm run lint
npm run typecheck
npm run build
```


## Contact form email

The homepage contact form posts to Django `/api/v1/contact/`. Django validates input and CSRF, applies a honeypot and email/IP cooldowns, and sends mail through the configured email backend. The sender address is `DEFAULT_FROM_EMAIL`; the visitor's validated email is set as `Reply-To`. Messages are not stored in the database. Success is returned only when the mail backend accepts the message; inbox delivery still depends on the mail provider.

To enable delivery, configure `EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USE_TLS`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL`, and `CONTACT_RECIPIENT_EMAIL` in the ignored local `.env`. Use the provider's SMTP/app password and set `CONTACT_EMAIL_ENABLED=true`, then restart Django. Never commit credentials. Until configured, submissions report that messaging is unavailable rather than claiming delivery. The default local cache makes throttling per process; use a shared Django cache when deploying multiple workers. Configure proxy/client-address handling at deployment to avoid grouping all visitors under one proxy address.
