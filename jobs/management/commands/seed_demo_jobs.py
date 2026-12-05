from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from jobs.listing_content import DEMO_EMPLOYER_USERNAME
from jobs.models import Job, JobCategory


COMPANY_PROFILES = {
    "Talent Studio": "Talent Studio is a fictional people operations and advisory business serving organizations that need extra capacity for recruitment, workforce planning and service delivery. Its teams help clients organize hiring pipelines, update employee records and coordinate operational work across multiple locations. Client managers define priorities while project leads plan handoffs, document decisions and review progress against agreed schedules. Talent Studio also runs internal projects to improve the reporting and training materials its teams use. The business brings together specialists in people operations, finance, engineering and client service so that project teams can draw on the skills each assignment needs.",
    "Digital Works": "Digital Works is a fictional technology services company that builds and supports digital tools for small and mid-sized organizations. Its work covers client portals, workflow automation and the reporting systems used by operations teams. Product specialists work with engineers to clarify requirements, release improvements in manageable increments and follow up on issues that affect customers. A support team collects feedback and helps clients adopt new features, while delivery leads keep project documentation and release plans current. The company assigns staff to cross-functional project teams based on the needs of each client engagement.",
    "Career Labs": "Career Labs is a fictional workforce development company that designs training and operational programs for employers. The company works with client teams to identify skills gaps, coordinate learning activities and measure how well programs support the day-to-day work of participants. Program staff maintain course materials, collect feedback and use completion data to plan revisions. Technical, administrative and client service teams support the systems and processes that keep these programs running. Projects can range from a short onboarding program for one department to a longer initiative involving several delivery teams or locations.",
    "People Hub": "People Hub is a fictional workforce software and services company that helps organizations manage employee records, coordinate internal processes and understand workforce trends. Its teams maintain tools for reporting, account administration and recurring operational workflows. Product and client service staff gather requirements from employers, while technical teams check data quality, support reporting features and improve the systems behind them. Operations specialists also develop guidance and training materials so client teams can use the tools consistently. The company brings people from different functions together on projects that need a mix of business and technical expertise.",
}

ROLE_DETAILS = {
    "Django Developer": (
        "Build Django APIs for account and operational workflows. Design database queries, add regression coverage and review application logs with the engineering team to diagnose production issues.",
        ("Practical experience with Python, Django and relational databases.", "Ability to build and test HTTP APIs and investigate slow database queries."),
    ),
    "React Developer": (
        "Build responsive interfaces for client dashboards and account workflows. Work with designers to turn prototypes into accessible components and diagnose frontend issues using browser developer tools.",
        ("Practical experience with React, JavaScript and modern CSS.", "Ability to build keyboard-accessible interfaces and integrate HTTP APIs."),
    ),
    "Product Designer": (
        "Design onboarding and dashboard flows for web products. Map user journeys, prototype changes, and validate them with usability sessions before handing off specifications to engineering.",
        ("Portfolio with examples of interface design and user research.", "Experience with interactive prototypes, design systems and accessible interaction patterns."),
    ),
    "Marketing Specialist": (
        "Plan email and web campaigns for service launches. Brief writers, coordinate publication schedules and use campaign metrics to identify where messaging or targeting should change.",
        ("Experience coordinating digital campaigns and writing clear briefs.", "Ability to interpret email, conversion and web analytics data."),
    ),
    "Financial Analyst": (
        "Prepare monthly operating reports and compare spending against budget. Reconcile source data and work with department leads to explain variances before forecast reviews.",
        ("Experience with spreadsheet modeling, reconciliations and variance analysis.", "Ability to explain financial findings to colleagues outside finance."),
    ),
    "Support Specialist": (
        "Respond to customer requests through the support queue, reproduce account or product issues, and hand off confirmed defects to engineering. Update help articles as recurring questions emerge.",
        ("Clear written communication and experience troubleshooting customer issues.", "Ability to prioritize tickets, document reproduction steps and protect customer information."),
    ),
    "HR Coordinator": (
        "Coordinate interviews, prepare onboarding checklists, and keep employee records current. Follow up with hiring managers and payroll colleagues to keep start dates and documentation on track.",
        ("Experience coordinating recruitment, onboarding or employee administration.", "Familiarity with spreadsheets or HR systems and confidential record handling."),
    ),
    "Project Engineer": (
        "Coordinate on-site technical work with contractors and project leads. Review drawings, track progress against the site plan, and document changes and quality issues for review.",
        ("Engineering background relevant to site coordination and technical drawings.", "Ability to maintain inspection records and follow site safety procedures."),
    ),
    "Healthcare Coordinator": (
        "Coordinate appointment schedules and follow-ups for a care delivery project. Work on site with service staff to manage referrals, update records and escalate scheduling or access issues.",
        ("Experience with scheduling, referrals or healthcare administration.", "Ability to handle sensitive records carefully and coordinate with care teams."),
    ),
    "Learning Specialist": (
        "Develop training materials and coordinate course delivery with subject experts. Collect learner feedback and use completion and assessment data to improve the next session.",
        ("Experience creating learning materials or facilitating workplace training.", "Ability to assess course effectiveness and revise content based on feedback."),
    ),
    "QA Engineer": (
        "Test releases across web browsers and APIs. Maintain regression coverage, reproduce reported defects and work with developers to verify fixes before release.",
        ("Experience designing test cases and writing reproducible bug reports.", "Familiarity with browser testing, API testing and a test automation framework."),
    ),
    "Data Analyst": (
        "Build workforce and operational dashboards using data from account and reporting systems. Validate metric definitions with stakeholders, investigate differences in source data and present findings that inform planning.",
        ("Proficiency writing SQL queries and validating data across sources.", "Experience maintaining dashboards and communicating findings to operational teams."),
    ),
}

