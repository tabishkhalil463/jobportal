from django import forms
from django.forms import inlineformset_factory, modelformset_factory, BaseModelFormSet, BaseInlineFormSet
from .models import Job, JobCategory, UserProfile, CandidateApplication, EducationDetail, WorkExperience
from django.contrib.auth.forms import UserCreationForm
from django.contrib.auth.models import User
from .legal import LegalAcceptanceForm
from .rich_text import MAX_TEXT_LENGTH, sanitize_html, visible_text
from decimal import Decimal, InvalidOperation
import re
import phonenumbers

class PublicFormSetMixin:
    def _get_to_python(self, field):
        if field is self.model._meta.pk:
            return forms.UUIDField().to_python
        return super()._get_to_python(field)

    def _existing_object(self, public_id):
        if not hasattr(self, "_public_objects"):
            self._public_objects = {obj.public_id: obj for obj in self.get_queryset()}
        return self._public_objects.get(public_id)

    def add_fields(self, form, index):
        super().add_fields(form, index)
        form.fields["id"] = forms.ModelChoiceField(
            queryset=self.get_queryset(), to_field_name="public_id",
            initial=None if form.instance._state.adding else form.instance.public_id,
            required=False, widget=forms.HiddenInput,
        )


class PublicModelFormSet(PublicFormSetMixin, BaseModelFormSet):
    pass


class PublicInlineFormSet(PublicFormSetMixin, BaseInlineFormSet):
    pass


PAKISTANI_UNIVERSITIES = [
    ('', 'Select a university'),
    ('NUST', 'National University of Sciences and Technology (NUST)'),
    ('LUMS', 'Lahore University of Management Sciences (LUMS)'),
    ('UET', 'University of Engineering and Technology (UET)'),
    ('PU', 'University of the Punjab'),
    ('KU', 'University of Karachi'),
    ('COMSATS', 'COMSATS University Islamabad'),
    ('QAU', 'Quaid-i-Azam University'),
    ('Aga Khan', 'Aga Khan University'),
    ('IBA', 'Institute of Business Administration'),
    ('GCU', 'Government College University'),
    ('Other', 'Other'),
]

DEGREES = [
    ('', 'Select a degree'),
    ('BS', 'Bachelor of Science (BS)'),
    ('MS', 'Master of Science (MS)'),
    ('BEd', 'Bachelor of Education (BEd)'),
    ('BSc', 'Bachelor of Science (BSc)'),
    ('PhD', 'Doctor of Philosophy (PhD)'),
    ('BA', 'Bachelor of Arts (BA)'),
    ('MA', 'Master of Arts (MA)'),
    ('MBA', 'Master of Business Administration (MBA)'),
    ('Other', 'Other'),
]

MAJORS = [
    ('', 'Select a major'),
    ('Computer Science', 'Computer Science'),
    ('Electrical Engineering', 'Electrical Engineering'),
    ('Business Administration', 'Business Administration'),
    ('Mechanical Engineering', 'Mechanical Engineering'),
    ('Software Engineering', 'Software Engineering'),
    ('Civil Engineering', 'Civil Engineering'),
    ('Mathematics', 'Mathematics'),
    ('Physics', 'Physics'),
    ('Chemistry', 'Chemistry'),
    ('Economics', 'Economics'),
    ('Other', 'Other'),
]

IT_SKILLS = [
    ('Python', 'Python'),
    ('Java', 'Java'),
    ('JavaScript', 'JavaScript'),
    ('C++', 'C++'),
    ('C#', 'C#'),
    ('SQL', 'SQL'),
    ('HTML/CSS', 'HTML/CSS'),
    ('React', 'React'),
    ('Node.js', 'Node.js'),
    ('Django', 'Django'),
    ('Flutter', 'Flutter'),
    ('AWS', 'AWS'),
    ('Docker', 'Docker'),
    ('Kubernetes', 'Kubernetes'),
    ('Machine Learning', 'Machine Learning'),
    ('Data Analysis', 'Data Analysis'),
]

