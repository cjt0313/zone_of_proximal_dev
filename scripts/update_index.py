#!/usr/bin/env python3
"""Rebuild posts/index.json and feed.xml from Markdown files with YAML frontmatter in posts/."""
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from xml.sax.saxutils import escape

SITE_URL = "https://cjt0313.github.io/zone_of_proximal_dev"
SITE_TITLE = "最近发展区 · 每日认知拓展 (ZPD Daily)"
SITE_DESC = "基于维果茨基最近发展区理论的每日深度认知拓展专栏：AI 与机器人视觉、核心工程、电机控制、硬件整机、供应链 BOM 与硬科技创业进阶。"


def parse_frontmatter(text: str):
    meta = {}
    if not text.startswith("---"):
        return meta, text
    end = text.find("\n---", 3)
    if end == -1:
        return meta, text
    raw = text[3:end].strip()
    body = text[end + 4:].strip()
    for line in raw.splitlines():
        if ":" not in line:
            continue
        k, v = line.split(":", 1)
        k = k.strip()
        v = v.strip()
        if v.startswith("[") and v.endswith("]"):
            items = [x.strip().strip('"').strip("'") for x in v[1:-1].split(",") if x.strip()]
            meta[k] = items
        else:
            meta[k] = v.strip('"').strip("'")
    return meta, body


def main():
    repo = Path(__file__).resolve().parent.parent
    posts_dir = repo / "posts"
    posts_dir.mkdir(exist_ok=True)

    posts = []
    for md_path in sorted(posts_dir.glob("*.md")):
        raw = md_path.read_text(encoding="utf-8")
        meta, body = parse_frontmatter(raw)
        slug = md_path.stem
        date_str = meta.get("date") or (slug[:10] if re.match(r"^\d{4}-\d{2}-\d{2}", slug) else "1970-01-01")
        title = meta.get("title") or slug
        summary = meta.get("summary") or ""
        if not summary:
            for para in body.split("\n\n"):
                clean = para.strip()
                if clean and not clean.startswith("#") and not clean.startswith(">"):
                    summary = clean[:160]
                    break
        try:
            order = int(meta.get("order", 0))
        except (TypeError, ValueError):
            order = 0
        posts.append({
            "slug": slug,
            "file": md_path.name,
            "date": date_str,
            "title": title,
            "summary": summary,
            "domain": meta.get("domain", "机器人核心工程"),
            "level": meta.get("level", "L3"),
            "tags": meta.get("tags", []),
            "_order": order,
        })

    posts.sort(key=lambda x: (x["date"], x["_order"], x["slug"]), reverse=True)
    for p in posts:
        p.pop("_order", None)
    (posts_dir / "index.json").write_text(
        json.dumps(posts, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    # Generate RSS 2.0 feed.xml
    now_rfc = datetime.now(timezone.utc).strftime("%a, %d %b %Y %H:%M:%S +0000")
    items_xml = []
    for p in posts[:30]:
        link = f"{SITE_URL}/?post={p['slug']}"
        try:
            dt = datetime.strptime(p["date"], "%Y-%m-%d").replace(hour=4, tzinfo=timezone.utc)
            pub_date = dt.strftime("%a, %d %b %Y %H:%M:%S +0000")
        except ValueError:
            pub_date = now_rfc
        items_xml.append(
            f"""    <item>
      <title>{escape(p['title'])}</title>
      <link>{escape(link)}</link>
      <guid isPermaLink="true">{escape(link)}</guid>
      <pubDate>{pub_date}</pubDate>
      <description>{escape(p['summary'])}</description>
    </item>"""
        )

    rss = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>{escape(SITE_TITLE)}</title>
    <link>{escape(SITE_URL)}</link>
    <description>{escape(SITE_DESC)}</description>
    <language>zh-cn</language>
    <lastBuildDate>{now_rfc}</lastBuildDate>
{chr(10).join(items_xml)}
  </channel>
</rss>
"""
    (repo / "feed.xml").write_text(rss, encoding="utf-8")
    print(f"Updated index.json and feed.xml with {len(posts)} post(s).")


if __name__ == "__main__":
    main()
