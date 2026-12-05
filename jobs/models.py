import logging
import uuid
from functools import partial
from django.utils.text import slugify
from django.core.exceptions import ValidationError
from django.db import models, transaction
from django.contrib.auth.models import User
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver
from django.utils import timezone


class LegalAcceptance(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="legal_acceptances")
    terms_version = models.CharField(max_length=40)
    privacy_version = models.CharField(max_length=40)
    terms_accepted_at = models.DateTimeField()
    privacy_acknowledged_at = models.DateTimeField()

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("user", "terms_version", "privacy_version"), name="unique_legal_acceptance_versions",
            ),
            models.CheckConstraint(
                condition=~models.Q(terms_version="") & ~models.Q(privacy_version=""),
                name="legal_acceptance_nonempty_versions",
            ),
        ]

class PublicQuerySet(models.QuerySet):
    def update(self, **kwargs):
        if "public_id" in kwargs:
            raise ValidationError("Public identifiers are immutable.")
        return super().update(**kwargs)

    def bulk_update(self, objs, fields, **kwargs):
        if "public_id" in fields:
            raise ValidationError("Public identifiers are immutable.")
        return super().bulk_update(objs, fields, **kwargs)


class PublicIdentity(models.Model):
    public_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    objects = PublicQuerySet.as_manager()

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if self.pk:
            original = type(self).objects.filter(pk=self.pk).values_list("public_id", flat=True).first()
            if original is not None and original != self.public_id:
                raise ValidationError("Public identifiers are immutable.")
        super().save(*args, **kwargs)


class Company(PublicIdentity):
    name = models.CharField(max_length=200, unique=True)
    slug = models.SlugField(max_length=200, editable=False, default="")

    @property
    def public_key(self):
        return f"{self.slug}--{self.public_id}"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)[:200] or "company"
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


# JobCategory model: represents a job category (e.g., IT, Finance)
class SavedJob(PublicIdentity):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="saved_jobs")
    job = models.ForeignKey("Job", on_delete=models.CASCADE, related_name="saves")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "job"], name="unique_saved_job")]


class JobCategory(PublicIdentity):
    name = models.CharField(max_length=100)
    
    def __str__(self):
        return self.name

# Job model: represents a job posting
class Job(PublicIdentity):
    JOB_TYPE = (
        ('Full-time', 'Full-time'),
        ('Part-time', 'Part-time'),
        ('Contract', 'Contract'),
        ('Internship', 'Internship'),
    )
    
    CURRENCY_CHOICES = (
        ('PKR', 'Pakistani Rupee (₨)'),
        ('USD', 'US Dollar ($)'),
        ('EUR', 'Euro (€)'),
        ('GBP', 'British Pound (£)'),
        ('INR', 'Indian Rupee (₹)'),
        ('AED', 'UAE Dirham (د.إ)'),
        ('SAR', 'Saudi Riyal (﷼)'),
        ('CAD', 'Canadian Dollar (C$)'),
        ('AUD', 'Australian Dollar (A$)'),
        ('CNY', 'Chinese Yuan (¥)'),
    )
    
    slug = models.SlugField(max_length=200, editable=False, default="")
    company_record = models.ForeignKey(Company, on_delete=models.PROTECT, null=True, blank=True, editable=False, related_name="jobs")
    title = models.CharField(max_length=200)
    company = models.CharField(max_length=200)
    company_description = models.TextField(blank=True)
    location = models.CharField(max_length=100)
    category = models.ForeignKey(JobCategory, on_delete=models.CASCADE)
    department = models.CharField(max_length=100, blank=True, null=True)
    salary = models.CharField(max_length=100)
    salary_amount = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True, db_index=True)
    workplace = models.CharField(max_length=10, blank=True, choices=[("On-site", "On-site"), ("Remote", "Remote"), ("Hybrid", "Hybrid")])
    experience_level = models.CharField(max_length=10, blank=True, choices=[("Entry", "Entry level"), ("Mid", "Mid level"), ("Senior", "Senior level")])
    currency = models.CharField(max_length=3, choices=CURRENCY_CHOICES, default='PKR')
    description = models.TextField()
    requirements = models.TextField()
    posted_on = models.DateTimeField(auto_now_add=True)
    job_type = models.CharField(max_length=20, choices=JOB_TYPE)
    employer = models.ForeignKey(User, on_delete=models.CASCADE)
    is_active = models.BooleanField(default=True)  # type: ignore

    def __str__(self):
        return self.title

    @property
    def public_key(self):
        return f"{self.slug}--{self.public_id}"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.title)[:200] or "job"
        if self.company:
            self.company_record, _ = Company.objects.get_or_create(name=self.company)
        if kwargs.get("update_fields") is not None:
            kwargs["update_fields"] = set(kwargs["update_fields"]) | {"slug", "company_record"}
        super().save(*args, **kwargs)

    # Returns a formatted salary with currency symbol
    @property
    def salary_display(self):
        return f"{self.get_currency_display()} {self.salary}"  # type: ignore

    # Returns the currency symbol for the job
    @property
    def currency_symbol(self):
        symbols = {
            'PKR': '₨',
            'USD': '$',
            'EUR': '€',
            'GBP': '£',
            'INR': '₹',
            'AED': 'د.إ',
            'SAR': '﷼',
            'CAD': 'C$',
            'AUD': 'A$',
            'CNY': '¥',
        }
        return symbols.get(self.currency, self.currency)  # type: ignore

