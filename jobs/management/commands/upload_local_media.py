from pathlib import Path

from django.conf import settings
from django.core.files import File
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Copy existing local media to configured Supabase storage without deleting originals."

    def add_arguments(self, parser):
        parser.add_argument("--source", default=str(settings.MEDIA_ROOT))
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **options):
        if not getattr(settings, "STORAGES", {}).get("default", {}).get("BACKEND", "").startswith("storages.backends.s3"):
            raise CommandError("Enable Supabase storage before copying media.")
        source = Path(options["source"]).resolve()
        if not source.is_dir():
            raise CommandError("Source must be an existing local media directory.")
        count = 0
        for path in sorted(source.rglob("*")):
            if not path.is_file() or path.is_symlink():
                continue
            if not path.resolve().is_relative_to(source):
                raise CommandError("A source file resolves outside the media directory.")
            name = path.relative_to(source).as_posix()
            if options["dry_run"]:
                self.stdout.write(f"Would copy: {name}")
                count += 1
                continue
            if default_storage.exists(name):
                self.stdout.write(f"Already exists: {name}")
                continue
            with path.open("rb") as stream:
                saved = default_storage.save(name, File(stream))
            if saved != name:
                raise CommandError("Storage renamed a file; stop and resolve the conflict before continuing.")
            count += 1
        self.stdout.write(self.style.SUCCESS(f"{'Would copy' if options['dry_run'] else 'Copied'} {count} files. Local files were retained."))
