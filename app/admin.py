from flask import (
    Blueprint, render_template, request, redirect, url_for, flash, abort,
)
from flask_login import login_required, current_user

from .extensions import db
from .models import User, Section, Permission
from .security import admin_required

bp = Blueprint("admin", __name__, url_prefix="/admin")


@bp.before_request
@login_required
@admin_required
def restrict_to_admin():
    pass


@bp.route("/users")
def users():
    all_users = User.query.order_by(User.is_admin.desc(), User.username).all()
    return render_template("admin_users.html", users=all_users)


@bp.route("/users/new", methods=["GET", "POST"])
def new_user():
    if request.method == "POST":
        username = (request.form.get("username") or "").strip()
        full_name = (request.form.get("full_name") or "").strip()
        password = request.form.get("password") or ""

        if not username:
            flash("Укажите логин.", "error")
        elif User.query.filter_by(username=username).first():
            flash("Такой логин уже существует.", "error")
        elif len(password) < 10:
            flash("Пароль должен быть не короче 10 символов.", "error")
        else:
            user = User(
                username=username,
                full_name=full_name,
                is_admin=False,        # only one admin; new users are regular
                enabled=True,
            )
            user.set_password(password)
            db.session.add(user)
            db.session.commit()
            flash(f"Пользователь «{username}» создан.", "info")
            return redirect(url_for("admin.permissions", user_id=user.id))
    return render_template("admin_user_form.html", user=None)


@bp.route("/users/<int:user_id>/edit", methods=["GET", "POST"])
def edit_user(user_id):
    user = db.session.get(User, user_id)
    if user is None:
        abort(404)
    if user.is_admin:
        flash("Учётную запись администратора нельзя редактировать здесь.", "error")
        return redirect(url_for("admin.users"))

    if request.method == "POST":
        user.full_name = (request.form.get("full_name") or "").strip()
        user.enabled = request.form.get("enabled") == "on"
        new_password = request.form.get("password") or ""
        if new_password:
            if len(new_password) < 10:
                flash("Пароль должен быть не короче 10 символов.", "error")
                return render_template("admin_user_form.html", user=user)
            user.set_password(new_password)
        db.session.commit()
        flash("Пользователь обновлён.", "info")
        return redirect(url_for("admin.users"))
    return render_template("admin_user_form.html", user=user)


@bp.route("/users/<int:user_id>/delete", methods=["POST"])
def delete_user(user_id):
    user = db.session.get(User, user_id)
    if user is None:
        abort(404)
    if user.is_admin:
        flash("Администратора удалить нельзя.", "error")
        return redirect(url_for("admin.users"))
    db.session.delete(user)
    db.session.commit()
    flash("Пользователь удалён.", "info")
    return redirect(url_for("admin.users"))


@bp.route("/users/<int:user_id>/permissions", methods=["GET", "POST"])
def permissions(user_id):
    user = db.session.get(User, user_id)
    if user is None:
        abort(404)
    if user.is_admin:
        flash("Администратор имеет полный доступ ко всему.", "info")
        return redirect(url_for("admin.users"))

    sections = _all_sections_ordered()

    if request.method == "POST":
        # Rebuild this user's permissions from the submitted form.
        Permission.query.filter_by(user_id=user.id).delete()
        for sec in sections:
            view = request.form.get(f"view_{sec.id}") == "on"
            edit = request.form.get(f"edit_{sec.id}") == "on"
            manage = request.form.get(f"manage_{sec.id}") == "on"
            if view or edit or manage:
                db.session.add(Permission(
                    user_id=user.id, section_id=sec.id,
                    can_view=view or edit or manage,  # edit/manage imply view
                    can_edit=edit, can_manage=manage,
                ))
        db.session.commit()
        flash("Права сохранены.", "info")
        return redirect(url_for("admin.users"))

    current = {
        p.section_id: p
        for p in Permission.query.filter_by(user_id=user.id).all()
    }
    return render_template(
        "admin_permissions.html", user=user, sections=sections, current=current,
    )


def _all_sections_ordered():
    """Flatten the section tree depth-first with a depth marker for indentation."""
    roots = (
        Section.query.filter_by(parent_id=None)
        .order_by(Section.sort_order, Section.name)
        .all()
    )
    ordered = []

    def walk(node, depth):
        node.depth = depth  # transient attribute for the template
        ordered.append(node)
        for child in node.children:
            walk(child, depth + 1)

    for r in roots:
        walk(r, 0)
    return ordered
