from django.core.management.base import BaseCommand
from jobs.models import JobCategory

class Command(BaseCommand):
    help = 'Populates JobCategory with default categories'

    def handle(self, *args, **kwargs):
        categories = [
            'Information Technology',
            'Finance',
            'Marketing',
            'Human Resources',
            'Engineering',
            'Healthcare',
            'Education',
            'Sales',
            'Design',
            'Customer Service',
            'Accounting', 'Administration', 'Agriculture', 'Architecture', 'Banking',
            'Business Development', 'Construction', 'Consulting', 'Data and Analytics',
            'Hospitality', 'Insurance', 'Legal', 'Logistics and Supply Chain', 'Manufacturing',
            'Media and Communications', 'Operations', 'Product Management', 'Project Management',
            'Quality Assurance', 'Real Estate', 'Research and Development', 'Retail',
            'Science', 'Security', 'Social Services', 'Telecommunications', 'Transportation',
            'Travel and Tourism', 'Writing and Translation',
        ]
        
        for category_name in categories:
            JobCategory.objects.get_or_create(name=category_name)
        
        self.stdout.write(self.style.SUCCESS('Successfully populated job categories'))
