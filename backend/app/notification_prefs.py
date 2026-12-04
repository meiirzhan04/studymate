"""Student notification preferences.

A category switched off stops new in-app notifications of that category from being created.
<<<<<<< ours
`email` switches off automatic and manual e-mail delivery. `advisor_consent` must be True before
an advisor or curator is copied on risk e-mails; it is never implied by saving an address.
=======
`email` switches off automatic and manual e-mail delivery. Advisors are never copied on student e-mails.
>>>>>>> theirs
"""
from __future__ import annotations

from typing import Optional

# Notification types that belong to each switchable category
CATEGORY_TYPES: dict[str, tuple[str, ...]] = {
    "attendance": ("low_attendance",),
    "grades": ("low_grade", "grade_posted"),
    "deadlines": ("missed_deadline",),
    "goals": ("goal",),
}
PREF_FIELDS = ("attendance", "grades", "deadlines", "goals", "email")
<<<<<<< ours
DEFAULTS: dict[str, bool] = {**{field: True for field in PREF_FIELDS}, "advisor_consent": False}
=======
DEFAULTS: dict[str, bool] = {field: True for field in PREF_FIELDS}
>>>>>>> theirs

_TYPE_TO_CATEGORY = {ntype: category for category, types in CATEGORY_TYPES.items() for ntype in types}


def category_for(ntype: str) -> Optional[str]:
    """The switchable category of a notification type; None means it is always created."""
    return _TYPE_TO_CATEGORY.get(ntype)


def from_row(row: Optional[dict]) -> dict[str, bool]:
    """Preferences as booleans; a student without a saved row keeps the defaults."""
    if not row:
        return dict(DEFAULTS)
    return {key: bool(row.get(key, DEFAULTS[key])) for key in DEFAULTS}


def to_row(prefs: dict[str, bool]) -> tuple[int, ...]:
<<<<<<< ours
    """Column values in the order of PREF_FIELDS + advisor_consent, as 0/1 integers."""
    merged = {**DEFAULTS, **prefs}
    return tuple(1 if merged[key] else 0 for key in (*PREF_FIELDS, "advisor_consent"))
=======
    """Column values in the order of PREF_FIELDS, as 0/1 integers."""
    merged = {**DEFAULTS, **prefs}
    return tuple(1 if merged[key] else 0 for key in PREF_FIELDS)
>>>>>>> theirs
