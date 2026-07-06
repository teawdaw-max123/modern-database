"""Secure backend API for the Modern Database (ТехКонтроль) React frontend.

Token-based auth (Bearer) so it works cross-origin in dev without cookie/SameSite
pain. Data persists in SQLite (design/../backend/data.db). Swap DATABASE_URL to
PostgreSQL on the server. Seeded with the same demo data the UI shipped with.
"""
import os
import re
import secrets
from datetime import datetime, timezone
from functools import wraps

from flask import Flask, request, jsonify, g, send_from_directory, abort
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# Built React frontend (served by this same app in production).
FRONTEND_DIST = os.environ.get(
    "FRONTEND_DIST",
    os.path.join(BASE_DIR, "..", "design", "figma_make", "dist"),
)

app = Flask(__name__)
app.config["SQLALCHEMY_DATABASE_URI"] = os.environ.get(
    "DATABASE_URL", f"sqlite:///{os.path.join(BASE_DIR, 'data.db')}"
)
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

# Bearer-token auth → no cookies → simple permissive CORS for the dev frontend.
CORS(app, resources={r"/api/*": {"origins": [
    "http://localhost:5173", "http://127.0.0.1:5173",
]}}, allow_headers=["Content-Type", "Authorization"])

db = SQLAlchemy(app)

# In-memory token store {token: user_id}. Fine for a single-process dev/LAN server;
# on the production server back this with the DB or Redis.
TOKENS = {}


# ─── Models ──────────────────────────────────────────────────────────────────
issue_tags = db.Table(
    "issue_tags",
    db.Column("issue_id", db.String, db.ForeignKey("issues.id", ondelete="CASCADE")),
    db.Column("tag_id", db.String, db.ForeignKey("tags.id", ondelete="CASCADE")),
)


class User(db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String)
    initials = db.Column(db.String)
    role = db.Column(db.String)  # operator | engineer | admin
    email = db.Column(db.String, unique=True, index=True)
    color = db.Column(db.String)
    active = db.Column(db.Boolean, default=True)
    password_hash = db.Column(db.String)

    def set_password(self, raw):
        self.password_hash = generate_password_hash(raw)

    def check_password(self, raw):
        return check_password_hash(self.password_hash, raw)

    def to_dict(self):
        return {"id": self.id, "name": self.name, "initials": self.initials,
                "role": self.role, "email": self.email, "color": self.color,
                "active": self.active}


class Catalog(db.Model):
    __tablename__ = "catalogs"
    id = db.Column(db.String, primary_key=True)
    name = db.Column(db.String)
    parent_id = db.Column(db.String, db.ForeignKey("catalogs.id"))

    def to_dict(self):
        return {"id": self.id, "name": self.name, "parentId": self.parent_id}


class Tag(db.Model):
    __tablename__ = "tags"
    id = db.Column(db.String, primary_key=True)
    name = db.Column(db.String)
    bg = db.Column(db.String)
    text = db.Column(db.String)

    def to_dict(self):
        return {"id": self.id, "name": self.name, "bg": self.bg, "text": self.text}


class Issue(db.Model):
    __tablename__ = "issues"
    id = db.Column(db.String, primary_key=True)
    title = db.Column(db.String)
    status = db.Column(db.String)
    priority = db.Column(db.String)
    catalog_id = db.Column(db.String)
    assignee_id = db.Column(db.Integer)
    author_id = db.Column(db.Integer)
    created_at = db.Column(db.String)
    description = db.Column(db.Text)
    tags = db.relationship("Tag", secondary=issue_tags)
    comments = db.relationship("Comment", backref="issue",
                               cascade="all, delete-orphan", order_by="Comment.id")

    def to_dict(self):
        return {
            "id": self.id, "title": self.title, "status": self.status,
            "priority": self.priority, "catalogId": self.catalog_id,
            "assigneeId": self.assignee_id, "authorId": self.author_id,
            "createdAt": self.created_at, "description": self.description or "",
            "tagIds": [t.id for t in self.tags],
            "comments": [c.to_dict() for c in self.comments],
        }


class Comment(db.Model):
    __tablename__ = "comments"
    id = db.Column(db.Integer, primary_key=True)
    issue_id = db.Column(db.String, db.ForeignKey("issues.id", ondelete="CASCADE"))
    user_id = db.Column(db.Integer)
    text = db.Column(db.Text)
    created_at = db.Column(db.String)

    def to_dict(self):
        return {"id": self.id, "userId": self.user_id, "text": self.text,
                "createdAt": self.created_at}


class Notification(db.Model):
    __tablename__ = "notifications"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer)
    read = db.Column(db.Boolean, default=False)
    text = db.Column(db.String)
    time = db.Column(db.String)
    icon = db.Column(db.String)

    def to_dict(self):
        return {"id": self.id, "read": self.read, "text": self.text,
                "time": self.time, "icon": self.icon}


class Audit(db.Model):
    __tablename__ = "audit"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer)
    action = db.Column(db.String)
    resource = db.Column(db.String)
    detail = db.Column(db.String)
    time = db.Column(db.String)

    def to_dict(self):
        return {"id": self.id, "userId": self.user_id, "action": self.action,
                "resource": self.resource, "detail": self.detail, "time": self.time}


