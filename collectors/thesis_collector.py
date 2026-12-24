"""Source 4 (Future Expansion Slot): National Assembly Library Thesis OpenAPI collector.

When environment variable `DATA_GO_KR_API_KEY` is empty, logs:
    SKIP: DATA_GO_KR_API_KEY 미설정
and returns an empty list without raising any error.
"""

from __future__ import annotations

import logging
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime

from collectors.base import (
    RawItem,
    build_http_session,
    normalize_title,
    normalize_whitespace,
    now_kst,
    parse_date_to_iso,
)

logger = logging.getLogger(__name__)


def _compute_priority_score(school_text: str, priority_keywords: list[str]) -> int:
    """Award priority bonus for professional/special graduate schools (MBA, 물류대학원 등)."""
    if not school_text:
        return 0
    lowered = school_text.lower()
    score = 0
    for kw in priority_keywords:
        if kw.lower() in lowered:
            score += 10
    return score


def collect_thesis(config: dict) -> list[RawItem]:
    """Collect recent logistics/SCM graduate theses via data.go.kr OpenAPI when key is set."""
    cfg = config.get("collectors", {}).get("thesis", {})
    if not cfg.get("enabled", True):
        logger.info("SKIP: thesis collector disabled in config.yaml")
        return []

    env_var = cfg.get("api_env_var", "DATA_GO_KR_API_KEY")
    api_key = (os.getenv(env_var) or "").strip()
    if not api_key:
        logger.info("SKIP: DATA_GO_KR_API_KEY 미설정")
        return []

    endpoint = cfg.get("endpoint", "https://apis.data.go.kr/9720000/searchservice/basic")
    lookback_years = int(cfg.get("lookback_years", 3))
    max_per_keyword = int(cfg.get("max_per_keyword", 5))
    keywords = cfg.get("keywords", ["산업발전전략", "물류산업", "SCM", "스마트물류"])
    priority_school_keywords = cfg.get("priority_school_keywords", [])
    timeout = int(config.get("collectors", {}).get("http_timeout_seconds", 15))
    user_agent = config.get("collectors", {}).get("user_agent", "Mozilla/5.0")

    min_year = now_kst().year - lookback_years
    session = build_http_session(user_agent)

    candidates: list[RawItem] = []
    seen_norm_titles: set[str] = set()

    for kw in keywords:
        params = {
            "serviceKey": api_key,
            "pageno": 1,
            "displaylines": max_per_keyword * 2,
            "search": f"자료명,{kw}",
        }
        try:
            resp = session.get(endpoint, params=params, timeout=timeout)
            resp.raise_for_status()
            root = ET.fromstring(resp.content)
        except Exception as exc:
            logger.warning("Thesis OpenAPI request failed for '%s': %s", kw, exc)
            continue

        added_for_kw = 0
        for rec in root.findall(".//record"):
            if added_for_kw >= max_per_keyword:
                break

            fields: dict[str, str] = {}
            for item in rec.findall("item"):
                name = (item.findtext("name") or "").strip()
                value = normalize_whitespace(item.findtext("value") or "")
                if name and value:
                    fields[name] = value

            title = fields.get("기사명") or fields.get("자료명") or ""
            if not title:
                continue

            pub_year_raw = fields.get("발행년도") or fields.get("발행사항") or ""
            m_year = re.search(r"(20\d{2})", pub_year_raw)
            if m_year and int(m_year.group(1)) < min_year:
                continue

            norm_t = normalize_title(title)
            if not norm_t or norm_t in seen_norm_titles:
                continue

            school = fields.get("발행자") or fields.get("발행사항") or "학위논문"
            cn = fields.get("제어번호") or ""
            url = (
                f"https://dl.nanet.go.kr/detail.do?controlNo={cn}"
                if cn
                else "https://dl.nanet.go.kr/"
            )
            date_str = parse_date_to_iso(
                f"{m_year.group(1)}-01-01" if m_year else datetime.now().strftime("%Y-%m-%d")
            )
            priority_score = _compute_priority_score(school, priority_school_keywords)

            seen_norm_titles.add(norm_t)
            candidates.append(
                RawItem(
                    source_type="thesis",
                    source_name=f"국회도서관 · {school[:30]}",
                    title=title,
                    url=url,
                    date=date_str,
                    category_hint="A",
                    snippet=f"키워드: {kw} · 발행: {school}",
                    metadata_only=True,
                    priority_score=priority_score,
                    extra={"school": school, "keyword": kw},
                )
            )
            added_for_kw += 1

    # Prioritize special/professional graduate school theses first
    candidates.sort(key=lambda x: (x.priority_score, x.date), reverse=True)
    logger.info("Thesis OpenAPI collected %d candidate items", len(candidates))
    return candidates
