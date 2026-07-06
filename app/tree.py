import uuid
from pathlib import Path

from flask import (
    Blueprint, render_template, request, redirect, url_for, flash, abort,
    current_app, send_from_directory,
)
from flask_login import login_required, current_user
from werkzeug.utils import secure_filename

from .extensions import db
from .models import Section, Article, Attachment
from .render import render_article_body, referenced_image_ids
from .security import (
    effective_permission, require_view, require_edit, require_manage,
    entry_sections, admin_required,
)

bp = Blueprint("tree", __name__)

IMAGE_TYPES = {"image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml"}


def _get_section_or_404(section_id):
    sec = db.session.get(Section, section_id)
    if sec is None:
        abort(404)
    return sec


def _get_article_or_404(article_id):
    art = db.session.get(Article, article_id)
    if art is None:
        abort(404)
    return art


@bp.route("/")
@login_required
def dashboard():
    roots = entry_sections(current_user)
    return render_template("dashboard.html", roots=roots)


@bp.route("/section/<int:section_id>")
@login_required
def view_section(section_id):
    sec = _get_section_or_404(section_id)
    require_view(current_user, sec)
    perm = effective_permission(current_user, sec)

    # Children visible to this user
    if current_user.is_admin:
        children = sec.children
    else:
        children = [c for c in sec.children
                    if effective_permission(current_user, c).view]
    return render_template(
        "section.html", section=sec, children=children,
        articles=sec.articles, perm=perm,
    )


@bp.route("/section/create-root", methods=["POST"])
@login_required
@admin_required
def create_root():
    name = (request.form.get("name") or "").strip()
    if not name:
        flash("Укажите название ветки.", "error")
        return redirect(url_for("tree.dashboard"))
    sec = Section(name=name, parent_id=None,
                  icon=(request.form.get("icon") or "📁").strip()[:16] or "📁",
                  description=(request.form.get("description") or "").strip())
    db.session.add(sec)
    db.session.commit()
    flash("Ветка создана.", "info")
    return redirect(url_for("tree.view_section", section_id=sec.id))


@bp.route("/section/<int:section_id>/add-subsection", methods=["POST"])
@login_required
def add_subsection(section_id):
    parent = _get_section_or_404(section_id)
    require_manage(current_user, parent)
    name = (request.form.get("name") or "").strip()
    if not name:
        flash("Укажите название подраздела.", "error")
        return redirect(url_for("tree.view_section", section_id=parent.id))
    sec = Section(name=name, parent_id=parent.id,
                  icon=(request.form.get("icon") or "📁").strip()[:16] or "📁",
                  description=(request.form.get("description") or "").strip())
    db.session.add(sec)
    db.session.commit()
    flash("Подраздел добавлен.", "info")
    return redirect(url_for("tree.view_section", section_id=sec.id))


@bp.route("/section/<int:section_id>/edit", methods=["POST"])
@login_required
def edit_section(section_id):
    sec = _get_section_or_404(section_id)
    require_edit(current_user, sec)
    sec.name = (request.form.get("name") or sec.name).strip()
    sec.icon = (request.form.get("icon") or sec.icon or "📁").strip()[:16] or "📁"
    sec.description = (request.form.get("description") or "").strip()
    db.session.commit()
    flash("Раздел обновлён.", "info")
    return redirect(url_for("tree.view_section", section_id=sec.id))


@bp.route("/section/<int:section_id>/delete", methods=["POST"])
@login_required
def delete_section(section_id):
    sec = _get_section_or_404(section_id)
    require_manage(current_user, sec)
    parent_id = sec.parent_id
    _delete_section_files(sec)
    db.session.delete(sec)
    db.session.commit()
    flash("Раздел удалён.", "info")
    if parent_id:
        return redirect(url_for("tree.view_section", section_id=parent_id))
    return redirect(url_for("tree.dashboard"))


@bp.route("/section/<int:section_id>/move", methods=["POST"])
@login_required
def move_section(section_id):
    """Drag-and-drop move/reorder. JSON: {target_id, position}.

    position: 'inside' (become child of target) | 'before' | 'after' (sibling of target).
    """
    sec = _get_section_or_404(section_id)
    data = request.get_json(silent=True) or {}
    target_id = data.get("target_id")
    position = data.get("position", "inside")
    if position not in ("inside", "before", "after"):
        abort(400)

    target = db.session.get(Section, target_id) if target_id else None
    if target is None:
        abort(400)
    if target.id == sec.id:
        abort(400)

    new_parent = target if position == "inside" else target.parent

    # Prevent cycles: a section cannot be moved inside itself or its descendants.
    node = new_parent
    while node is not None:
        if node.id == sec.id:
            abort(400)
        node = node.parent

    # Permissions: need manage on the section itself and on the destination.
    if not current_user.is_admin:
        if not effective_permission(current_user, sec).manage:
            abort(403)
        if new_parent is None:
            abort(403)  # only admin may place a section at the root level
        if not effective_permission(current_user, new_parent).manage:
            abort(403)

    sec.parent_id = new_parent.id if new_parent else None

    # Rebuild sibling order under the destination parent.
    new_parent_id = new_parent.id if new_parent else None
    siblings = (
        Section.query.filter_by(parent_id=new_parent_id)
        .order_by(Section.sort_order, Section.name).all()
    )
    siblings = [s for s in siblings if s.id != sec.id]
    if position == "inside":
        siblings.append(sec)
    else:
        idx = next((i for i, s in enumerate(siblings) if s.id == target.id), len(siblings))
        if position == "after":
            idx += 1
        siblings.insert(idx, sec)
    for i, s in enumerate(siblings):
        s.sort_order = i

    db.session.commit()
    return {"ok": True}


