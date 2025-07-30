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

## Technology Stack

- **Backend**: Django 4.x
- **Database**: SQLite (development) / PostgreSQL (production)
- **Frontend**: HTML, CSS, JavaScript, Bootstrap
- **Email**: Django's email backend
- **Task Queue**: Celery (for background tasks)

## Installation and Setup

### Prerequisites
- Python 3.8 or higher
- pip (Python package installer)

### Step 1: Clone the Repository
```bash
git clone <your-github-repo-url>
cd jobportal
```

### Step 2: Create Virtual Environment
```bash
python -m venv venv
# On Windows
venv\Scripts\activate
# On macOS/Linux
source venv/bin/activate
```

### Step 3: Install Dependencies
```bash
pip install -r requirements.txt
```

### Step 4: Database Setup
```bash
python manage.py makemigrations
python manage.py migrate
```

### Step 5: Create Superuser (Optional)
```bash
python manage.py createsuperuser
```

### Step 6: Run the Development Server
```bash
python manage.py runserver
```

The application will be available at `http://127.0.0.1:8000/`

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