# JobForm: Form for creating and editing Job postings
class JobForm(forms.ModelForm):
    payment_frequency = forms.ChoiceField(required=False, choices=[
        ("", "Select payment frequency"), ("hour", "Hourly"), ("day", "Daily"),
        ("week", "Weekly"), ("month", "Monthly"), ("year", "Yearly"),
    ])
    category = forms.ModelChoiceField(queryset=JobCategory.objects.all(), to_field_name="public_id")
    class Meta:
        model = Job
        fields = ['title', 'company', 'company_description', 'location', 'department', 'category', 'salary', 'currency',
                 'description', 'requirements', 'job_type', 'workplace', 'experience_level', 'is_active']
        labels = {'title': 'Job title', 'company_description': 'About the company', 'is_active': 'Active listing',
                  'company': 'Company name', 'description': 'Job description', 'job_type': 'Employment type',
                  'workplace': 'Workplace type', 'department': 'Department', 'category': 'Job category'}
        help_texts = {
            'category': 'The job family used to group and browse listings, e.g. Information Technology.',
        }
        widgets = {
            'title': forms.TextInput(attrs={
                'class': 'form-control',
                'placeholder': 'Enter job title'
            }),
            'company': forms.TextInput(attrs={
                'class': 'form-control',
                'placeholder': 'Enter company name'
            }),
            'company_description': forms.Textarea(attrs={'rows': 4}),
            'location': forms.TextInput(attrs={'placeholder': 'e.g. Lahore, Pakistan'}),
            'is_active': forms.CheckboxInput(attrs={'role': 'switch', 'class': 'job-status-switch'}),
            'category': forms.Select(attrs={'class': 'form-control'}),
            'description': forms.Textarea(attrs={
                'class': 'form-control rich-text-editor',
                'rows': 10,
                'placeholder': 'Enter your Description'
            }),
            'requirements': forms.Textarea(attrs={
                'class': 'form-control rich-text-editor',
                'rows': 10,
                'placeholder': 'Enter your Requirements'
            }),
            'salary': forms.TextInput(attrs={
                'class': 'form-control',
                'placeholder': 'Enter salary amount'
            }),
            'currency': forms.Select(attrs={
                'class': 'form-control',
                'id': 'currency-select'
            }),
        }
    
    def __init__(self, *args, **kwargs):
        super(JobForm, self).__init__(*args, **kwargs)
        if not self.is_bound and self.instance.pk:
            salary_parts = re.fullmatch(r"(.+?)\s*/\s*(hour|day|week|month|year)", self.instance.salary, re.I)
            if salary_parts:
                self.initial["salary"] = salary_parts[1].strip()
                self.initial["payment_frequency"] = salary_parts[2].lower()
        if self.is_bound and "is_active" not in self.data:
            self.data = self.data.copy()
            self.data["is_active"] = "true" if self.instance.is_active else "false"
        self.fields['category'].queryset = JobCategory.objects.all()  # type: ignore
        self.fields['category'].empty_label = "Select a category"
        for name, label in (("job_type", "employment type"), ("experience_level", "experience level"), ("workplace", "workplace type")):
            self.fields[name].choices = [("", f"Select {label}")] + [(value, text) for value, text in self.fields[name].choices if value]
        for name, placeholder in {
            "title": "e.g. Software Engineer", "department": "e.g. Engineering",
            "salary": "e.g. 150,000 / month", "company_description": "Provide a brief introduction to your company…",
            "description": "Describe the role and responsibilities…", "requirements": "List the required skills, qualifications and experience…",
        }.items():
            self.fields[name].widget.attrs["placeholder"] = placeholder
        if not JobCategory.objects.exists():  # type: ignore
            self.fields['category'].help_text = "No categories available. Please contact the administrator."
        
        for field_name, field in self.fields.items():
            if field_name not in ['description', 'requirements', 'is_active']:
                field.widget.attrs['class'] = 'form-control'
        # Only add empty option and set initial if not editing an instance
        if not self.instance or not self.instance.pk:
            currency_choices = [('', 'Select currency')] + [c for c in self.fields['currency'].choices if c[0] != '']
            self.fields['currency'].choices = currency_choices
            self.fields['currency'].initial = ''
        else:
            # Editing: don't prepend empty, keep current value
            self.fields['currency'].choices = [c for c in self.fields['currency'].choices if c[0] != '']

    def clean_is_active(self):
        value = str(self.data.get("is_active", "")).lower()
        if value not in {"on", "true", "false", "1", "0"}:
            raise forms.ValidationError("Choose whether the listing is active.")
        return value in {"on", "true", "1"}

    def clean(self):
        data = super().clean()
        for name in ("company_description", "description", "requirements"):
            raw = data.get(name, "")
            if len(raw) > 150000:
                self.add_error(name, "Content is too long.")
                continue
            clean = sanitize_html(raw)
            text = visible_text(clean)
            if name != "company_description" and not text:
                self.add_error(name, "Enter content for this field.")
            elif len(text) > MAX_TEXT_LENGTH:
                self.add_error(name, f"Use no more than {MAX_TEXT_LENGTH:,} characters.")
            data[name] = clean
        salary = data.get("salary", "")
        match = re.fullmatch(r"\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)(?:\s*/\s*(?:hour|day|week|month|year))?\s*", salary, re.I)
        amount = None
        if match:
            try:
                amount = Decimal(match[1].replace(",", ""))
                if amount > Decimal("999999999999.99"):
                    self.add_error("salary", "Enter a smaller salary amount.")
            except InvalidOperation:
                self.add_error("salary", "Enter a valid salary.")
        elif re.search(r"\d", salary):
            self.add_error("salary", "Enter one salary amount, optionally followed by / hour, day, week, month or year.")
        self.instance.salary_amount = amount
        frequency = data.get("payment_frequency")
        if frequency:
            if amount is None:
                self.add_error("salary", "Enter a numeric salary for the selected payment frequency.")
            else:
                data["salary"] = f"{match[1]} / {frequency}"
        return data

