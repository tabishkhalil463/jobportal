from django import template
from jobs.forms import PAKISTANI_UNIVERSITIES, DEGREES

register = template.Library()

# Adds a space after each comma in a string
@register.filter
def add_comma_space(value):
    if isinstance(value, str):
        return value.replace(',', ', ')
    return value

# Removes duplicate skills from a comma-separated string
@register.filter
def unique_skills(value):
    if isinstance(value, str):
        skills = [s.strip() for s in value.split(',') if s.strip()]
        seen = set()
        unique = []
        for skill in skills:
            if skill not in seen:
                unique.append(skill)
                seen.add(skill)
        return ', '.join(unique)
    return value

# Converts a university code to its full name
@register.filter
def university_full_name(code):
    for k, v in PAKISTANI_UNIVERSITIES:
        if k == code:
            return v
    return code  # fallback to code if not found

# Converts a degree code to its full name
@register.filter
def degree_full_name(code):
    for k, v in DEGREES:
        if k == code:
            return v
    return code  # fallback to code if not found 