ROLE_SCOPE = {
    "Django Developer": (
        "Platform Engineering",
        "You will work with product and frontend colleagues to clarify endpoint behavior, identify edge cases and review changes before deployment. Typical assignments involve adding a workflow, investigating inconsistent records or improving a slow request where measurements show the database is the bottleneck. You will document migrations and compatibility considerations, explain technical tradeoffs during code review, and help keep API behavior predictable for the consumers that depend on it.",
        (
            "Write automated tests that cover permissions, invalid input and common failure cases.",
            "Read and review Django migrations without losing or rewriting existing data.",
            "Use Git and code review to break changes into understandable increments.",
            "Document API changes and explain operational impact to frontend and support teams.",
        ),
    ),
    "React Developer": (
        "Frontend Engineering",
        "You will work with designers and API developers to settle loading, empty and error states before a feature is released. Typical work includes building a search or account flow, improving component behavior on narrow screens and tracing rendering or network issues reported by users. You will contribute tests and reusable patterns, review completed screens with the team, and document component assumptions so another developer can make changes confidently.",
        (
            "Use semantic HTML and support keyboard navigation and visible focus.",
            "Handle loading, empty, failed and retried requests consistently.",
            "Write component or browser tests for important user journeys.",
            "Use Git and code review to communicate the reasoning behind UI changes.",
        ),
    ),
    "Product Designer": (
        "Product Design",
        "You will work with product and engineering colleagues to agree on the problem, identify constraints and choose the best level of fidelity for each prototype. Typical assignments include redesigning a confusing form, planning an accessible set of components or using research findings to make navigation clearer. You will explain the rationale behind proposed changes, document interaction states and review the implementation on different screen sizes before release.",
        (
            "Translate research findings into clear task flows and design decisions.",
            "Document component states, error messages and responsive behavior.",
            "Apply established accessibility patterns when designing forms and navigation.",
            "Explain design tradeoffs clearly to product and engineering partners.",
        ),
    ),
    "Marketing Specialist": (
        "Marketing",
        "You will coordinate with product and sales colleagues to confirm campaign objectives, audiences and launch dates. A typical assignment includes drafting a brief, reviewing assets, checking tracking parameters and preparing a short performance summary after launch. You will keep the campaign calendar current and use evidence from the results to propose specific changes to the next message or distribution channel.",
        (
            "Prepare a campaign plan with a clear audience, objective and success measure.",
            "Use tracking parameters and reporting tools to check results by channel.",
            "Review copy and assets for accuracy before publication.",
            "Present campaign findings and follow-up actions in plain language.",
        ),
    ),
    "Financial Analyst": (
        "Finance",
        "You will gather data from budget owners, reconcile operating results against approved plans and prepare concise explanations for major movements. The work includes updating forecast assumptions, checking the integrity of financial models and organizing supporting schedules for review. You will work with colleagues to resolve discrepancies promptly and keep a record of changes so that calculations can be reviewed or repeated later.",
        (
            "Build clear, auditable schedules with documented assumptions.",
            "Reconcile figures across reports and trace discrepancies back to source transactions.",
            "Explain material variances and their effect on the forecast.",
            "Handle financial information carefully and meet recurring reporting deadlines.",
        ),
    ),
    "Support Specialist": (
        "Customer Support",
        "You will triage incoming conversations, identify what the customer is trying to accomplish and decide whether the issue needs investigation or can be resolved with guidance. Typical work involves verifying account details through approved procedures, recording a concise handover and checking back after a fix. You will look for repeated questions, suggest improvements to help content and share recurring product issues with the team responsible for them.",
        (
            "Write clear instructions that users can follow without technical context.",
            "Follow account verification and escalation procedures.",
            "Document reproducible issues with relevant details and protect customer data.",
            "Manage several pending cases and communicate realistic follow-up times.",
        ),
    ),
    "HR Coordinator": (
        "People Operations",
        "You will keep candidates and hiring managers informed as interviews move through the pipeline. Daily work includes checking interview availability, issuing reminders, preparing starter paperwork and updating records after each milestone. You will coordinate with onboarding, payroll and line managers to surface missing documents or scheduling conflicts, and keep sensitive information limited to the people who need it.",
        (
            "Coordinate calendars, reminders and follow-up across multiple hiring processes.",
            "Check documents and records carefully before sharing or filing them.",
            "Apply confidentiality practices when handling candidate and employee information.",
            "Keep hiring managers informed of delays and upcoming decisions.",
        ),
    ),
    "Project Engineer": (
        "Engineering Delivery",
        "You will inspect progress against drawings and work schedules, keep site teams informed of changes and report issues to the lead engineer. Assignments include reviewing completed work, tracking materials or corrections, and preparing concise notes for progress meetings. You will coordinate with contractors to close issues, check that required approvals are received and record any constraints that might affect the next stage of the project.",
        (
            "Read technical specifications and communicate revisions to site teams.",
            "Track inspections, outstanding defects and follow-up actions accurately.",
            "Coordinate with contractors while following site safety procedures.",
            "Prepare short progress updates that identify risks, decisions and deadlines.",
        ),
    ),
    "Healthcare Coordinator": (
        "Care Operations",
        "You will maintain appointment and referral schedules, check that the necessary information is available before handoffs and coordinate follow-up with service staff. Typical work includes recording schedule changes, helping patients navigate booking processes and escalating anything that requires a clinical decision. You will review recurring delays with the operations team and help improve the administrative steps that affect access to appointments.",
        (
            "Communicate appointment information clearly and respectfully.",
            "Keep patient records accurate and follow confidentiality procedures.",
            "Recognize issues that require escalation to qualified clinical staff.",
            "Coordinate scheduling changes across staff, patients and service partners.",
        ),
    ),
    "Learning Specialist": (
        "Learning and Development",
        "You will work with subject experts to define learning outcomes and develop activities that learners can apply on the job. Assignments include preparing facilitator guides, updating course materials and organizing delivery across sessions. You will review feedback and assessment results for patterns, explain what they indicate, and propose concrete adjustments to the materials or delivery schedule before the next cohort.",
        (
            "Define learning objectives and create materials that support them.",
            "Use participant feedback and assessments to plan course improvements.",
            "Coordinate training sessions and keep delivery materials up to date.",
            "Write clear instructions suitable for learners with different experience levels.",
        ),
    ),
    "QA Engineer": (
        "Quality Engineering",
        "You will work with developers and product colleagues to clarify acceptance criteria and identify which tests belong in a release checklist. Typical work includes testing fixes across browsers, checking API responses and turning repeated defects into regression tests. You will communicate the impact of unresolved issues before release and document environments, test data and reproduction steps so another team member can follow the result.",
        (
            "Translate acceptance criteria into positive, negative and edge-case tests.",
            "Document defects with clear steps, expected behavior and observed results.",
            "Maintain test data and use browser tools to investigate failures.",
            "Communicate release risks and verify fixes with the development team.",
        ),
    ),
    "Data Analyst": (
        "Data and Analytics",
        "You will meet with stakeholders to agree on metric definitions, map where each figure comes from and flag gaps that could change how results are interpreted. Typical work includes reviewing workforce trends, preparing summaries for planning meetings and checking that dashboards match source reports. You will document calculation assumptions, investigate unusual movements, and explain the findings and their limitations in a way that helps colleagues decide what to do next.",
        (
            "Clean and reconcile datasets before using them in operational reporting.",
            "Document metric definitions, data sources and assumptions behind reports.",
            "Investigate unusual movements and explain how data quality affects the results.",
            "Communicate findings and limitations clearly to nontechnical stakeholders.",
        ),
    ),
}

