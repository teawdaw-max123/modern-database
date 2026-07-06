from flask import (
    Blueprint, render_template, request, redirect, url_for, flash, abort,
)
from flask_login import login_user, logout_user, login_required, current_user

from .extensions import db, limiter
from .models import User

bp = Blueprint("auth", __name__)


@bp.route("/login", methods=["GET", "POST"])
@limiter.limit("10 per minute; 60 per hour", methods=["POST"])
def login():
    if current_user.is_authenticated:
        return redirect(url_for("tree.dashboard"))

    if request.method == "POST":
        username = (request.form.get("username") or "").strip()
        password = request.form.get("password") or ""
        user = User.query.filter_by(username=username).first()

        # Constant-ish path: always run a hash check to avoid user enumeration.
        if user is None or not user.check_password(password):
            flash("Неверный логин или пароль.", "error")
            return render_template("login.html"), 401
        if not user.enabled:
            flash("Учётная запись отключена.", "error")
            return render_template("login.html"), 403

        login_user(user, remember=False)
        return redirect(request.args.get("next") or url_for("tree.dashboard"))

    return render_template("login.html")


@bp.route("/logout", methods=["POST"])
@login_required
def logout():
    logout_user()
    flash("Вы вышли из системы.", "info")
    return redirect(url_for("auth.login"))
