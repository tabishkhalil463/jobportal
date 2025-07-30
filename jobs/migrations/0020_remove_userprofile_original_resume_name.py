from django.db import migrations

class Migration(migrations.Migration):

    dependencies = [
        ('jobs', '0019_remove_userprofile_resume'),
    ]

    operations = [
        migrations.RemoveField(
            model_name='userprofile',
            name='original_resume_name',
        ),
    ] 