def _delete_section_files(sec):
    """Remove attachment files on disk for a section subtree before DB cascade."""
    for art in sec.articles:
        for att in art.attachments:
            _remove_file(att.stored_name)
    for child in sec.children:
        _delete_section_files(child)


# ---------------- Articles ----------------

@bp.route("/section/<int:section_id>/article/new", methods=["GET", "POST"])
@login_required
def new_article(section_id):
    sec = _get_section_or_404(section_id)
    require_manage(current_user, sec)
    if request.method == "POST":
        title = (request.form.get("title") or "").strip()
        if not title:
            flash("Укажите название статьи.", "error")
            return render_template("article_form.html", section=sec, article=None)
        art = Article(
            section_id=sec.id,
            title=title,
            description=request.form.get("description") or "",
            tags=(request.form.get("tags") or "").strip(),
            created_by=current_user.id,
        )
        db.session.add(art)
        db.session.commit()
        _save_uploads(art)
        db.session.commit()
        flash("Статья создана.", "info")
        return redirect(url_for("tree.view_article", article_id=art.id))
    return render_template("article_form.html", section=sec, article=None)


@bp.route("/article/<int:article_id>")
@login_required
def view_article(article_id):
    art = _get_article_or_404(article_id)
    require_view(current_user, art.section)
    perm = effective_permission(current_user, art.section)
    body_html = render_article_body(art)
    inline_ids = referenced_image_ids(art.description)
    return render_template("article.html", article=art, perm=perm,
                           body_html=body_html, inline_ids=inline_ids)


@bp.route("/article/<int:article_id>/edit", methods=["GET", "POST"])
@login_required
def edit_article(article_id):
    art = _get_article_or_404(article_id)
    require_edit(current_user, art.section)
    if request.method == "POST":
        art.title = (request.form.get("title") or art.title).strip()
        art.description = request.form.get("description") or ""
        art.tags = (request.form.get("tags") or "").strip()
        _save_uploads(art)
        db.session.commit()
        flash("Статья обновлена.", "info")
        return redirect(url_for("tree.view_article", article_id=art.id))
    return render_template("article_form.html", section=art.section, article=art)


@bp.route("/article/<int:article_id>/delete", methods=["POST"])
@login_required
def delete_article(article_id):
    art = _get_article_or_404(article_id)
    require_manage(current_user, art.section)
    section_id = art.section_id
    for att in art.attachments:
        _remove_file(att.stored_name)
    db.session.delete(art)
    db.session.commit()
    flash("Статья удалена.", "info")
    return redirect(url_for("tree.view_section", section_id=section_id))


# ---------------- Attachments ----------------

def _save_uploads(article):
    files = request.files.getlist("files")
    upload_dir = current_app.config["UPLOAD_DIR"]
    for f in files:
        if not f or not f.filename:
            continue
        original = secure_filename(f.filename) or "file"
        ext = Path(original).suffix
        stored = f"{uuid.uuid4().hex}{ext}"
        f.save(Path(upload_dir) / stored)
        path = Path(upload_dir) / stored
        att = Attachment(
            article_id=article.id,
            original_name=original,
            stored_name=stored,
            content_type=f.mimetype,
            size=path.stat().st_size if path.exists() else 0,
            is_image=(f.mimetype in IMAGE_TYPES),
        )
        db.session.add(att)


def _remove_file(stored_name):
    upload_dir = current_app.config["UPLOAD_DIR"]
    path = Path(upload_dir) / stored_name
    try:
        if path.exists():
            path.unlink()
    except OSError:
        pass


@bp.route("/attachment/<int:attachment_id>")
@login_required
def get_attachment(attachment_id):
    att = db.session.get(Attachment, attachment_id)
    if att is None:
        abort(404)
    require_view(current_user, att.article.section)
    return send_from_directory(
        current_app.config["UPLOAD_DIR"], att.stored_name,
        download_name=att.original_name,
        as_attachment=not att.is_image,
    )


@bp.route("/attachment/<int:attachment_id>/delete", methods=["POST"])
@login_required
def delete_attachment(attachment_id):
    att = db.session.get(Attachment, attachment_id)
    if att is None:
        abort(404)
    require_edit(current_user, att.article.section)
    article_id = att.article_id
    _remove_file(att.stored_name)
    db.session.delete(att)
    db.session.commit()
    flash("Вложение удалено.", "info")
    return redirect(url_for("tree.edit_article", article_id=article_id))