# CandidateApplicationForm: Form for candidate job applications
class CandidateApplicationForm(forms.ModelForm):
    country_code = forms.ChoiceField(
        choices=tuple((region, f"+{phonenumbers.country_code_for_region(region)}")
                      for region in sorted(phonenumbers.SUPPORTED_REGIONS)),
        label="Country code", initial="PK",
    )
    class Meta:
        model = CandidateApplication
        fields = ['first_name', 'last_name', 'email', 'country_code', 'phone', 'resume']
        labels = {'phone': 'Phone number', 'resume': 'Attach resume'}
        widgets = {
            'first_name': forms.TextInput(attrs={'placeholder': 'Enter your first name', 'autocomplete': 'given-name'}),
            'last_name': forms.TextInput(attrs={'placeholder': 'Enter your last name', 'autocomplete': 'family-name'}),
            'email': forms.EmailInput(attrs={'placeholder': 'name@example.com', 'autocomplete': 'email'}),
            'phone': forms.TextInput(attrs={'type': 'tel', 'placeholder': '300 1234567', 'autocomplete': 'tel-national', 'pattern': r'\+?[0-9() .\-]{5,20}'}),
            'resume': forms.FileInput(attrs={'accept': '.pdf,.doc,.docx'}),
        }
        help_texts = {'resume': 'PDF, DOC or DOCX. Maximum 5 MB.'}

    def __init__(self, *args, **kwargs):
        user = kwargs.pop('user', None)
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.required = True
        if user:
            self.initial.update(first_name=user.first_name, last_name=user.last_name, email=user.email,
                                phone=getattr(getattr(user, 'userprofile', None), 'phone', '') or '')
            try:
                parsed = phonenumbers.parse(self.initial['phone'], 'PK')
                region = phonenumbers.region_code_for_number(parsed)
                if region in phonenumbers.SUPPORTED_REGIONS:
                    self.initial.update(country_code=region, phone=phonenumbers.national_significant_number(parsed))
            except phonenumbers.NumberParseException:
                pass

    def clean_phone(self):
        phone = self.cleaned_data['phone'].strip()
        digits = re.sub(r'\D', '', phone)
        if not re.fullmatch(r'\+?[0-9() .-]+', phone) or not 7 <= len(digits) <= 15:
            raise forms.ValidationError('Enter a valid phone number, including your country code.')
        return phone

    def clean(self):
        data = super().clean()
        phone, region = data.get('phone'), data.get('country_code')
        if phone and region:
            try:
                number = phonenumbers.parse(phone, region)
                if not phonenumbers.is_valid_number_for_region(number, region):
                    raise phonenumbers.NumberParseException(0, 'Invalid number')
                data['phone'] = phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.E164)
            except phonenumbers.NumberParseException:
                self.add_error('phone', 'Enter a valid local phone number for the selected country code.')
        return data

    def clean_resume(self):
        resume = self.cleaned_data['resume']
        if resume.size > 5 * 1024 * 1024:
            raise forms.ValidationError('Your resume must be 5 MB or smaller.')
        extension = resume.name.rsplit('.', 1)[-1].lower()
        header = resume.read(8)
        resume.seek(0)
        signatures = {'pdf': header.startswith(b'%PDF-'), 'doc': header.startswith(bytes.fromhex('d0cf11e0a1b11ae1')),
                      'docx': header.startswith(b'PK\x03\x04')}
        if not signatures.get(extension, False):
            raise forms.ValidationError('Upload a valid PDF, DOC or DOCX resume.')
        return resume

