"""Source 3: Naver Finance / Npay Stock Industry Research collector (metadata only, no PDF download).

- Primary: Official JSON list API (`https://m.stock.naver.com/api/research/industry`)
  which returns exact individual detail URLs (`https://m.stock.naver.com/research/industry/<id>`).
- Secondary fallback: Legacy `finance.naver.com/research/industry_list.naver` HTML table
  extracting `industry_read.naver?nid=...` detail links only.
- Never falls back to a list URL (`industry_list.naver` or `/research/industry`).
- Never downloads or redistributes PDF bodies.
- Safely skips on overseas IP block, timeout, or layout change.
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

_NAVER_DETAIL_PATTERN = re.compile(
    r"(industry_read\.naver\?[^#\s]*nid=\d+|/research/industry/\d+)",
    re.IGNORECASE,
)
_NAVER_LIST_PATTERN = re.compile(
    r"(industry_list\.naver|/research/industry/?$)",
    re.IGNORECASE,
)


def _is_valid_naver_detail_url(url: str) -> bool:
    if not url:
        return False
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return False
    if _NAVER_LIST_PATTERN.search(parsed.path):
        return False
    return bool(_NAVER_DETAIL_PATTERN.search(url))


def _collect_from_json_api(
    session,
    api_url: str,
    max_pages: int,
    page_size: int,
    max_total: int,
    relevance_keywords: list[str],
    timeout: int,
) -> list[RawItem]:
    results: list[RawItem] = []
    seen_norm_titles: set[str] = set()

    for page in range(1, max_pages + 1):
        if len(results) >= max_total:
            break
        try:
            resp = session.get(
                api_url,
                params={"page": page, "pageSize": page_size},
                headers={"Referer": "https://stock.naver.com/research/industry"},
                timeout=timeout,
            )
            if resp.status_code in (403, 429, 451):
                logger.warning(
                    "SKIP: Naver Research JSON API blocked (HTTP %d) on page %d",
                    resp.status_code,
                    page,
                )
                break
            resp.raise_for_status()
            payload = resp.json()
            if not isinstance(payload, list) or not payload:
                break
        except Exception as exc:
            logger.warning("Naver Research JSON API failed on page %d: %s", page, exc)
            break

        for row in payload:
            if len(results) >= max_total:
                break
            if not isinstance(row, dict):
                continue

            title = normalize_whitespace(str(row.get("title") or ""))
            industry_name = normalize_whitespace(str(row.get("category") or ""))
            brokerage = normalize_whitespace(str(row.get("brokerName") or ""))
            date_raw = normalize_whitespace(str(row.get("writeDate") or ""))
            research_id = row.get("researchId")
            end_url = normalize_whitespace(str(row.get("endUrl") or ""))

            if not end_url and research_id:
                end_url = f"https://m.stock.naver.com/research/industry/{research_id}"

            if not title:
                continue

            combined = f"{industry_name} {title}"
            if relevance_keywords and not contains_any_keyword(combined, relevance_keywords):
                continue

            if not _is_valid_naver_detail_url(end_url):
                logger.warning(
                    "Naver Research detail URL missing/invalid (skipping): '%s' (%s)",
                    title[:50],
                    end_url,
                )
                continue

            norm_t = normalize_title(title)
            if not norm_t or norm_t in seen_norm_titles:
                continue

            seen_norm_titles.add(norm_t)
            results.append(
                RawItem(
                    source_type="naver_research",
                    source_name=f"{brokerage} (산업리포트)" if brokerage else "증권사 산업리포트",
                    title=title,
                    url=end_url,
                    date=parse_date_to_iso(date_raw),
                    category_hint="B",
                    snippet=f"분류: {industry_name} · 발간: {brokerage}",
                    metadata_only=True,
                    extra={"industry": industry_name, "brokerage": brokerage, "research_id": research_id},
                )
            )

    return results


def _collect_from_legacy_html(
    session,
    list_url: str,
    max_pages: int,
    max_total: int,
    relevance_keywords: list[str],
    timeout: int,
) -> list[RawItem]:
    results: list[RawItem] = []
    seen_norm_titles: set[str] = set()

    for page in range(1, max_pages + 1):
        if len(results) >= max_total:
            break
        page_url = f"{list_url}?&page={page}"
        try:
            resp = session.get(
                page_url,
                headers={"Referer": "https://finance.naver.com/research/"},
                timeout=timeout,
            )
            if resp.status_code in (403, 429, 451):
                logger.warning(
                    "SKIP: Naver Finance legacy HTML blocked (HTTP %d) on page %d",
                    resp.status_code,
                    page,
                )
                break
            resp.raise_for_status()
            raw_bytes = resp.content
            try:
                html = raw_bytes.decode("cp949")
            except UnicodeDecodeError:
                html = raw_bytes.decode("utf-8", errors="replace")
            soup = BeautifulSoup(html, "lxml")
        except Exception as exc:
            logger.warning("Naver Finance legacy HTML fetch failed on page %d: %s", page, exc)
            break

        table = soup.select_one("table.type_1")
        if not table:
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
            date_raw = normalize_whitespace(tds[4].get_text(" "))

            if not title or not href:
                continue

            combined = f"{industry_name} {title}"
            if relevance_keywords and not contains_any_keyword(combined, relevance_keywords):
                continue

            full_url = urljoin("https://finance.naver.com/research/", href)
            if not _is_valid_naver_detail_url(full_url):
                logger.warning(
                    "Naver Finance detail URL missing/invalid (skipping): '%s' (%s)",
                    title[:50],
                    full_url,
                )
                continue

            norm_t = normalize_title(title)
            if not norm_t or norm_t in seen_norm_titles:
                continue

            seen_norm_titles.add(norm_t)
            results.append(
                RawItem(
                    source_type="naver_research",
                    source_name=f"{brokerage} (산업리포트)" if brokerage else "증권사 산업리포트",
                    title=title,
                    url=full_url,
                    date=parse_date_to_iso(date_raw),
                    category_hint="B",
                    snippet=f"분류: {industry_name} · 발간: {brokerage}",
                    metadata_only=True,
                    extra={"industry": industry_name, "brokerage": brokerage},
                )
            )

    return results


def collect_naver_research(config: dict) -> list[RawItem]:
    """Collect industry analysis report titles & individual detail URLs from Naver Stock."""
    cfg = config.get("collectors", {}).get("naver_research", {})
    if not cfg.get("enabled", True):
        logger.info("SKIP: naver_research disabled in config.yaml")
        return []

    api_url = cfg.get("api_url", "https://m.stock.naver.com/api/research/industry")
    list_url = cfg.get("list_url", "https://finance.naver.com/research/industry_list.naver")
    max_pages = int(cfg.get("max_pages", 3))
    page_size = int(cfg.get("page_size", 20))
    max_total = int(cfg.get("max_total", 15))
    relevance_keywords = cfg.get("relevance_keywords", [])
    timeout = int(config.get("collectors", {}).get("http_timeout_seconds", 15))
    user_agent = config.get("collectors", {}).get("user_agent", "Mozilla/5.0")

    session = build_http_session(user_agent)

    # 1) Primary: Official JSON API returning exact individual detail URLs
    results = _collect_from_json_api(
        session=session,
        api_url=api_url,
        max_pages=max_pages,
        page_size=page_size,
        max_total=max_total,
        relevance_keywords=relevance_keywords,
        timeout=timeout,
    )

    # 2) Fallback: Legacy HTML table if JSON API returned nothing
    if not results:
        results = _collect_from_legacy_html(
            session=session,
            list_url=list_url,
            max_pages=max_pages,
            max_total=max_total,
            relevance_keywords=relevance_keywords,
            timeout=timeout,
        )

    logger.info("Naver Finance research collected %d candidate items", len(results))
    return results
