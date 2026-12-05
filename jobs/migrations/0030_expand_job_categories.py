from django.db import migrations

CATEGORIES = (
    "Accounting", "Administration", "Agriculture", "Architecture", "Banking",
    "Business Development", "Construction", "Consulting", "Data and Analytics",
    "Hospitality", "Insurance", "Legal", "Logistics and Supply Chain", "Manufacturing",
    "Media and Communications", "Operations", "Product Management", "Project Management",
    "Quality Assurance", "Real Estate", "Research and Development", "Retail",
    "Science", "Security", "Social Services", "Telecommunications", "Transportation",
    "Travel and Tourism", "Writing and Translation",
)


def populate(apps, schema_editor):
    category = apps.get_model("jobs", "JobCategory")
    for name in CATEGORIES:
        category.objects.using(schema_editor.connection.alias).get_or_create(name=name)


class Migration(migrations.Migration):
    dependencies = [("jobs", "0029_alter_job_currency")]
    operations = [migrations.RunPython(populate, migrations.RunPython.noop)]