EXPERIENCE = {
    "Junior": "Up to 2 years of relevant experience. Internships, coursework or portfolio projects can demonstrate the skills required.",
    "Mid-Level": "3–5 years of relevant experience and the ability to own work from planning through delivery.",
    "Senior": "6 or more years of relevant experience, including ownership of complex work and guidance for colleagues.",
}


def listing_details(title, company):
    level, _, role = title.partition(" ")
    description, skills = ROLE_DETAILS[role]
    department, scope, responsibilities = ROLE_SCOPE[role]
    return {
        "company_description": COMPANY_PROFILES[company.split(" Division ", 1)[0]],
        "description": f"{description} {scope}",
        "requirements": "\n".join((EXPERIENCE[level], *skills, *responsibilities)),
        "department": department,
    }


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
    workplace = "On-site" if role in {"Healthcare Coordinator", "Project Engineer"} else "Remote" if role == "Support Specialist" else "Hybrid"
    return {
        "job_type": "Full-time", "experience_level": level, "workplace": workplace,
        "salary": f"{amount:,} / month", "salary_amount": amount, "currency": "PKR",
    }


class Command(BaseCommand):
    help = "Create fictional public job listings for local or portfolio demos."

    def add_arguments(self, parser):
        parser.add_argument("--target", type=int, default=50, help="Target total active listings. Use 0 to skip creating listings.")

        parser.add_argument("--refresh-existing", action="store_true", help="Correct employment and salary data on this command's fictional listings only.")
        parser.add_argument("--refresh-details", action="store_true", help="Update company, role and requirements text on this command's fictional listings only.")

    @transaction.atomic
    def handle(self, *args, **options):
        employer, created = get_user_model().objects.get_or_create(
            username=DEMO_EMPLOYER_USERNAME,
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

        if options["refresh_existing"] or options["refresh_details"]:
            updated = 0
            for job in Job.objects.filter(employer=employer):
                fields = sample_job_terms(job.title) if options["refresh_existing"] else {}
                if options["refresh_details"]:
                    try:
                        fields.update(listing_details(job.title, job.company))
                    except KeyError:
                        self.stderr.write(f"Skipped details for unrecognized demo listing {job.public_id}.")
                if not fields:
                    continue
                Job.objects.filter(pk=job.pk).update(**fields)
                updated += 1
            self.stdout.write(f"Updated {updated} fictional listings.")

        target = options["target"]
        if not 0 <= target <= 500:
            raise CommandError("Target must be between 0 and 500.")
        listings = [
            ("Django Developer", "Information Technology"),
            ("React Developer", "Information Technology"),
            ("Product Designer", "Design"),
            ("Marketing Specialist", "Marketing"),
            ("Financial Analyst", "Finance"),
            ("Support Specialist", "Customer Service"),
            ("HR Coordinator", "Human Resources"),
            ("Project Engineer", "Engineering"),
            ("Healthcare Coordinator", "Healthcare"),
            ("Learning Specialist", "Education"),
            ("QA Engineer", "Information Technology"),
            ("Data Analyst", "Information Technology"),
        ]
        locations = ["Lahore, Pakistan", "Karachi, Pakistan", "Islamabad, Pakistan", "Rawalpindi, Pakistan", "Faisalabad, Pakistan"]
        needed = max(0, target - Job.objects.filter(is_active=True).count())
        created_count = 0
        index = 0
        while created_count < needed:
            title, category_name = listings[index % len(listings)]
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
                    **listing_details(title, company),
                },
            )
            created_count += created
            index += 1
        self.stdout.write(self.style.SUCCESS(f"Created {created_count} sample jobs. Active total: {Job.objects.filter(is_active=True).count()}."))
