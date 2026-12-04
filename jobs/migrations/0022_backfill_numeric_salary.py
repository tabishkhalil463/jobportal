import re
from decimal import Decimal

from django.db import migrations


def backfill(apps, schema_editor):
    Job = apps.get_model("jobs", "Job")
    for job in Job.objects.using(schema_editor.connection.alias).filter(salary_amount__isnull=True).iterator():
        value = job.salary.strip()
        if re.fullmatch(r"(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?", value):
            amount = Decimal(value.replace(",", ""))
            if amount <= Decimal("999999999999.99"):
                Job.objects.using(schema_editor.connection.alias).filter(pk=job.pk).update(salary_amount=amount)


class Migration(migrations.Migration):
    dependencies = [("jobs", "0021_job_experience_level_job_salary_amount_job_workplace_and_more")]
    operations = [migrations.RunPython(backfill, migrations.RunPython.noop)]
