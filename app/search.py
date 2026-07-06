import difflib

from flask import Blueprint, render_template, request
from flask_login import login_required, current_user

from .models import Article
from .security import effective_permission

bp = Blueprint("search", __name__)

FUZZY_THRESHOLD = 0.72


def _norm(s):
    return (s or "").lower().strip()


def _score(query, tokens, text, words):
    """Rank an article's combined text against the query.

    Combines exact-substring hits with fuzzy (typo/word-form tolerant) hits
    so a search matches even when it is not word-for-word identical.
    """
    if not text:
        return 0.0
    score = 0.0
    if query and query in text:
        score += 100.0  # whole phrase present
    for tok in tokens:
        if tok in text:
            score += 12.0
            continue
        best = 0.0
        for w in words:
            r = difflib.SequenceMatcher(None, tok, w).ratio()
            if r > best:
                best = r
                if best == 1.0:
                    break
        if best >= FUZZY_THRESHOLD:
            score += best * 8.0  # near match (e.g. насос ↔ насосы, опечатки)
    return score


@bp.route("/search")
@login_required
def search():
    query = (request.args.get("q") or "").strip()
    results = []

    if query:
        qn = _norm(query)
        tokens = [t for t in qn.replace(",", " ").split() if t]

        # Small/medium dataset: score in Python for real fuzzy matching.
        # (On the server with PostgreSQL this can be swapped for pg_trgm.)
        candidates = Article.query.limit(5000).all()
        scored = []
        for art in candidates:
            if not effective_permission(current_user, art.section).view:
                continue
            sec = art.section
            path = " ".join([a.name for a in sec.ancestors()] + [sec.name])
            text = _norm(" ".join([
                art.title, art.description or "", art.tags or "", path,
            ]))
            words = text.split()
            s = _score(qn, tokens, text, words)
            if s > 0:
                scored.append((s, art))

        scored.sort(key=lambda x: (-x[0], x[1].title.lower()))
        results = [a for _, a in scored[:200]]

    return render_template("search.html", query=query, results=results)