# EducationDetailForm: Form for candidate's education details
class EducationDetailForm(forms.ModelForm):
    university = forms.ChoiceField(choices=PAKISTANI_UNIVERSITIES, widget=forms.Select(attrs={'class': 'form-control', 'required': 'required'}))
    degree = forms.ChoiceField(choices=DEGREES, widget=forms.Select(attrs={'class': 'form-control', 'required': 'required'}))
    major = forms.ChoiceField(choices=MAJORS, widget=forms.Select(attrs={'class': 'form-control', 'required': 'required'}))
    graduation_year = forms.DateField(widget=forms.DateInput(attrs={'class': 'form-control datepicker', 'required': 'required'}))
    
    class Meta:
        model = EducationDetail
        fields = ['university', 'degree', 'major', 'cgpa', 'graduation_year']
        widgets = {
            'cgpa': forms.NumberInput(attrs={'step': '0.01', 'min': '0', 'max': '4', 'class': 'form-control', 'required': 'required'}),
        }

    # Custom validation for university field
    def clean_university(self):
        university = self.cleaned_data['university']
        if university == 'Other':
            other_university = self.data.get(self.add_prefix('other_university'), self.data.get('other_university'))
            if not other_university:
                raise forms.ValidationError("Please specify the university name.")
            return other_university
        return university

    # Custom validation for degree field
    def clean_degree(self):
        degree = self.cleaned_data['degree']
        if degree == 'Other':
            other_degree = self.data.get(self.add_prefix('other_degree'), self.data.get('other_degree'))
            if not other_degree:
                raise forms.ValidationError("Please specify the degree.")
            return other_degree
        return degree

    # Custom validation for major field
    def clean_major(self):
        major = self.cleaned_data['major']
        if major == 'Other':
            other_major = self.data.get(self.add_prefix('other_major'), self.data.get('other_major'))
            if not other_major:
                raise forms.ValidationError("Please specify the major.")
            return other_major
        return major

