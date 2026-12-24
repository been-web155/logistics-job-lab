"""Source 3: Naver Finance Industry Research list collector (metadata only, no PDF download)."""

from __future__ import annotations

import logging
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


def collect_naver_research(config: dict) -> list[RawItem]:
    """Collect industry analysis report titles/metadata from Naver Finance.

    - Strictly parses list metadata only (title, brokerage, date, link).
    - Never downloads or redistributes PDF bodies.
    - Safely skips on overseas IP block, timeout, or layout change.
    """
    cfg = config.get("collectors", {}).get("naver_research", {})
    if not cfg.get("enabled", True):
        logger.info("SKIP: naver_research disabled in config.yaml")
        return []

    list_url = cfg.get("list_url", "https://finance.naver.com/research/industry_list.naver")
    max_pages = int(cfg.get("max_pages", 2))
    max_total = int(cfg.get("max_total", 15))
    relevance_keywords = cfg.get("relevance_keywords", [])
    timeout = int(config.get("collectors", {}).get("http_timeout_seconds", 15))
    user_agent = config.get("collectors", {}).get("user_agent", "Mozilla/5.0")

    session = build_http_session(user_agent)
    session.headers.update({"Referer": "https://finance.naver.com/research/"})

    results: list[RawItem] = []
    seen_norm_titles: set[str] = set()

    for page in range(1, max_pages + 1):
        if len(results) >= max_total:
            break
        page_url = f"{list_url}?&page={page}"
        try:
            resp = session.get(page_url, timeout=timeout)
            if resp.status_code in (403, 429, 451):
                logger.warning(
                    "SKIP: Naver Finance blocked request (HTTP %d) on page %d",
                    resp.status_code,
                    page,
                )
                break
            resp.raise_for_status()
            # Naver Finance research pages are commonly EUC-KR / CP949
            raw_bytes = resp.content
            try:
                html = raw_bytes.decode("cp949")
            except UnicodeDecodeError:
                html = raw_bytes.decode("utf-8", errors="replace")
            soup = BeautifulSoup(html, "lxml")
        except Exception as exc:
            logger.warning("Naver Finance fetch failed on page %d (safe skip): %s", page, exc)
            break

        table = soup.select_one("table.type_1")
        if not table:
            logger.warning("Naver Finance table.type_1 not found on page %d (layout change or block)", page)
            break

        for tr in table.select("tr"):
            if len(results) >= max_total:
                break
            tds = tr.find_all("td")
            if len(tds) < 5:
                continue

            industry_name = normalize_whitespace(tds[0].get_text(" "))
            title_link = tds[1].find("a", href=True)
            if not title_link:
                continue
            title = normalize_whitespace(title_link.get_text(" "))
            href = (title_link.get("href") or "").strip()
            brokerage = normalize_whitespace(tds[2].get_text(" "))
            # Column 3 is typically PDF icon (ignored intentionally); Column 4 is date
            date_raw = normalize_whitespace(tds[4].get_text(" "))

            if not title or not href:
                continue

            combined = f"{industry_name} {title}"
            if relevance_keywords and not contains_any_keyword(combined, relevance_keywords):
                continue

            norm_t = normalize_title(title)
            if not norm_t or norm_t in seen_norm_titles:
                continue

            seen_norm_titles.add(norm_t)
            full_url = urljoin("https://finance.naver.com/research/", href)
            date_str = parse_date_to_iso(date_raw)

            results.append(
                RawItem(
                    source_type="naver_research",
                    source_name=f"{brokerage} (산업리포트)" if brokerage else "증권사 산업리포트",
                    title=title,
                    url=full_url,
                    date=date_str,
                    category_hint="B",
                    snippet=f"분류: {industry_name} · 발간: {brokerage}",
                    metadata_only=True,
                    extra={"industry": industry_name, "brokerage": brokerage},
                )
            )

    logger.info("Naver Finance research collected %d candidate items", len(results))
    return results
