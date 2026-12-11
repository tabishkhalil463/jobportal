# Deploy JobPortal: Vercel + Render + Neon + Supabase

Use the `master` branch. Vercel runs the website, Render runs Django, Neon stores
account/job data, and Supabase stores private uploads. No Celery worker or Redis
service is needed with hiring notifications disabled.

Free services have usage limits and may pause or sleep. Render specifically
recommends against its free tier for production workloads. Vercel Hobby is for
personal, non-commercial use. This setup is appropriate for a portfolio/demo;
check the providers' terms and upgrade before operating a commercial job portal.

## 1. Create a Neon database

1. Sign in at https://console.neon.tech and create a project.
2. Choose a region near the region you will use on Render.
3. Click **Connect**, choose your database, and copy the PostgreSQL connection URL.
   It starts with `postgresql://`. Keep `sslmode=require` in the URL.
4. Save it privately. You will enter it as `DATABASE_URL` on Render.

The new database starts empty. Your computer's existing MySQL data does not move
automatically. Do not run demo seed commands if you want only genuine postings.
The deployment automatically creates the tables and category choices.

For this portfolio deployment the blueprint also enables `SEED_PORTFOLIO_JOBS=true`.
This creates 100 fictional but realistic listings spanning all 39 categories,
all employment/experience/workplace choices, eight Pakistani cities, PKR salaries
and selected USD-paid remote roles, with posting dates across the last 60 days.
These are illustrative vacancies, not verified real recruitment offers or salary
survey figures. Repeated startups do not duplicate jobs, overwrite recruiter
listings or reset posting dates. Set the flag to `false` if you do not want to add
the catalog. Existing portfolio listings remain when the flag is disabled.

## 2. Create private Supabase file storage

1. Sign in at https://supabase.com/dashboard and create a project.
2. Open **Storage** and create a bucket named `jobportal-private`.
3. Keep **Public bucket OFF**. Do not add anonymous read/write policies.
4. Set the bucket upload size limit to at least **5 MB**. Do not restrict it to
   PDFs: the app also stores DOC/DOCX résumés and processed JPEG profile photos.
5. In Storage's **S3 configuration / S3 access keys**, generate an S3 access key.
6. Save the **endpoint**, **region**, **Access Key ID**, and **Secret Access Key**.
   Copy the endpoint from the dashboard, including `/storage/v1/s3`.

These are S3 credentials, not the Supabase publishable/anon key or database
password. S3 keys are powerful secrets: place them only on Render, never on
Vercel, in browser code, in Git, or in chat.

The storage integration is already implemented. Once enabled, Django stores new
uploads here and checks user permissions before streaming downloads. Supabase
does not handle sign-in; Django still owns accounts and sessions in Neon.

## 3. Set up email

Render Free blocks SMTP ports 25, 465 and 587. Gmail app-password SMTP will not
work there. Use the supported HTTPS backend instead:

1. Create a free Brevo account at https://www.brevo.com and verify your account.
2. In Senders, add the name `JobPortal` and an email address you own. Complete
   sender verification. For this demo a verified free-address sender can be used;
   Brevo may rewrite the sender address to its compliant domain.
3. Generate a restricted API key with **Transactional email: All** and all other
   permissions **None**. Save it privately. This is an API key, not an SMTP key.
4. Use that verified address in `DEFAULT_FROM_EMAIL`, e.g.
   `JobPortal <your-verified-address@gmail.com>`.
5. Your account may require transactional sending activation by Brevo. Verify
   delivery with inboxes you own before inviting other users.

Only password resets and Contact Us emails are enabled by the configuration
below. Welcome, job-posting, application and status emails remain disabled.

## 4. Create the Vercel project to get its address

1. Sign in at https://vercel.com and select **Add New → Project**.
2. Import `tabishkhalil463/jobportal`, branch `master`.
3. Set **Root Directory** to `frontend` and framework to **Next.js**.
4. Set Node.js to **24.x**. Leave the build command as `npm run build`.
5. Deploy once and copy the stable production address, e.g.
   `https://your-jobportal.vercel.app`. Pages needing Django may be unavailable
   until you finish steps 5 and 6.

Use the stable production address, not a per-commit preview address.

## 5. Deploy Django on Render

