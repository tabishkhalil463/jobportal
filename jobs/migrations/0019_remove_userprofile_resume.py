from django.db import migrations

class Migration(migrations.Migration):

    dependencies = [
        ('jobs', '0018_userprofile_original_resume_name'),
    ]

    operations = [
        migrations.RemoveField(
            model_name='userprofile',
            name='resume',
        ),
    ] 