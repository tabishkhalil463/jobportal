import re
from html import unescape

from django.utils.html import strip_tags


DEMO_EMPLOYER_USERNAME = "jobportal_demo_employer"


def listing_text(value):
    value = re.sub(r"</(?:p|div|h[1-6])\s*>", "\n\n", value, flags=re.I)
    value = re.sub(r"</li\s*>|<br\s*/?>", "\n", value, flags=re.I)
    return unescape(strip_tags(value)).strip()


def requirement_items(value):
    text = listing_text(value)
    lines = re.split(r"\r?\n|\s+(?=[•▪‣]\s*)", text)
    items = (re.sub(r"^(?:[•▪‣]|[-*]\s+|\d+[.)]\s+)\s*", "", line.strip()) for line in lines)
    return [item for item in items if item]
