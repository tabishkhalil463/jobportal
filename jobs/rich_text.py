import re
from html import escape

import nh3

from .listing_content import listing_text

MAX_TEXT_LENGTH = 20000
TAGS = {"p", "br", "h2", "h3", "strong", "b", "em", "i", "u", "s", "strike", "ul", "ol", "li", "a"}


def sanitize_html(value):
    return nh3.clean(
        value, tags=TAGS, attributes={"a": {"href", "title"}, "p": {"class"}, "h2": {"class"}, "h3": {"class"}},
        attribute_filter=lambda tag, name, val: val if name != "class" or re.fullmatch(r"(?:align-(?:left|center|right)|indent-[1-4])(?: (?:align-(?:left|center|right)|indent-[1-4]))?", val) else None,
        url_schemes={"https", "http", "mailto"}, link_rel="noopener noreferrer",
    )


def render_html(value):
    if not re.search(r"</?(?:p|br|h2|h3|strong|b|em|i|u|s|strike|ul|ol|li|a)\b", value, re.I):
        return "".join(f"<p>{escape(paragraph).replace(chr(10), '<br>')}</p>" for paragraph in value.split("\n\n"))
    return sanitize_html(value)


def visible_text(value):
    return listing_text(sanitize_html(value)).replace("\xa0", " ").replace("\u200b", "").strip()


def render_requirements(value):
    if re.search(r"<[a-z][^>]*>", value, re.I):
        return render_html(value)
    from .listing_content import requirement_items
    return "<ul>" + "".join(f"<li>{escape(item)}</li>" for item in requirement_items(value)) + "</ul>"