# CandidateApplication model: stores candidate's application details
class CandidateApplication(PublicIdentity):
    REFERRAL_CHOICES = (
        ('LinkedIn', 'LinkedIn'),
        ('Social Media', 'Social Media'),
        ('Public', 'Public'),
        ('Google', 'Google'),
        ('Facebook', 'Facebook'),
        ('Indeed', 'Indeed'),
        ('Twitter', 'Twitter'),
        ('Friend', 'Friend'),
        ('Others', 'Others'),
    )
    
    applicant = models.ForeignKey(User, on_delete=models.CASCADE)
    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100)
    email = models.EmailField()
    phone = models.CharField(max_length=20)
    country = models.CharField(max_length=100)
    province = models.CharField(max_length=100)
    city = models.CharField(max_length=100)
    address = models.TextField(blank=True, null=True)
    referral_source = models.CharField(max_length=50, choices=REFERRAL_CHOICES, blank=True, null=True)
    resume = models.FileField(upload_to='resumes/')
    cover_letter = models.FileField(upload_to='cover_letters/', blank=True, null=True)
    skills = models.TextField()

    def __str__(self):
        return f"{self.first_name} {self.last_name} Application"

# EducationDetail model: stores education details for a candidate or user
class EducationDetail(PublicIdentity):
    application = models.ForeignKey(CandidateApplication, on_delete=models.CASCADE, related_name='education_details', null=True, blank=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='profile_educations', null=True, blank=True)
    university = models.CharField(max_length=200)
    degree = models.CharField(max_length=100)
    major = models.CharField(max_length=100)
    cgpa = models.FloatField()
    graduation_year = models.DateField()

    def __str__(self):
        return f"{self.degree} at {self.university}"

# WorkExperience model: stores work experience for a candidate or user
class WorkExperience(PublicIdentity):
    application = models.ForeignKey(CandidateApplication, on_delete=models.CASCADE, related_name='work_experiences', null=True, blank=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True)
    company = models.CharField(max_length=100, null=True, blank=True)
    position = models.CharField(max_length=100, blank=True)
    location = models.CharField(max_length=100, null=True, blank=True)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    currently_working = models.BooleanField(default=False)  # type: ignore
    description = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.position} at {self.company}"

# JobApplication model: links a candidate application to a job
class JobApplication(PublicIdentity):
    STATUS_CHOICES = (
        ('Applied', 'Applied'),
        ('Shortlisted', 'Shortlisted'),
        ('Interview Scheduled', 'Interview Scheduled'),
        ('Hired', 'Hired'),
        ('Rejected', 'Rejected'),
    )
    
    job = models.ForeignKey(Job,on_delete=models.CASCADE)
    candidate_application = models.ForeignKey(CandidateApplication, on_delete=models.CASCADE)
    applied_on = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='Applied')
    
    def __str__(self):
        return f"{self.candidate_application.first_name} - {self.job.title}"  # type: ignore

# UserProfile model: extends User with role, phone, bio, and resume
class UserProfile(PublicIdentity):
    ROLE_CHOICES = (
        ('candidate', 'Candidate'),
        ('recruiter', 'Recruiter'),
    )
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default='candidate')
    phone = models.CharField(max_length=20, blank=True, null=True)
    bio = models.TextField(blank=True, null=True, verbose_name='Bio')
    photo = models.FileField(upload_to="profile-photos/", blank=True)
    photo_original = models.FileField(upload_to="profile-photo-originals/", blank=True)
    
    def __str__(self):
        return f"{self.user.first_name} {self.user.last_name} - {self.get_role_display()}"  # type: ignore


def delete_profile_photo_files(files):
    for storage, name in files:
        try:
            storage.delete(name)
        except Exception:
            logging.getLogger(__name__).warning("Profile photo storage cleanup failed.")


@receiver(post_delete, sender=UserProfile)
def remove_profile_photos(sender, instance, **kwargs):
    files = [(field.storage, field.name) for field in (instance.photo, instance.photo_original) if field]
    transaction.on_commit(partial(delete_profile_photo_files, files), using=kwargs["using"])

# Signal: create a UserProfile when a new User is created
@receiver(post_save, sender=User)
def create_user_profile(sender, instance, created, **kwargs):
    if created:
        UserProfile.objects.create(user=instance)  # type: ignore

# Signal: save UserProfile when User is saved
@receiver(post_save, sender=User)
def save_user_profile(sender, instance, **kwargs):
    if hasattr(instance, 'userprofile'):
        instance.userprofile.save(update_fields=["role", "phone", "bio"])