1. Sign in at https://dashboard.render.com and connect GitHub.
2. Choose **New → Blueprint** and select this repository, branch `master`.
3. Render reads the included `render.yaml`. Keep the instance on **Free**.
4. Enter the requested environment variables:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Your Neon connection URL |
| `DJANGO_ALLOWED_HOSTS` | `your-render-name.onrender.com,your-jobportal.vercel.app` (hostnames only) |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | `https://your-jobportal.vercel.app,https://your-render-name.onrender.com` |
| `PORTAL_PUBLIC_ORIGIN` | `https://your-jobportal.vercel.app` |
| `SUPABASE_S3_ENDPOINT_URL` | Supabase S3 endpoint copied in step 2 |
| `SUPABASE_S3_REGION` | Supabase S3 region |
| `SUPABASE_S3_ACCESS_KEY_ID` | Supabase S3 Access Key ID |
| `SUPABASE_S3_SECRET_ACCESS_KEY` | Supabase S3 Secret Access Key |
| `BREVO_API_KEY` | Brevo transactional email API key |
| `DEFAULT_FROM_EMAIL` | Your verified sender, e.g. `JobPortal <noreply@example.com>` |
| `CONTACT_RECIPIENT_EMAIL` | Inbox that should receive Contact Us messages |

The blueprint already sets these values:

```env
DJANGO_DEBUG=false
DJANGO_TRUST_PROXY_SSL=true
DJANGO_SECURE_SSL_REDIRECT=true
JOB_NOTIFICATIONS_ENABLED=false
CONTACT_EMAIL_ENABLED=true
EMAIL_BACKEND=anymail.backends.brevo.EmailBackend
SUPABASE_STORAGE_ENABLED=true
SUPABASE_STORAGE_BUCKET=jobportal-private
```

It also generates `DJANGO_SECRET_KEY`. Keep that key unchanged on later deploys.
Leave `CONTACT_EMAIL_BACKEND` unset so both email flows use the HTTPS backend.
No `CELERY_BROKER_URL` or worker configuration is required.

5. Start deployment. The build installs dependencies and collects static files.
   The startup command applies migrations, populates categories and starts Gunicorn.
6. Copy Render's assigned URL. If its name differs from your example above,
   update the allowed hosts and trusted origins, then redeploy.
7. Open `https://your-render-name.onrender.com/health/`; expect `{"status":"ok"}`.

If using **New → Web Service** instead of Blueprint, use repository root as
the root directory, Python 3.13.3, and these commands:

Build: `bash deploy/render-build.sh`

Start:
```sh
python manage.py migrate --noinput && python manage.py populate_categories && gunicorn jobportal.wsgi:application --bind 0.0.0.0:$PORT --workers 1 --threads 4 --timeout 120 --access-logfile -
```

## 6. Connect Vercel to Render

In Vercel → Project → Settings → Environment Variables, add for Production:

```env
DJANGO_BASE_URL=https://your-render-name.onrender.com
PORTAL_PUBLIC_ORIGIN=https://your-jobportal.vercel.app
```

Redeploy Vercel. The Django address is used in Next.js rewrites at build time,
so changing it requires a new deployment. Do not put database, storage or email
secrets on Vercel. Browser requests use the Vercel origin and Next.js forwards
them to Django; no permissive CORS configuration is needed.

## 7. Verify the live site

1. Register a candidate and a recruiter. Sign in and sign out.
2. Publish a real job as the recruiter.
3. Apply as the candidate with a small PDF résumé.
4. Confirm the file appears in the private Supabase bucket.
5. Download it as the owning recruiter; a signed-out user must not access it.
6. Upload/crop a profile photo and check it after a backend redeployment.
7. Send a Contact Us message and confirm it arrives in your inbox.
8. Request a password reset and confirm the link points to your Vercel site.

Only perform email checks with inboxes you control. Avoid publishing sample
accounts with known passwords. New hosting starts with an empty database;
if existing local users/jobs/files must be transferred, do that separately
before inviting live users. Existing local files are not uploaded automatically.

## Existing files, admin access and limits

- To copy an existing local `media` directory into Supabase, configure your local
  environment with the Supabase settings and run
  `python manage.py upload_local_media --dry-run`, then
  `python manage.py upload_local_media`. This copies files under the same names,
  skips existing remote files and does not delete originals. Transfer database
  records separately so their file names match.
- Free Render has no dashboard shell. Create an administrator from your own
  computer using `python manage.py createsuperuser` with your Neon connection
  configured privately. Never add a fixed admin password to a deployment script.
- Render Free sleeps after inactivity; initial requests can be slow or time out.
  Wait for `/health/` to respond and retry. Paid always-on hosting is needed to
  remove this limitation. Supabase and Neon have their own free-tier limits.
- Contact rate limits currently use Django's per-process cache. The supplied
  deployment has one Gunicorn worker; counters reset on a restart. For stronger
  multi-instance rate limiting, add a shared cache or an edge rate limiter later.

Provider references:
[Render free limitations](https://render.com/docs/free),
[Supabase S3 credentials](https://supabase.com/docs/guides/storage/s3/authentication),
[Neon connections](https://neon.com/docs/connect/connect-from-any-app),
[Vercel Hobby terms](https://vercel.com/docs/plans/hobby),
[Brevo email backend](https://anymail.dev/en/stable/esps/brevo/).
