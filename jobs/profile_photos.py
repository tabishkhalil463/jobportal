import uuid
from functools import partial
from io import BytesIO
from pathlib import PurePosixPath

from PIL import Image, ImageOps, UnidentifiedImageError
from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.db import transaction
from django.http import FileResponse, JsonResponse
from django.urls import reverse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from .models import UserProfile, delete_profile_photo_files

PHOTO_MAX_BYTES = 5 * 1024 * 1024
PHOTO_MAX_PIXELS = 20_000_000


def photo_url(profile):
    if not profile or not profile.photo:
        return None
    return f"{reverse('profile_photo_api')}?v={PurePosixPath(profile.photo.name).stem}"


def normalized_photo(upload, *, square=False):
    if not upload or upload.size > PHOTO_MAX_BYTES:
        raise ValueError("Choose an image up to 5 MB.")
    try:
        with Image.open(upload, formats=["JPEG", "PNG", "WEBP"]) as image:
            if getattr(image, "is_animated", False) or image.width * image.height > PHOTO_MAX_PIXELS:
                raise ValueError("Choose a still image smaller than 20 megapixels.")
            if square and (image.width != image.height or image.width < 64):
                raise ValueError("Crop the image to a square at least 64 pixels wide.")
            pixels = ImageOps.exif_transpose(image).convert("RGBA")
            pixels.thumbnail((320, 320) if square else (1600, 1600), Image.Resampling.LANCZOS)
            output = Image.new("RGB", pixels.size, "white")
            output.paste(pixels, mask=pixels.getchannel("A"))
            encoded = BytesIO()
            output.save(encoded, "JPEG", quality=88)
            return ContentFile(encoded.getvalue())
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ValueError("Choose a valid JPEG, PNG or WebP image.") from exc


@require_http_methods(["GET", "HEAD", "POST"])
@never_cache
def profile_photo_api(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Sign in to manage your profile photo."}, status=401)
    if request.method in {"GET", "HEAD"}:
        profile = getattr(request.user, "userprofile", None)
        if profile:
            field = profile.photo_original if request.GET.get("original") == "1" else profile.photo
            if field:
                try:
                    response = FileResponse(field.open("rb"), content_type="image/jpeg")
                except FileNotFoundError:
                    pass
                else:
                    response["X-Content-Type-Options"] = "nosniff"
                    return response
        return JsonResponse({"error": "Profile photo unavailable."}, status=404)

    action = request.POST.get("action")
    if action not in {"save", "remove"}:
        return JsonResponse({"error": "Choose a valid photo action."}, status=400)
    if action == "save":
        try:
            avatar = normalized_photo(request.FILES.get("photo"), square=True)
            original = normalized_photo(request.FILES.get("original"))
        except ValueError as exc:
            return JsonResponse({"error": str(exc)}, status=400)

    written = []
    try:
        with transaction.atomic():
            if get_user_model().objects.select_for_update().filter(pk=request.user.pk).first() is None:
                return JsonResponse({"error": "Sign in to manage your profile photo."}, status=401)
            profile = UserProfile.objects.select_for_update().filter(user=request.user).first()
            if not profile:
                return JsonResponse({"error": "Profile unavailable."}, status=404)
            old = [(field.storage, field.name) for field in (profile.photo, profile.photo_original) if field]
            if action == "save":
                name = f"{uuid.uuid4().hex}.jpg"
                profile.photo.save(name, avatar, save=False)
                written.append((profile.photo.storage, profile.photo.name))
                profile.photo_original.save(name, original, save=False)
                written.append((profile.photo_original.storage, profile.photo_original.name))
            else:
                profile.photo = profile.photo_original = ""
            profile.save(update_fields=["photo", "photo_original"])
    except Exception:
        delete_profile_photo_files(written)
        raise
    transaction.on_commit(partial(delete_profile_photo_files, old))
    return JsonResponse({"photo": photo_url(profile)})