# ─── Auth ────────────────────────────────────────────────────────────────────
def auth_required(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        token = header[7:] if header.startswith("Bearer ") else ""
        user_id = TOKENS.get(token)
        if not user_id:
            return jsonify({"error": "unauthorized"}), 401
        g.user = db.session.get(User, user_id)
        if g.user is None or not g.user.active:
            return jsonify({"error": "unauthorized"}), 401
        return f(*args, **kwargs)
    return wrapper


def now_str():
    return datetime.now(timezone.utc).strftime("%d.%m.%Y %H:%M")


def log(action, resource, detail=""):
    db.session.add(Audit(user_id=g.user.id, action=action, resource=resource,
                         detail=detail, time=now_str()))


# ─── Routes ──────────────────────────────────────────────────────────────────
@app.post("/api/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    user = User.query.filter(db.func.lower(User.email) == email).first()
    if user is None or not user.check_password(password):
        return jsonify({"error": "Неверный e-mail или пароль"}), 401
    if not user.active:
        return jsonify({"error": "Учётная запись отключена"}), 403
    token = secrets.token_hex(24)
    TOKENS[token] = user.id
    return jsonify({"token": token, "user": user.to_dict()})


@app.post("/api/logout")
@auth_required
def logout():
    header = request.headers.get("Authorization", "")
    TOKENS.pop(header[7:], None)
    return jsonify({"ok": True})


@app.get("/api/bootstrap")
@auth_required
def bootstrap():
    return jsonify({
        "me": g.user.to_dict(),
        "users": [u.to_dict() for u in User.query.order_by(User.id)],
        "catalogs": [c.to_dict() for c in Catalog.query],
        "tags": [t.to_dict() for t in Tag.query],
        "issues": [i.to_dict() for i in Issue.query.order_by(Issue.created_at.desc())],
        "notifications": [n.to_dict() for n in
                          Notification.query.order_by(Notification.id.desc())],
        "audit": [a.to_dict() for a in Audit.query.order_by(Audit.id.desc())],
    })


def _next_issue_id():
    ids = [i.id for i in Issue.query.all()]
    nums = [int(m.group(1)) for i in ids if (m := re.match(r"ERR-(\d+)", i))]
    return f"ERR-{(max(nums) + 1) if nums else 1001}"


@app.post("/api/issues")
@auth_required
def create_issue():
    d = request.get_json(silent=True) or {}
    if not (d.get("title") or "").strip():
        return jsonify({"error": "Заголовок обязателен"}), 400
    issue = Issue(
        id=_next_issue_id(),
        title=d["title"].strip(),
        status="new",
        priority=d.get("priority", "medium"),
        catalog_id=d.get("catalogId"),
        assignee_id=d.get("assigneeId"),
        author_id=g.user.id,
        created_at=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        description=d.get("description", ""),
    )
    for tid in d.get("tagIds", []):
        tag = db.session.get(Tag, tid)
        if tag:
            issue.tags.append(tag)
    db.session.add(issue)
    log("Создана проблема", issue.id)
    db.session.commit()
    return jsonify(issue.to_dict()), 201


@app.patch("/api/issues/<issue_id>")
@auth_required
def update_issue(issue_id):
    issue = db.session.get(Issue, issue_id)
    if issue is None:
        return jsonify({"error": "not found"}), 404
    d = request.get_json(silent=True) or {}
    if "status" in d:
        issue.status = d["status"]
        log("Статус изменён", issue.id, d["status"])
    if "assigneeId" in d:
        issue.assignee_id = d["assigneeId"]
        log("Назначен ответственный", issue.id)
    if "priority" in d:
        issue.priority = d["priority"]
    db.session.commit()
    return jsonify(issue.to_dict())


@app.post("/api/issues/<issue_id>/comments")
@auth_required
def add_comment(issue_id):
    issue = db.session.get(Issue, issue_id)
    if issue is None:
        return jsonify({"error": "not found"}), 404
    d = request.get_json(silent=True) or {}
    text = (d.get("text") or "").strip()
    if not text:
        return jsonify({"error": "empty"}), 400
    c = Comment(issue_id=issue.id, user_id=g.user.id, text=text,
                created_at=now_str())
    db.session.add(c)
    log("Добавлен комментарий", issue.id)
    db.session.commit()
    return jsonify(c.to_dict()), 201


@app.post("/api/notifications/read-all")
@auth_required
def read_all_notifications():
    for n in Notification.query.filter_by(read=False):
        n.read = True
    db.session.commit()
    return jsonify({"ok": True})


@app.get("/api/health")
def health():
    return jsonify({"ok": True})


# ─── Serve the built React frontend (SPA) ────────────────────────────────────
@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def spa(path):
    if path.startswith("api"):
        abort(404)
    target = os.path.join(FRONTEND_DIST, path)
    if path and os.path.isfile(target):
        return send_from_directory(FRONTEND_DIST, path)
    index = os.path.join(FRONTEND_DIST, "index.html")
    if os.path.isfile(index):
        return send_from_directory(FRONTEND_DIST, "index.html")
    return jsonify({"error": "frontend not built"}), 404


def init_db():
    with app.app_context():
        db.create_all()
        try:
            from seed import seed
            seed(db, User, Catalog, Tag, Issue, Comment, Notification, Audit)
        except Exception as e:  # pragma: no cover
            app.logger.warning("seed skipped: %s", e)


# Runs on import too, so gunicorn (production) also initialises the DB.
init_db()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5001"))
    app.run(host=os.environ.get("HOST", "127.0.0.1"), port=port, debug=False)
