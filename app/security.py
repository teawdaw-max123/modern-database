"""Permission resolution and access-control helpers."""
from functools import wraps

from flask import abort
from flask_login import current_user

from .models import Permission, Section


class Eff:
    """Effective permission for a user on a section."""

    __slots__ = ("view", "edit", "manage")

    def __init__(self, view=False, edit=False, manage=False):
        self.view = view
        self.edit = edit
        self.manage = manage


_ALL = Eff(True, True, True)
_NONE = Eff(False, False, False)


def effective_permission(user, section: Section) -> Eff:
    """Walk up the tree to the nearest ancestor with an explicit grant.

    Admins implicitly have full rights everywhere.
    """
    if user.is_admin:
        return _ALL
    node = section
    while node is not None:
        p = Permission.query.filter_by(user_id=user.id, section_id=node.id).first()
        if p:
            return Eff(p.can_view, p.can_edit, p.can_manage)
        node = node.parent
    return _NONE


def require_view(user, section):
    if not effective_permission(user, section).view:
        abort(403)


def require_edit(user, section):
    if not effective_permission(user, section).edit:
        abort(403)


def require_manage(user, section):
    if not effective_permission(user, section).manage:
        abort(403)


def entry_sections(user):
    """Top-level sections a user can see in navigation.

    Admin -> all real roots. Others -> sections explicitly granted to them,
    minus any that are nested inside another granted section (shown once).
    """
    if user.is_admin:
        return (
            Section.query.filter_by(parent_id=None)
            .order_by(Section.sort_order, Section.name)
            .all()
        )

    perms = Permission.query.filter_by(user_id=user.id, can_view=True).all()
    granted_ids = {p.section_id for p in perms}
    tops = []
    for p in perms:
        sec = Section.query.get(p.section_id)
        if sec is None:
            continue
        anc = sec.parent
        nested = False
        while anc is not None:
            if anc.id in granted_ids:
                nested = True
                break
            anc = anc.parent
        if not nested:
            tops.append(sec)
    return sorted(tops, key=lambda s: (s.sort_order, s.name))


def admin_required(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        if not current_user.is_authenticated or not current_user.is_admin:
            abort(403)
        return f(*args, **kwargs)

    return wrapper
