"""Source 2: KIET (한국산업연구원) industry trends collector (metadata only, no PDF download)."""

from __future__ import annotations

import logging
import re
from urllib.parse import urljoin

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


def _extract_kiet_rows(soup: BeautifulSoup, base_url: str) -> list[dict]:
    """Parse KIET board list items defensively across table or list HTML layouts."""
    rows: list[dict] = []

    # 1) Standard board table rows
    for tr in soup.select("table tbody tr, .board_list tbody tr, .tbl_list tbody tr"):
        link_el = tr.select_one("a[href]")
        if not link_el:
            continue
        title = normalize_whitespace(link_el.get_text(" "))
        href = (link_el.get("href") or "").strip()
        if not title or len(title) < 4:
            continue
        if href.lower().startswith("javascript:"):
            # Try to recover article detail link from onclick if present
            onclick = link_el.get("onclick") or ""
            m_id = re.search(r"['\"]?(\d{4,})['\"]?", onclick)
            url = f"{base_url}?idx={m_id.group(1)}" if m_id else base_url
        else:
            url = urljoin(base_url, href)

        row_text = normalize_whitespace(tr.get_text(" "))
        date_str = parse_date_to_iso(row_text)

        # Try to extract sub-category/classification column if available
        cells = [normalize_whitespace(td.get_text(" ")) for td in tr.find_all(["td", "th"])]
        sub_cat = ""
        for cell in cells:
            if cell and cell != title and not re.search(r"20\d{2}[.\-/]\d{1,2}", cell) and not cell.isdigit():
                if 2 <= len(cell) <= 25:
                    sub_cat = cell
                    break

        rows.append(
            {
                "title": title,
                "url": url,
                "date": date_str,
                "sub_category": sub_cat,
                "row_text": row_text,
            }
        )

    # 2) Fallback: ul/li or div-based board list
    if not rows:
        for item in soup.select(".board_list li, .list_wrap li, .bbs_list li, article"):
            link_el = item.select_one("a[href]")
            if not link_el:
                continue
            title = normalize_whitespace(link_el.get_text(" "))
            href = (link_el.get("href") or "").strip()
            if not title or len(title) < 6:
                continue
            if href.lower().startswith("javascript:"):
                url = base_url
            else:
                url = urljoin(base_url, href)
            item_text = normalize_whitespace(item.get_text(" "))
            date_str = parse_date_to_iso(item_text)
            rows.append(
                {
                    "title": title,
                    "url": url,
                    "date": date_str,
                    "sub_category": "",
                    "row_text": item_text,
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
