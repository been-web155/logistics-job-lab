"""Source 2: KIET (한국산업연구원) industry trends collector (metadata only, no PDF download).

Extracts individual detail page URLs (e.g. /research/issueView?issue_no=...,
/research/reportView?report_no=..., /research/tpcView?tpc_no=...,
/research/economyDetailView?detail_no=...) from ul.list_box li.item.
Never falls back to the board list URL when a detail URL cannot be extracted.
"""

from __future__ import annotations

import logging
import re
from urllib.parse import urljoin, urlparse

from bs4 import BeautifulSoup

from collectors.base import (
    RawItem,
    build_http_session,
    contains_any_keyword,
    normalize_title,
    normalize_whitespace,
    parse_date_to_iso,
)

logger = logging.getLogger(__name__)

KIET_BASE_URL = "https://www.kiet.re.kr"

# Board list path pattern that must never be stored as an article detail URL
_LIST_URL_PATTERN = re.compile(r"/trends/indst[A-Za-z]*", re.IGNORECASE)
# Recognizable detail page path/query patterns on KIET
_DETAIL_URL_PATTERN = re.compile(
    r"(/research/(?:issueView|reportView|tpcView|economyDetailView|[^/?#]*View)"
    r"|(?:issue_no|report_no|tpc_no|detail_no|idx|seq|no)=\d+)",
    re.IGNORECASE,
)


def _is_valid_kiet_detail_url(url: str) -> bool:
    """Return True only if url points to an individual KIET article detail page."""
    if not url:
        return False
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return False
    if _LIST_URL_PATTERN.search(parsed.path):
        return False
    return bool(_DETAIL_URL_PATTERN.search(url))


def _resolve_detail_href(link_el, base_url: str) -> str:
    """Extract and resolve an individual detail URL from an <a> element."""
    href = (link_el.get("href") or "").strip()
    if href and not href.lower().startswith(("javascript:", "#")):
        candidate = urljoin(base_url, href)
        if _is_valid_kiet_detail_url(candidate):
            return candidate

    # Check onclick for explicit detail path if href is javascript:
    onclick = (link_el.get("onclick") or "").strip()
    if onclick:
        m_path = re.search(r"['\"](/research/[A-Za-z0-9_/?=&-]+)['\"]", onclick)
        if m_path:
            candidate = urljoin(KIET_BASE_URL, m_path.group(1))
            if _is_valid_kiet_detail_url(candidate):
                return candidate

    return ""


def _extract_kiet_rows(soup: BeautifulSoup, base_url: str) -> list[dict]:
    """Parse KIET ul.list_box li.item entries and extract exact detail URLs."""
    rows: list[dict] = []

    # 1) Primary live KIET structure: <ul class="list_box"><li class="item"><div class="rpt_tit">...
    items = soup.select("ul.list_box li.item")
    for item in items:
        tit_box = item.select_one(".rpt_tit") or item
        link_el = None
        for a in tit_box.select("a[href]"):
            # Skip PDF preview / press links; pick the main title detail link
            if "pdf" in (a.get("class") or []) or "press" in (a.get("class") or []):
                continue
            link_el = a
            break

        if not link_el:
            continue

        title = normalize_whitespace(link_el.get_text(" "))
        if not title or len(title) < 4:
            continue

        detail_url = _resolve_detail_href(link_el, base_url)
        if not detail_url:
            logger.warning("KIET detail URL extraction failed (skipping): '%s'", title[:60])
            continue

        clsf_el = tit_box.select_one("span.clsf")
        sub_cat = normalize_whitespace(clsf_el.get_text(" ")) if clsf_el else ""

        date_el = tit_box.select_one("span.date")
        date_raw = (
            normalize_whitespace(date_el.get_text(" "))
            if date_el
            else normalize_whitespace(tit_box.get_text(" "))
        )
        date_str = parse_date_to_iso(date_raw)

        rows.append(
            {
                "title": title,
                "url": detail_url,
                "date": date_str,
                "sub_category": sub_cat,
            }
        )

    # 2) Fallback for any table-based KIET sub-pages (still strictly requiring a detail URL)
    if not rows:
        for tr in soup.select("table tbody tr"):
            link_el = tr.select_one("a[href]")
            if not link_el:
                continue
            title = normalize_whitespace(link_el.get_text(" "))
            if not title or len(title) < 4:
                continue
            detail_url = _resolve_detail_href(link_el, base_url)
            if not detail_url:
                logger.warning("KIET table row detail URL missing (skipping): '%s'", title[:60])
                continue
            row_text = normalize_whitespace(tr.get_text(" "))
            rows.append(
                {
                    "title": title,
                    "url": detail_url,
                    "date": parse_date_to_iso(row_text),
                    "sub_category": "",
                }
            )

    return rows


def collect_kiet(config: dict) -> list[RawItem]:
    """Collect KIET industry trend list metadata (no PDF downloads)."""
    cfg = config.get("collectors", {}).get("kiet", {})
    if not cfg.get("enabled", True):
        logger.info("SKIP: kiet disabled in config.yaml")
        return []

    boards = cfg.get("boards", [])
    max_per_board = int(cfg.get("max_per_board", 15))
    relevance_keywords = cfg.get("relevance_keywords", [])
    timeout = int(config.get("collectors", {}).get("http_timeout_seconds", 15))
    user_agent = config.get("collectors", {}).get("user_agent", "Mozilla/5.0")

    session = build_http_session(user_agent)
    results: list[RawItem] = []
    seen_norm_titles: set[str] = set()

    for board in boards:
        board_name = board.get("name", "KIET 산업동향")
        board_url = board.get("url", "")
        default_category = board.get("default_category", "A")
        if not board_url:
            continue

        try:
            resp = session.get(board_url, timeout=timeout)
            resp.raise_for_status()
            resp.encoding = resp.apparent_encoding or "utf-8"
            soup = BeautifulSoup(resp.text, "lxml")
        except Exception as exc:
            logger.warning("KIET board fetch failed (%s): %s", board_url, exc)
            continue

        parsed_rows = _extract_kiet_rows(soup, board_url)
        added_for_board = 0
        for row in parsed_rows:
            if added_for_board >= max_per_board:
                break

            title = row["title"]
            combined_text = f"{title} {row.get('sub_category', '')}"
            if relevance_keywords and not contains_any_keyword(combined_text, relevance_keywords):
                continue

            norm_t = normalize_title(title)
            if not norm_t or norm_t in seen_norm_titles:
                continue

            seen_norm_titles.add(norm_t)
            sub_cat = row.get("sub_category", "")
            snippet = f"{board_name}" + (f" · 분류: {sub_cat}" if sub_cat else "")
            results.append(
                RawItem(
                    source_type="kiet",
                    source_name=f"한국산업연구원({board_name.replace('KIET ', '')})",
                    title=title,
                    url=row["url"],
                    date=row["date"],
                    category_hint=default_category,
                    snippet=snippet,
                    metadata_only=True,
                    extra={"board": board_name, "sub_category": sub_cat},
                )
            )
            added_for_board += 1

    logger.info("KIET collected %d candidate items", len(results))
    return results