# WorkExperienceForm: Form for candidate's work experience
class WorkExperienceForm(forms.ModelForm):
    class Meta:
        model = WorkExperience
        fields = ['company', 'position', 'location', 'start_date', 'end_date', 'currently_working', 'description']
        widgets = {
            'position': forms.TextInput(attrs={'class': 'form-control', 'placeholder': 'Job Title'}),
            'company': forms.TextInput(attrs={'class': 'form-control', 'placeholder': 'Company'}),
            'location': forms.TextInput(attrs={'class': 'form-control', 'placeholder': 'Location'}),
            'start_date': forms.DateInput(attrs={'type': 'date'}),
            'end_date': forms.DateInput(attrs={'type': 'date'}),
            'description': forms.Textarea(attrs={'rows': 4}),
        }

    # Custom validation for end date
    def clean(self):
        cleaned_data = super().clean()
        currently_working = cleaned_data.get('currently_working')
        end_date = cleaned_data.get('end_date')

        if not currently_working and not end_date:
            raise forms.ValidationError("End date is required if you're not currently working here.")

        return cleaned_data

# Inline formset for candidate's education details
EducationDetailFormSet = inlineformset_factory(
    CandidateApplication,
    EducationDetail,
    form=EducationDetailForm, formset=PublicInlineFormSet,
    extra=1,
    can_delete=True
)

# Inline formset for candidate's work experience
WorkExperienceFormSet = inlineformset_factory(
    CandidateApplication,
    WorkExperience,
    form=WorkExperienceForm, formset=PublicInlineFormSet,
    extra=1,
    can_delete=True
)

# CustomUserCreationForm: Registration form for new users
class CustomUserCreationForm(LegalAcceptanceForm, UserCreationForm):
    first_name = forms.CharField(max_length=30, required=True)
    last_name = forms.CharField(max_length=30, required=True)
    email = forms.EmailField(required=True)
    role = forms.ChoiceField(
        choices=UserProfile.ROLE_CHOICES,
        widget=forms.RadioSelect,
        required=True,
        label="I am"
    )

    class Meta:
        model = User
        fields = ('first_name', 'last_name', 'email', 'role', 'password1', 'password2')

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.visible_fields():
            if field.name != "legal_acceptance":
                field.field.widget.attrs['class'] = 'form-control'
        self.fields['first_name'].widget.attrs['placeholder'] = 'First name'
        self.fields['last_name'].widget.attrs['placeholder'] = 'Last name'
        self.fields['email'].widget.attrs['placeholder'] = 'Email'
        self.fields['password1'].widget.attrs['placeholder'] = 'Password'
        self.fields['password2'].widget.attrs['placeholder'] = 'Confirm Password'
        self.fields['password1'].widget.attrs['id'] = 'password1'
        self.fields['password2'].widget.attrs['id'] = 'password2'
        self.fields['password1'].help_text = ''
        self.fields['password2'].help_text = ''
        self.fields['password2'].label = 'Confirm Password'

    # Ensure email is unique
    def clean_email(self):
        email = self.cleaned_data['email']
        if User.objects.filter(email=email).exists():
            raise forms.ValidationError("A user with this email already exists.")
        return email

    # Save user and set role in profile
    def save(self, commit=True):
        user = super().save(commit=False)
        user.first_name = self.cleaned_data['first_name']
        user.last_name = self.cleaned_data['last_name']
        user.email = self.cleaned_data['email']
        email_prefix = user.email.split('@')[0]
        base_username = email_prefix[:30].replace('.', '_').replace('@', '_')
        username = base_username
        counter = 1
        while User.objects.filter(username=username).exists():
            username = f"{base_username}_{counter}"
            counter += 1
        user.username = username
        if commit:
            user.save()
            profile = user.userprofile
            profile.role = self.cleaned_data['role']
            profile.save()
        return user

