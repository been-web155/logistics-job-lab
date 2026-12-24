"""Source 1: Google News RSS collector for logistics industry issues (Category C primary)."""

from __future__ import annotations

import logging
import re
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
from urllib.parse import quote_plus

import feedparser
from bs4 import BeautifulSoup

from collectors.base import (
    KST,
    RawItem,
    build_http_session,
    normalize_title,
    normalize_whitespace,
    now_kst,
    today_kst_str,
)

logger = logging.getLogger(__name__)


def _strip_html(raw_html: str) -> str:
    if not raw_html:
        return ""
    soup = BeautifulSoup(raw_html, "html.parser")
    return normalize_whitespace(soup.get_text(" "))


def _split_title_and_source(raw_title: str) -> tuple[str, str]:
    """Google News RSS titles typically end with ' - Press Name'."""
    cleaned = normalize_whitespace(raw_title)
    parts = cleaned.rsplit(" - ", 1)
    if len(parts) == 2 and 1 < len(parts[1]) <= 30:
        return parts[0].strip(), parts[1].strip()
    return cleaned, "구글뉴스"


def _parse_rss_date(entry) -> tuple[str, datetime | None]:
    published = entry.get("published") or entry.get("updated") or ""
    if published:
        try:
            dt = parsedate_to_datetime(published)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=KST)
            else:
                dt = dt.astimezone(KST)
            return dt.strftime("%Y-%m-%d"), dt
        except Exception:
            pass
    return today_kst_str(), None


def collect_google_news(config: dict) -> list[RawItem]:
    """Collect recent Korean logistics news via Google News RSS."""
    cfg = config.get("collectors", {}).get("google_news", {})
    if not cfg.get("enabled", True):
        logger.info("SKIP: google_news disabled in config.yaml")
        return []

    hl = cfg.get("hl", "ko")
    gl = cfg.get("gl", "KR")
    ceid = cfg.get("ceid", "KR:ko")
    lookback_days = int(cfg.get("lookback_days", 7))
    max_per_keyword = int(cfg.get("max_per_keyword", 5))
    max_total = int(cfg.get("max_total", 20))
    keywords = cfg.get("keywords", [])
    timeout = int(config.get("collectors", {}).get("http_timeout_seconds", 15))
    user_agent = config.get("collectors", {}).get("user_agent", "Mozilla/5.0")

    cutoff = now_kst() - timedelta(days=lookback_days + 1)
    session = build_http_session(user_agent)

    results: list[RawItem] = []
    seen_norm_titles: set[str] = set()
    seen_urls: set[str] = set()

    for kw in keywords:
        if len(results) >= max_total:
            break
        query = quote_plus(f"{kw} when:{lookback_days}d")
        rss_url = (
            f"https://news.google.com/rss/search?"
            f"q={query}&hl={hl}&gl={gl}&ceid={ceid}"
        )
        try:
            resp = session.get(rss_url, timeout=timeout)
            resp.raise_for_status()
            feed = feedparser.parse(resp.content)
        except Exception as exc:
            logger.warning("Google News RSS fetch failed for '%s': %s", kw, exc)
            continue

        added_for_kw = 0
        for entry in feed.entries:
            if added_for_kw >= max_per_keyword or len(results) >= max_total:
                break

            raw_title = entry.get("title", "")
            link = (entry.get("link") or "").strip()
            if not raw_title or not link:
                continue

            title, press = _split_title_and_source(raw_title)
            source_obj = entry.get("source")
            if isinstance(source_obj, dict) and source_obj.get("title"):
                press = normalize_whitespace(source_obj["title"])

            norm_t = normalize_title(title)
            if not norm_t or norm_t in seen_norm_titles or link in seen_urls:
                continue

            date_str, dt_obj = _parse_rss_date(entry)
            if dt_obj is not None and dt_obj < cutoff:
                continue

            snippet = _strip_html(entry.get("summary", ""))
            # Avoid duplicating the title verbatim as snippet
            if normalize_title(snippet) == norm_t:
                snippet = ""
            # Remove trailing press name repetition in snippet
            snippet = re.sub(r"\s+" + re.escape(press) + r"$", "", snippet).strip()

            seen_norm_titles.add(norm_t)
            seen_urls.add(link)
            results.append(
                RawItem(
                    source_type="news",
                    source_name=press,
                    title=title,
                    url=link,
                    date=date_str,
                    category_hint="C",
                    snippet=snippet[:400],
                    metadata_only=False,
                    extra={"matched_keyword": kw},
                )
            )
            added_for_kw += 1

    logger.info("Google News RSS collected %d candidate items", len(results))
    return results
