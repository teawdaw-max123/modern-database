import secrets
import string

from flask import Flask, render_template

from config import Config
from .extensions import db, login_manager, csrf, limiter


def create_app(config_object=Config):
    app = Flask(__name__)
    app.config.from_object(config_object)

    db.init_app(app)
    login_manager.init_app(app)
    csrf.init_app(app)
    limiter.init_app(app)

    login_manager.login_view = "auth.login"
    login_manager.login_message = "Пожалуйста, войдите в систему."

    from .models import User
    from .security import entry_sections
    from flask_login import current_user

    @login_manager.user_loader
    def load_user(user_id):
        return db.session.get(User, int(user_id))

    from .security import effective_permission

    @app.context_processor
    def inject_nav():
        # Sidebar tree, available on every authenticated page.
        if not current_user.is_authenticated:
            return {"nav_roots": [], "nav_manage_ids": set()}
        roots = entry_sections(current_user)
        manage_ids = set()

        def walk(sec):
            if effective_permission(current_user, sec).manage:
                manage_ids.add(sec.id)
            for child in sec.children:
                walk(child)

        for r in roots:
            walk(r)
        return {"nav_roots": roots, "nav_manage_ids": manage_ids}

    # Blueprints
    from .auth import bp as auth_bp
    from .tree import bp as tree_bp
    from .admin import bp as admin_bp
    from .search import bp as search_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(tree_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(search_bp)

    register_security_headers(app)
    register_error_handlers(app)

    return app


def register_security_headers(app):
    @app.after_request
    def set_headers(resp):
        # Strict-ish CSP: everything from same origin, no inline scripts.
        resp.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data:; object-src 'none'; "
            "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
        )
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Referrer-Policy", "same-origin")
        resp.headers.setdefault(
            "Permissions-Policy", "geolocation=(), microphone=(), camera=()"
        )
        if app.config.get("SESSION_COOKIE_SECURE"):
            resp.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        return resp


def register_error_handlers(app):
    @app.errorhandler(403)
    def forbidden(e):
        return render_template("error.html", code=403,
                               message="Доступ запрещён."), 403

    @app.errorhandler(404)
    def not_found(e):
        return render_template("error.html", code=404,
                               message="Страница не найдена."), 404

    @app.errorhandler(413)
    def too_large(e):
        return render_template("error.html", code=413,
                               message="Файл слишком большой."), 413


def _run_light_migrations():
    """Add columns introduced after the first release, for existing SQLite DBs."""
    from sqlalchemy import inspect, text

    engine = db.engine
    insp = inspect(engine)
    if "sections" in insp.get_table_names():
        cols = {c["name"] for c in insp.get_columns("sections")}
        if "icon" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE sections ADD COLUMN icon VARCHAR(16) DEFAULT '📁'"))


def _random_password(length=16):
    alphabet = string.ascii_letters + string.digits + "!@#$%^&*-_"
    return "".join(secrets.choice(alphabet) for _ in range(length))


def init_database(app):
    """Create tables and seed the single admin account if none exists.

    Returns (username, password) when a new admin was created, else None.
    """
    from .models import User
    from config import DATA_DIR

    with app.app_context():
        db.create_all()
        _run_light_migrations()

        if User.query.filter_by(is_admin=True).first() is not None:
            return None

        password = _random_password()
        admin = User(
            username="admin",
            full_name="Администратор",
            is_admin=True,
            enabled=True,
        )
        admin.set_password(password)
        db.session.add(admin)
        db.session.commit()

        creds_file = DATA_DIR / "ADMIN_CREDENTIALS.txt"
        creds_file.write_text(
            "Учётная запись администратора (создана автоматически)\n\n"
            f"Логин:  admin\n"
            f"Пароль: {password}\n"
        )
        creds_file.chmod(0o600)
        return "admin", password
