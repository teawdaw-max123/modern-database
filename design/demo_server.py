"""Standalone demo instance with seeded sample data — used only to render
1:1 screenshots of the real pages. Runs on its own port and its own DB,
so it never touches the working data in data/app.db.
"""
import os
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE))

DEMO_DB = BASE / "design" / "demo.db"
if DEMO_DB.exists():
    DEMO_DB.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{DEMO_DB}"
os.environ["HOST"] = "127.0.0.1"
os.environ["PORT"] = "8050"

from app import create_app, init_database
from app.extensions import db
from app.models import User, Section, Article

app = create_app()
init_database(app)

with app.app_context():
    admin = User.query.filter_by(username="admin").first()
    admin.set_password("demo1234")

    prod = Section(name="Производство", icon="🏭",
                   description="Основные цеха и оборудование")
    db.session.add(prod)
    db.session.commit()

    pumps = Section(name="Насосы", icon="⚙️", parent_id=prod.id, sort_order=0)
    comp = Section(name="Компрессоры", icon="🔧", parent_id=prod.id, sort_order=1)
    docs = Section(name="Документация", icon="📋", parent_id=prod.id, sort_order=2)
    db.session.add_all([pumps, comp, docs])
    db.session.commit()

    a1 = Article(
        section_id=pumps.id,
        title="Ревизия центробежного насоса",
        description=("Порядок разборки, замены торцевого уплотнения и "
                     "балансировки ротора.\nПроверить осевой зазор, биение "
                     "вала и состояние подшипников качения."),
        tags="насос ремонт ревизия2024",
    )
    a2 = Article(section_id=pumps.id, title="Регламент ТО",
                 description="Ежемесячное техническое обслуживание.",
                 tags="то график")
    db.session.add_all([a1, a2])

    ivanov = User(username="ivanov", full_name="Иванов И. И.", enabled=True)
    ivanov.set_password("demo1234")
    db.session.add(ivanov)
    db.session.commit()

app.run(host="127.0.0.1", port=8050, debug=False)
