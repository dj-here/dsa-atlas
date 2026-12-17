"""
Sync LeetCode problem catalog metadata (number, title, slug, difficulty, topics, original_link)
from MIT-licensed index tables in kamyu104/LeetCode-Solutions.
Never fetches or stores problem statements, examples, constraints, editorials, or solutions.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Iterable

import psycopg
import requests

CATALOG_SOURCE = "kamyu104/LeetCode-Solutions (MIT)"
CATALOG_FILES = [
    "0001-1000.md",
    "1001-2000.md",
    "2001-3000.md",
    "README.md",
]
BASE_RAW_URL = "https://raw.githubusercontent.com/kamyu104/LeetCode-Solutions/master"

IGNORED_HEADINGS = {
    "solutions",
    "algorithms",
    "reference",
    "leetcode",
}

PROBLEM_LINK_RE = re.compile(
    r"\[([^\]]+)\]\((https://leetcode\.com/problems/([a-z0-9\-]+)/?)\)"
)


@dataclass
class CatalogEntry:
    number: int
    title: str
    slug: str
    difficulty: str
    topics: list[str]
    original_link: str
    is_premium: bool


def _clean_difficulty(raw: str) -> str | None:
    text = raw.strip().lower()
    if text == "easy":
        return "Easy"
    if text == "medium":
        return "Medium"
    if text == "hard":
        return "Hard"
    return None


def _split_tags(raw: str) -> list[str]:
    tags: list[str] = []
    for part in raw.split(","):
        cleaned = re.sub(r"[`*_\[\]]", "", part).strip()
        if cleaned and cleaned != "🔒" and cleaned.lower() not in {"none", "n/a", "-"}:
            tags.append(cleaned)
    return tags


def parse_catalog_markdown(markdown_text: str) -> list[CatalogEntry]:
    """Parse catalog metadata rows from a kamyu104 index markdown file."""
    entries: list[CatalogEntry] = []
    current_topic: str | None = None

    for raw_line in markdown_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue

        if line.startswith("## "):
            heading = re.sub(r"[`*_]", "", line[3:]).strip()
            if heading.lower() in IGNORED_HEADINGS:
                current_topic = None
            else:
                current_topic = heading
            continue

        if "leetcode.com/problems/" not in line or "|" not in line:
            continue

        parts = [p.strip() for p in line.strip("|").split("|")]
        if len(parts) < 6:
            continue

        num_match = re.match(r"^0*(\d+)$", parts[0])
        if not num_match:
            continue
        number = int(num_match.group(1))

        link_match = PROBLEM_LINK_RE.search(parts[1])
        if not link_match:
            continue
        title = link_match.group(1).strip()
        slug = link_match.group(3).strip().lower()
        original_link = f"https://leetcode.com/problems/{slug}/"

        difficulty: str | None = None
        diff_idx = -1
        for idx in range(2, len(parts)):
            d = _clean_difficulty(parts[idx])
            if d:
                difficulty = d
                diff_idx = idx
                break
        if not difficulty:
            continue

        is_premium = False
        topics: list[str] = []
        if current_topic:
            topics.append(current_topic)

        for extra in parts[diff_idx + 1 :]:
            if "🔒" in extra:
                is_premium = True
            cleaned_extra = extra.replace("🔒", "").strip()
            if cleaned_extra:
                for tag in _split_tags(cleaned_extra):
                    if tag not in topics:
                        topics.append(tag)

        entries.append(
            CatalogEntry(
                number=number,
                title=title,
                slug=slug,
                difficulty=difficulty,
                topics=topics,
                original_link=original_link,
                is_premium=is_premium,
            )
        )

    return entries


def merge_catalog_entries(entries: Iterable[CatalogEntry]) -> list[CatalogEntry]:
    """Deduplicate by problem number while merging topics across sections."""
    by_number: dict[int, CatalogEntry] = {}
    seen_slugs: dict[str, int] = {}

    for item in entries:
        if item.number in by_number:
            existing = by_number[item.number]
            for topic in item.topics:
                if topic not in existing.topics:
                    existing.topics.append(topic)
            existing.is_premium = existing.is_premium or item.is_premium
        else:
            # Guard against duplicate slug collision on rare removed IDs
            slug = item.slug
            if slug in seen_slugs and seen_slugs[slug] != item.number:
                slug = f"{slug}-{item.number}"
            seen_slugs[slug] = item.number
            by_number[item.number] = CatalogEntry(
                number=item.number,
                title=item.title,
                slug=slug,
                difficulty=item.difficulty,
                topics=list(item.topics),
                original_link=item.original_link,
                is_premium=item.is_premium,
            )

    return [by_number[k] for k in sorted(by_number.keys())]


def fetch_catalog() -> list[CatalogEntry]:
    all_entries: list[CatalogEntry] = []
    session = requests.Session()
    session.headers.update({"User-Agent": "dsa-atlas-catalog-sync/1.0"})

    for filename in CATALOG_FILES:
        url = f"{BASE_RAW_URL}/{filename}"
        resp = session.get(url, timeout=45)
        resp.raise_for_status()
        parsed = parse_catalog_markdown(resp.text)
        all_entries.extend(parsed)
        print(f"Fetched {filename}: {len(parsed)} rows")

    merged = merge_catalog_entries(all_entries)
    print(f"Total unique catalog problems: {len(merged)}")
    return merged


def sync_to_neon(database_url: str) -> int:
    entries = fetch_catalog()
    if not entries:
        raise RuntimeError("Catalog fetch returned 0 problems; aborting sync.")

    with psycopg.connect(database_url) as conn:
        with conn.cursor() as cur:
            cur.executemany(
                """
                INSERT INTO problems (
                    number, title, slug, difficulty, topics,
                    original_link, is_premium, catalog_source
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (number) DO UPDATE SET
                    title = EXCLUDED.title,
                    slug = EXCLUDED.slug,
                    difficulty = EXCLUDED.difficulty,
                    topics = EXCLUDED.topics,
                    original_link = EXCLUDED.original_link,
                    is_premium = EXCLUDED.is_premium,
                    catalog_source = EXCLUDED.catalog_source,
                    updated_at = NOW()
                """,
                [
                    (
                        e.number,
                        e.title,
                        e.slug,
                        e.difficulty,
                        e.topics,
                        e.original_link,
                        e.is_premium,
                        CATALOG_SOURCE,
                    )
                    for e in entries
                ],
            )
            cur.execute("SELECT COUNT(*)::int FROM problems")
            total_count = cur.fetchone()[0]
            cur.execute(
                """
                UPDATE pipeline_settings
                SET catalog_total_count = %s,
                    catalog_source = %s,
                    catalog_synced_at = NOW(),
                    updated_at = NOW()
                WHERE id = 1
                """,
                (total_count, CATALOG_SOURCE),
            )
        conn.commit()
    print(f"Synced Neon catalog: {total_count} total problems.")
    return total_count


if __name__ == "__main__":
    db_url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL")
    if not db_url:
        raise SystemExit("DATABASE_URL must be set")
    sync_to_neon(db_url)