# ProfileForm: Form for updating user profile
class ProfileForm(forms.ModelForm):
    first_name = forms.CharField(max_length=30, required=True)
    last_name = forms.CharField(max_length=30, required=True)
    email = forms.EmailField(required=True)
    
    class Meta:
        model = UserProfile
        fields = ['first_name', 'last_name', 'email', 'phone', 'bio']
        
    def __init__(self, *args, **kwargs):
        self.user = kwargs.pop('user', None)
        super().__init__(*args, **kwargs)
        if self.user:
            self.fields['first_name'].initial = self.user.first_name
            self.fields['last_name'].initial = self.user.last_name
            self.fields['email'].initial = self.user.email
        self.fields['phone'].required = False
        self.fields['bio'].required = False
        for field_name, field in self.fields.items():
            field.widget.attrs['class'] = 'form-control'
            
        # Hide resume field for recruiters
        if 'resume' in self.fields:
            del self.fields['resume']

    # Save profile and update user fields
    def save(self, commit=True):
        profile = super().save(commit=False)
        if self.user:
            self.user.first_name = self.cleaned_data['first_name']
            self.user.last_name = self.cleaned_data['last_name']
            self.user.email = self.cleaned_data['email']
            if commit:
                self.user.save()
                # Handle resume upload
                resume = self.cleaned_data.get('resume')
                if resume:
                    profile.resume = resume
                    profile.original_resume_name = resume.name
                profile.save()
        return profile

# EmailAuthenticationForm: Custom login form using email
class EmailAuthenticationForm(forms.Form):
    email = forms.EmailField(widget=forms.EmailInput(attrs={'class': 'form-control', 'placeholder': 'Email'}))
    password = forms.CharField(widget=forms.PasswordInput(attrs={'class': 'form-control', 'placeholder': 'Password', 'id': 'password'}))

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.label_suffix = ''

    # Authenticate user by email and password
    def clean(self):
        cleaned_data = super().clean()
        email = cleaned_data.get('email')
        password = cleaned_data.get('password')
        
        if email and password:
            from django.contrib.auth import authenticate
            user = authenticate(email=email, password=password)
            if user is None:
                raise forms.ValidationError("Invalid email or password.")
            cleaned_data['user'] = user
        return cleaned_data

# ProfileEducationForm: Form for editing education in user profile
class ProfileEducationForm(EducationDetailForm):
    pass

# ProfileWorkExperienceForm: Form for editing work experience in user profile
class ProfileWorkExperienceForm(forms.ModelForm):
    start_date = forms.DateField(widget=forms.DateInput(attrs={'class': 'form-control datepicker', 'type': 'date'}), required=True)
    end_date = forms.DateField(widget=forms.DateInput(attrs={'class': 'form-control datepicker', 'type': 'date'}), required=False)

    class Meta:
        model = WorkExperience
        fields = ['position', 'company', 'location', 'currently_working', 'start_date', 'end_date', 'description']
        widgets = {
            'position': forms.TextInput(attrs={'class': 'form-control', 'placeholder': 'Job Title'}),
            'company': forms.TextInput(attrs={'class': 'form-control', 'placeholder': 'Company'}),
            'currently_working': forms.CheckboxInput(attrs={'class': 'form-check-input'}),
            'description': forms.Textarea(attrs={'class': 'form-control', 'rows': 2, 'placeholder': 'Description'}),
        }

    # Custom validation for end date
    def clean(self):
        cleaned_data = super().clean()
        currently_working = cleaned_data.get('currently_working')
        end_date = cleaned_data.get('end_date')
        if not currently_working and not end_date:
            self.add_error('end_date', "End date is required if you're not currently working here.")
        return cleaned_data

# Model formset for editing education in user profile
ProfileEducationFormSet = modelformset_factory(
    EducationDetail,
    form=ProfileEducationForm, formset=PublicModelFormSet,
    extra=1,
    can_delete=True
)
