from datetime import datetime, timezone

from flask_login import UserMixin
from werkzeug.security import generate_password_hash, check_password_hash

from .extensions import db


def utcnow():
    return datetime.now(timezone.utc)


class User(UserMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(64), unique=True, nullable=False, index=True)
    full_name = db.Column(db.String(120), default="")
    password_hash = db.Column(db.String(256), nullable=False)
    is_admin = db.Column(db.Boolean, default=False, nullable=False)
    enabled = db.Column(db.Boolean, default=True, nullable=False)
    must_change_password = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow)

    permissions = db.relationship(
        "Permission", backref="user", cascade="all, delete-orphan"
    )

    def set_password(self, raw: str) -> None:
        self.password_hash = generate_password_hash(raw)

    def check_password(self, raw: str) -> bool:
        return check_password_hash(self.password_hash, raw)

    # Flask-Login uses this to block disabled accounts.
    @property
    def is_active(self) -> bool:
        return self.enabled


class Section(db.Model):
    """A node in the knowledge tree (branch / subsection). Arbitrary depth."""

    __tablename__ = "sections"

    id = db.Column(db.Integer, primary_key=True)
    parent_id = db.Column(
        db.Integer, db.ForeignKey("sections.id", ondelete="CASCADE"), index=True
    )
    name = db.Column(db.String(200), nullable=False)
    icon = db.Column(db.String(16), default="📁")
    description = db.Column(db.Text, default="")
    sort_order = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, default=utcnow)

    children = db.relationship(
        "Section",
        backref=db.backref("parent", remote_side=[id]),
        cascade="all, delete-orphan",
        order_by="Section.sort_order, Section.name",
    )
    articles = db.relationship(
        "Article",
        backref="section",
        cascade="all, delete-orphan",
        order_by="Article.title",
    )

    def ancestors(self):
        """Path from root down to this node's parent (for breadcrumbs)."""
        chain = []
        node = self.parent
        while node is not None:
            chain.append(node)
            node = node.parent
        return list(reversed(chain))


class Article(db.Model):
    __tablename__ = "articles"

    id = db.Column(db.Integer, primary_key=True)
    section_id = db.Column(
        db.Integer, db.ForeignKey("sections.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    title = db.Column(db.String(300), nullable=False)
    description = db.Column(db.Text, default="")
    tags = db.Column(db.String(500), default="")  # space/comma separated keywords
    created_by = db.Column(db.Integer, db.ForeignKey("users.id"))
    created_at = db.Column(db.DateTime, default=utcnow)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow)

    attachments = db.relationship(
        "Attachment", backref="article", cascade="all, delete-orphan"
    )

    def tag_list(self):
        raw = (self.tags or "").replace(",", " ")
        return [t for t in raw.split() if t]


class Attachment(db.Model):
    __tablename__ = "attachments"

    id = db.Column(db.Integer, primary_key=True)
    article_id = db.Column(
        db.Integer, db.ForeignKey("articles.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    original_name = db.Column(db.String(300))
    stored_name = db.Column(db.String(300), nullable=False)  # uuid on disk
    content_type = db.Column(db.String(120))
    size = db.Column(db.Integer)
    is_image = db.Column(db.Boolean, default=False)
    uploaded_at = db.Column(db.DateTime, default=utcnow)


class Permission(db.Model):
    """Per-(user, section) access. Inherited by descendant sections."""

    __tablename__ = "permissions"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    section_id = db.Column(
        db.Integer, db.ForeignKey("sections.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    can_view = db.Column(db.Boolean, default=True, nullable=False)
    can_edit = db.Column(db.Boolean, default=False, nullable=False)    # edit content
    can_manage = db.Column(db.Boolean, default=False, nullable=False)  # add/remove

    section = db.relationship("Section")

    __table_args__ = (
        db.UniqueConstraint("user_id", "section_id", name="uq_user_section"),
    )
