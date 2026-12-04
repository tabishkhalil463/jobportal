import uuid
from django.db import migrations, models
from django.utils.text import slugify


def backfill(apps, schema_editor):
    alias = schema_editor.connection.alias
    for name in NAMES:
        model = apps.get_model("jobs", name)
        for pk in model.objects.using(alias).filter(public_id__isnull=True).values_list("pk", flat=True).iterator(chunk_size=1000):
            model.objects.using(alias).filter(pk=pk, public_id__isnull=True).update(public_id=uuid.uuid4())
    Company = apps.get_model("jobs", "Company")
    Job = apps.get_model("jobs", "Job")
    for job in Job.objects.using(alias).all().iterator(chunk_size=1000):
        company, _ = Company.objects.using(alias).get_or_create(name=job.company, defaults={"slug": slugify(job.company)[:200] or "company"})
        Job.objects.using(alias).filter(pk=job.pk).update(company_record_id=company.pk, slug=slugify(job.title)[:200] or "job")


NAMES = ['candidateapplication', 'educationdetail', 'job', 'jobapplication', 'jobcategory', 'savedjob', 'userprofile', 'workexperience']

class Migration(migrations.Migration):
    dependencies = [("jobs", "0024_company_candidateapplication_public_id_and_more")]
    operations = [migrations.RunPython(backfill, migrations.RunPython.noop)] + [
        migrations.AlterField(model_name=name, name="public_id", field=models.UUIDField(default=uuid.uuid4, unique=True, editable=False))
        for name in NAMES
    ]
