"""Safe rendering of user-entered article text.

Security: the stored description is treated as PLAIN TEXT. We escape it,
turn newlines into <br>, and expand our own image tokens [[img:ID]] into
<img> tags that WE build (never user-supplied HTML). An image token only
renders if that attachment actually belongs to the article and is an image,
so users cannot inject arbitrary markup or reference foreign files.
"""
import re

from flask import url_for
from markupsafe import Markup, escape

_TOKEN = re.compile(r"\[\[img:(\d+)\]\]")


def referenced_image_ids(text) -> set:
    return {int(m) for m in _TOKEN.findall(text or "")}


def render_article_body(article) -> Markup:
    text = article.description or ""
    valid_images = {a.id: a for a in article.attachments if a.is_image}

    parts = []
    last = 0
    for m in _TOKEN.finditer(text):
        # Escaped text before the token
        parts.append(escape(text[last:m.start()]).replace("\n", Markup("<br>")))
        att_id = int(m.group(1))
        att = valid_images.get(att_id)
        if att:
            src = url_for("tree.get_attachment", attachment_id=att.id)
            parts.append(Markup(
                '<img class="inline-img" src="{}" alt="{}">'
            ).format(src, att.original_name or ""))
        # unknown/invalid token is silently dropped
        last = m.end()
    parts.append(escape(text[last:]).replace("\n", Markup("<br>")))

    return Markup("").join(parts)
