"""Common models, HTTP helpers, and normalization utilities for collectors."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Iterable
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

KST = timezone(timedelta(hours=9))

TRACKING_PARAMS = {
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "oc",
    "ref",
    "fbclid",
    "gclid",
}


@dataclass
class RawItem:
    """Raw collected metadata item before Gemini enrichment."""

    source_type: str  # news | kiet | naver_research | thesis
    source_name: str
    title: str
    url: str
    date: str  # YYYY-MM-DD
    category_hint: str = "C"  # A | B | C | D
    snippet: str = ""
    metadata_only: bool = False
    priority_score: int = 0
    extra: dict = field(default_factory=dict)


def now_kst() -> datetime:
    return datetime.now(KST)


def today_kst_str() -> str:
    return now_kst().strftime("%Y-%m-%d")


def normalize_whitespace(text: str) -> str:
    if not text:
        return ""
    return re.sub(r"\s+", " ", text).strip()


def normalize_title(title: str) -> str:
    """Normalize a title for deduplication across sources and runs."""
    if not title:
        return ""
    # Strip bracketed source prefixes like [단독], (속보), etc.
    cleaned = re.sub(r"\[[^\]]{1,20}\]|\([^)]{1,20}\)", " ", title)
    # Strip trailing press name separated by " - "
    cleaned = re.sub(r"\s+-\s+[^-]{2,30}$", "", cleaned)
    cleaned = re.sub(r"[^0-9A-Za-z가-힣]+", "", cleaned).lower()
    return cleaned


def canonicalize_url(url: str) -> str:
    """Strip common tracking query parameters and normalize URL."""
    if not url:
        return ""
    try:
        parsed = urlparse(url.strip())
        query_pairs = [
            (k, v)
            for k, v in parse_qsl(parsed.query, keep_blank_values=False)
            if k.lower() not in TRACKING_PARAMS
        ]
        normalized = parsed._replace(
            scheme=parsed.scheme.lower() or "https",
            netloc=parsed.netloc.lower(),
            query=urlencode(query_pairs),
            fragment="",
        )
        return urlunparse(normalized).rstrip("/")
    except Exception:
        return url.strip()


def make_item_id(source_type: str, url: str, title: str) -> str:
    """Deterministic short ID based on source_type + canonical url or normalized title."""
    basis = canonicalize_url(url) or normalize_title(title)
    digest = hashlib.sha256(f"{source_type}:{basis}".encode("utf-8")).hexdigest()[:12]
    return f"{source_type}-{digest}"


def parse_date_to_iso(raw_date: str, fallback: str | None = None) -> str:
    """Convert common Korean / RSS / dot / slash date formats into YYYY-MM-DD."""
    fallback_val = fallback or today_kst_str()
    if not raw_date:
        return fallback_val
    text = raw_date.strip()

    # YYYY-MM-DD / YYYY.MM.DD / YYYY/MM/DD
    m = re.search(r"(20\d{2})[.\-/](\d{1,2})[.\-/](\d{1,2})", text)
    if m:
        return f"{int(m.group(1)):04d}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"

    # YY.MM.DD (common on Naver Finance)
    m2 = re.search(r"(?<!\d)(\d{2})[.\-/](\d{1,2})[.\-/](\d{1,2})(?!\d)", text)
    if m2:
        year = 2000 + int(m2.group(1))
        return f"{year:04d}-{int(m2.group(2)):02d}-{int(m2.group(3)):02d}"

    # YYYY년 MM월 DD일
    m3 = re.search(r"(20\d{2})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일", text)
    if m3:
        return f"{int(m3.group(1)):04d}-{int(m3.group(2)):02d}-{int(m3.group(3)):02d}"

    return fallback_val


def contains_any_keyword(text: str, keywords: Iterable[str]) -> bool:
    if not text:
        return False
    lowered = text.lower()
    return any(kw.lower() in lowered for kw in keywords)


def build_http_session(user_agent: str, retries: int = 2) -> requests.Session:
    session = requests.Session()
    retry = Retry(
        total=retries,
        backoff_factor=1.0,
        status_forcelist=[429, 500, 502, 503, 504],
        allowed_methods=["GET", "HEAD"],
    )
    adapter = HTTPAdapter(max_retries=retry)
    session.mount("http://", adapter)
    session.mount("https://", adapter)
    session.headers.update(
        {
            "User-Agent": user_agent,
            "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.7,en;q=0.6",
        }
    )
    return session
