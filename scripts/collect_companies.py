"""Daily incremental & 365-day backfill company news collector for LogiScope.

Maintains two files under docs/data/:
  - docs/data/companies_archive.json: Deduplicated 365-day rolling archive
  - docs/data/companies.json: Daily frontend payload grouped by 1m / 3m / 6m / 1y

Usage:
    python scripts/collect_companies.py             # Daily mode (last 7 days)
    python scripts/collect_companies.py --backfill  # Initial/manual 365-day backfill
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import re
import sys
import time
from datetime import date, datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import quote_plus

import feedparser
import yaml
from bs4 import BeautifulSoup
from dotenv import load_dotenv
from pydantic import BaseModel, Field

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from collectors.base import (
    KST,
    build_http_session,
    canonicalize_url,
    normalize_title,
    normalize_whitespace,
    now_kst,
)

# ==================== Target Companies ====================
# 이름만 변경해도 수집·아카이브·프론트엔드에 자동 반영됩니다.
TARGET_COMPANIES: list[str] = [
    "롯데글로벌로지스",
    "CJ대한통운",
    "BGF로지스",
]

COMPANY_QUERIES: dict[str, tuple[str, ...]] = {
    "BGF로지스": ("BGF로지스", "BGF리테일"),
}

COMPANY_SCOPE_LABELS: dict[str, str] = {
    "BGF로지스": "수집 범위: BGF로지스 · BGF리테일",
}

COMPANY_SUB_TAG_RULES: dict[str, list[tuple[str, tuple[str, ...]]]] = {
    "BGF로지스": [
        ("BGF로지스", ("BGF로지스", "BGF 로지스", "비지에프로지스")),
        ("BGF리테일", ("BGF리테일", "BGF 리테일", "비지에프리테일")),
    ],
}

CATEGORIES: list[str] = [
    "실적·재무",
    "인프라·센터",
    "기술·AI·자동화",
    "서비스·영업",
    "ESG·채용·기타",
]

PERIOD_SPECS: list[tuple[str, str, int]] = [
    ("1m", "1개월", 30),
    ("3m", "분기", 90),
    ("6m", "반기", 180),
    ("1y", "1년", 365),
]

ARCHIVE_PATH = ROOT_DIR / "docs" / "data" / "companies_archive.json"
OUTPUT_PATH = ROOT_DIR / "docs" / "data" / "companies.json"

CATEGORY_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    (
        "기술·AI·자동화",
        (
            "ai",
            "인공지능",
            "로봇",
            "자동화",
            "스마트물류",
            "자율주행",
            "드론",
            "wms",
            "tms",
            "디지털",
            "ax",
            "dx",
            "알고리즘",
            "플랫폼",
            "빅데이터",
            "클라우드",
            "iot",
            "관제",
            "무인",
            "피킹",
            "분류기",
            "amr",
            "agv",
            "특허",
            "기술",
            "솔루션",
        ),
    ),
    (
        "인프라·센터",
        (
            "물류센터",
            "허브",
            "터미널",
            "풀필먼트센터",
            "메가허브",
            "콜드체인",
            "창고",
            "인프라",
            "준공",
            "착공",
            "증설",
            "개소",
            "오픈",
            "거점",
            "기지",
            "항만",
            "공항",
            "철도",
            "부지",
            "투자",
            "설비",
            "신축",
            "확충",
        ),
    ),
    (
        "실적·재무",
        (
            "실적",
            "매출",
            "영업이익",
            "당기순이익",
            "순이익",
            "흑자",
            "적자",
            "어닝",
            "분기",
            "반기",
            "연간",
            "ipo",
            "상장",
            "주가",
            "목표가",
            "배당",
            "회사채",
            "신용등급",
            "재무",
            "자금",
            "인수",
            "합병",
            "m&a",
            "지분",
            "매각",
            "매출액",
            "영업익",
            "성장세",
            "호실적",
            "전망치",
        ),
    ),
    (
        "서비스·영업",
        (
            "배송",
            "택배",
            "주7일",
            "새벽배송",
            "당일배송",
            "도착보장",
            "풀필먼트",
            "제휴",
            "협약",
            "mou",
            "수주",
            "계약",
            "출시",
            "론칭",
            "프로모션",
            "할인",
            "구독",
            "매장",
            "점포",
            "편의점",
            "슈퍼",
            "신상품",
            "pb",
            "수출",
            "해외",
            "글로벌",
            "직구",
            "역직구",
            "물동량",
            "운임",
            "요금",
            "고객",
            "마케팅",
            "영업",
            "협업",
            "파트너십",
        ),
    ),
    (
        "ESG·채용·기타",
        (
            "esg",
            "친환경",
            "탄소",
            "전기차",
            "ev",
            "수소",
            "재활용",
            "사회공헌",
            "기부",
            "나눔",
            "봉사",
            "상생",
            "동반성장",
            "채용",
            "인사",
            "임원",
            "대표이사",
            "ceo",
            "노조",
            "파업",
            "안전",
            "산재",
            "교육",
            "인증",
            "수상",
            "대상",
            "캠페인",
        ),
    ),
]

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("collect_companies")


class PeriodSummarySchema(BaseModel):
    """Structured output for Gemini period summary."""

    lines: list[str] = Field(
        description="수집된 실제 기사 내용만 바탕으로 작성한 3~4줄 핵심 동향 요약 (각 줄은 한국어 1문장, 40~95자)"
    )


SUMMARY_SYSTEM_PROMPT = """너는 'LogiScope'의 기업 동향 분석 에디터다.
제공된 실제 기사 목록(날짜, 카테고리, 언론사, 제목)만 근거로 해당 기업의 기간별 핵심 동향을 3~4줄로 요약하라.

규칙:
1. 반드시 입력된 기사 제목과 카테고리에 실제로 등장하는 사실만 사용하라.
2. 입력에 없는 실적 수치, 날짜, 프로젝트, 해석을 절대 지어내지 마라.
3. 각 줄은 간결한 한국어 완결 문장(40~95자)으로 작성하고, 번호나 불릿 기호(-, •, 1.)를 붙이지 마라.
4. 기사 수가 적으면(1~2건) 억지로 늘리지 말고 확인된 사실 범위 내에서 2~3줄로 담백하게 작성하라.
"""


def load_config() -> dict:
    cfg_path = ROOT_DIR / "config.yaml"
    if not cfg_path.exists():
        return {}
    with cfg_path.open("r", encoding="utf-8") as f:
        return yaml.safe_load(f) or {}


def _strip_html(raw_html: str) -> str:
    if not raw_html:
        return ""
    soup = BeautifulSoup(raw_html, "html.parser")
    return normalize_whitespace(soup.get_text(" "))


def _split_title_and_source(raw_title: str) -> tuple[str, str]:
    cleaned = normalize_whitespace(raw_title)
    parts = cleaned.rsplit(" - ", 1)
    if len(parts) == 2 and 1 < len(parts[1]) <= 32:
        return parts[0].strip(), parts[1].strip()
    return cleaned, "구글뉴스"


def _parse_rss_date(entry) -> date | None:
    published = entry.get("published") or entry.get("updated") or ""
    if not published:
        return None
    try:
        dt = parsedate_to_datetime(published)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=KST)
        else:
            dt = dt.astimezone(KST)
        return dt.date()
    except Exception:
        return None


def _detect_sub_tag(company: str, title: str, snippet: str) -> str | None:
    """Return matched sub_tag (priority order) for companies with sub-tag rules, else None."""
    rules = COMPANY_SUB_TAG_RULES.get(company)
    if not rules:
        return None
    raw_text = f"{title} {snippet}".lower()
    compact_text = re.sub(r"\s+", "", raw_text)
    for tag_name, aliases in rules:
        for alias in aliases:
            alias_lower = alias.lower()
            alias_compact = re.sub(r"\s+", "", alias_lower)
            if alias_lower in raw_text or alias_compact in compact_text:
                return tag_name
    return None


def _matches_company(company: str, title: str, snippet: str) -> bool:
    """Verify the company name (or explicit alias) directly appears in title or snippet."""
    if company in COMPANY_SUB_TAG_RULES:
        return _detect_sub_tag(company, title, snippet) is not None

    raw_text = f"{title} {snippet}".lower()
    compact_text = re.sub(r"\s+", "", raw_text)
    needle = re.sub(r"\s+", "", company).lower()
    return company.lower() in raw_text or needle in compact_text


def classify_category(title: str, snippet: str = "") -> str:
    """Classify an article into one of the 5 predefined categories."""
    text = f"{title} {snippet}".lower()
    scores: dict[str, int] = {}
    for cat, keywords in CATEGORY_KEYWORDS:
        score = 0
        for kw in keywords:
            if kw in title.lower():
                score += 2
            elif kw in text:
                score += 1
        if score > 0:
            scores[cat] = score

    if not scores:
        return "ESG·채용·기타"

    # Prefer highest score; tie-break by CATEGORY_KEYWORDS priority order
    best_cat = "ESG·채용·기타"
    best_score = -1
    for cat, _ in CATEGORY_KEYWORDS:
        sc = scores.get(cat, 0)
        if sc > best_score:
            best_score = sc
            best_cat = cat
    return best_cat


def fetch_google_news_chunk(
    session,
    company: str,
    query_str: str,
    timeout: int,
    hl: str = "ko",
    gl: str = "KR",
    ceid: str = "KR:ko",
    max_items: int = 40,
) -> list[dict]:
    """Fetch articles for a single Google News RSS query."""
    rss_url = (
        "https://news.google.com/rss/search?"
        f"q={quote_plus(query_str)}&hl={hl}&gl={gl}&ceid={ceid}"
    )
    try:
        resp = session.get(rss_url, timeout=timeout)
        resp.raise_for_status()
        feed = feedparser.parse(resp.content)
    except Exception as exc:
        logger.warning("Google News RSS fetch failed (%s | %s): %s", company, query_str, exc)
        return []

    items: list[dict] = []
    for entry in feed.entries[:max_items]:
        raw_title = entry.get("title", "")
        link = (entry.get("link") or "").strip()
        if not raw_title or not link:
            continue

        title, press = _split_title_and_source(raw_title)
        source_obj = entry.get("source")
        if isinstance(source_obj, dict) and source_obj.get("title"):
            press = normalize_whitespace(source_obj["title"])

        snippet = _strip_html(entry.get("summary", ""))
        if not _matches_company(company, title, snippet):
            continue

        pub_date = _parse_rss_date(entry)
        if pub_date is None:
            continue

        item_dict = {
            "title": title,
            "url": link,
            "source": press,
            "published_at": pub_date.strftime("%Y-%m-%d"),
            "category": classify_category(title, snippet),
        }
        sub_tag = _detect_sub_tag(company, title, snippet)
        if sub_tag:
            item_dict["sub_tag"] = sub_tag
        items.append(item_dict)
    return items


def collect_for_company(
    session,
    company: str,
    today_date: date,
    backfill: bool,
    timeout: int,
    hl: str,
    gl: str,
    ceid: str,
) -> list[dict]:
    """Collect articles for a company in either 365-day backfill or 7-day daily mode."""
    collected: list[dict] = []
    cutoff_365 = today_date - timedelta(days=365)
    query_terms = COMPANY_QUERIES.get(company, (company,))

    if backfill:
        # Split past 365 days into ~30-day windows using after:/before:
        for term in query_terms:
            chunk_end = today_date + timedelta(days=1)
            while chunk_end > cutoff_365:
                chunk_start = max(cutoff_365, chunk_end - timedelta(days=30))
                query_str = (
                    f'"{term}" after:{chunk_start.strftime("%Y-%m-%d")} '
                    f'before:{chunk_end.strftime("%Y-%m-%d")}'
                )
                chunk_items = fetch_google_news_chunk(
                    session=session,
                    company=company,
                    query_str=query_str,
                    timeout=timeout,
                    hl=hl,
                    gl=gl,
                    ceid=ceid,
                    max_items=35,
                )
                collected.extend(chunk_items)
                chunk_end = chunk_start
                time.sleep(0.25)
    else:
        for term in query_terms:
            query_str = f'"{term}" when:7d'
            collected.extend(
                fetch_google_news_chunk(
                    session=session,
                    company=company,
                    query_str=query_str,
                    timeout=timeout,
                    hl=hl,
                    gl=gl,
                    ceid=ceid,
                    max_items=50,
                )
            )

    # Filter out dates outside [today - 365d, today + 1d]
    valid: list[dict] = []
    max_allowed = today_date + timedelta(days=1)
    for item in collected:
        try:
            d = date.fromisoformat(item["published_at"])
        except ValueError:
            continue
        if cutoff_365 <= d <= max_allowed:
            valid.append(item)

    logger.info(
        "[%s] Collected %d raw candidates (mode=%s)",
        company,
        len(valid),
        "backfill" if backfill else "daily",
    )
    return valid


def load_json_file(path: Path) -> dict:
    if not path.exists():
        return {}
    try:
        with path.open("r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, dict) else {}
    except Exception as exc:
        logger.warning("Failed to read %s (%s); starting fresh.", path, exc)
        return {}


def save_json_file(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)


def _article_keys(article: dict) -> tuple[str, str]:
    url_key = canonicalize_url(article.get("url", ""))
    title_key = normalize_title(article.get("title", ""))
    return url_key, title_key


def merge_and_prune_archive(
    existing_articles: list[dict],
    incoming_articles: list[dict],
    today_date: date,
) -> tuple[list[dict], set[str]]:
    """Merge incoming articles into archive with URL+title dedupe and 365-day rolling prune.

    Returns:
        (merged_articles, newly_added_norm_titles)
    """
    cutoff_str = (today_date - timedelta(days=365)).strftime("%Y-%m-%d")
    today_str = today_date.strftime("%Y-%m-%d")

    seen_urls: set[str] = set()
    seen_titles: set[str] = set()
    merged: list[dict] = []

    # 1. Retain existing non-expired articles
    for art in existing_articles:
        pub = str(art.get("published_at") or "").strip()
        if not pub or pub < cutoff_str:
            continue
        url_key, title_key = _article_keys(art)
        if not title_key:
            continue
        if (url_key and url_key in seen_urls) or title_key in seen_titles:
            continue
        if url_key:
            seen_urls.add(url_key)
        seen_titles.add(title_key)
        rec = {
            "title": str(art.get("title", "")).strip(),
            "url": str(art.get("url", "")).strip(),
            "source": str(art.get("source", "")).strip() or "구글뉴스",
            "published_at": pub,
            "category": art.get("category") if art.get("category") in CATEGORIES else classify_category(str(art.get("title", ""))),
            "collected_at": str(art.get("collected_at") or pub),
            "is_new": False,
        }
        if art.get("sub_tag"):
            rec["sub_tag"] = str(art["sub_tag"]).strip()
        merged.append(rec)

    # 2. Add genuinely new incoming articles
    newly_added_titles: set[str] = set()
    for art in incoming_articles:
        pub = str(art.get("published_at") or "").strip()
        if not pub or pub < cutoff_str:
            continue
        url_key, title_key = _article_keys(art)
        if not title_key:
            continue
        if (url_key and url_key in seen_urls) or title_key in seen_titles:
            continue
        if url_key:
            seen_urls.add(url_key)
        seen_titles.add(title_key)
        newly_added_titles.add(title_key)
        rec = {
            "title": str(art.get("title", "")).strip(),
            "url": str(art.get("url", "")).strip(),
            "source": str(art.get("source", "")).strip() or "구글뉴스",
            "published_at": pub,
            "category": art.get("category") if art.get("category") in CATEGORIES else classify_category(str(art.get("title", ""))),
            "collected_at": today_str,
            "is_new": True,
        }
        if art.get("sub_tag"):
            rec["sub_tag"] = str(art["sub_tag"]).strip()
        merged.append(rec)

    merged.sort(key=lambda x: (x["published_at"], x["title"]), reverse=True)
    return merged, newly_added_titles


def build_fallback_summary(
    company: str,
    period_label: str,
    articles: list[dict],
    category_counts: dict[str, int],
) -> list[str]:
    """Deterministic factual fallback summary using only real collected articles."""
    total = len(articles)
    if total == 0:
        return [f"최근 {period_label} 동안 수집된 {company} 기사가 없습니다."]

    ranked_cats = sorted(
        ((cat, cnt) for cat, cnt in category_counts.items() if cnt > 0),
        key=lambda x: x[1],
        reverse=True,
    )
    cat_breakdown = ", ".join(f"{cat} {cnt}건" for cat, cnt in ranked_cats[:3])
    lines = [
        f"최근 {period_label} 기준 {company} 관련 실제 수집 기사는 총 {total}건이며, {cat_breakdown} 순으로 비중이 높습니다."
    ]

    # Pick up to 3 representative recent headlines from distinct categories if possible
    picked: list[dict] = []
    used_cats: set[str] = set()
    for art in articles:
        if len(picked) >= 3:
            break
        if art["category"] not in used_cats:
            picked.append(art)
            used_cats.add(art["category"])
    for art in articles:
        if len(picked) >= 3:
            break
        if art not in picked:
            picked.append(art)

    for art in picked:
        lines.append(f"[{art['category']}] {art['title']} ({art['source']}, {art['published_at']})")

    return lines[:4]


class CompanyPeriodSummarizer:
    """Optional Gemini summarizer using the repo's google-genai v1 conventions."""

    def __init__(self, config: dict) -> None:
        gemini_cfg = config.get("gemini", {})
        self.model = (
            os.getenv("GEMINI_MODEL")
            or gemini_cfg.get("model")
            or "gemini-3.5-flash-lite"
        ).strip()
        self.api_version = (gemini_cfg.get("api_version") or "v1").strip()
        self.max_retries = int(gemini_cfg.get("max_retries", 3))
        self.base_backoff = float(gemini_cfg.get("base_backoff_seconds", 2.0))

        api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
        self.enabled = False
        self.client = None
        if api_key:
            try:
                from google import genai
                from google.genai import types

                self._types = types
                self.client = genai.Client(
                    api_key=api_key,
                    http_options=types.HttpOptions(api_version=self.api_version),
                )
                self.enabled = True
                logger.info(
                    "Gemini period summarizer ready (model=%s, api_version=%s)",
                    self.model,
                    self.api_version,
                )
            except Exception as exc:
                logger.warning("Gemini SDK unavailable; using fallback summaries: %s", exc)
        else:
            logger.info("GEMINI_API_KEY not set; using category/headline fallback summaries.")

    def summarize_period(
        self,
        company: str,
        period_label: str,
        articles: list[dict],
        category_counts: dict[str, int],
    ) -> tuple[list[str], str]:
        if not articles:
            return build_fallback_summary(company, period_label, articles, category_counts), "empty"

        if not self.enabled or self.client is None:
            return build_fallback_summary(company, period_label, articles, category_counts), "fallback"

        # Send at most 40 most recent real articles to keep prompt compact & grounded
        sample = [
            {
                "date": a["published_at"],
                "category": a["category"],
                "source": a["source"],
                "title": a["title"],
            }
            for a in articles[:40]
        ]
        user_prompt = (
            f"대상 기업: {company}\n"
            f"분석 기간: 최근 {period_label} (총 {len(articles)}건 중 최신 {len(sample)}건 제공)\n"
            f"카테고리별 건수: {json.dumps(category_counts, ensure_ascii=False)}\n"
            f"실제 기사 목록:\n{json.dumps(sample, ensure_ascii=False)}"
        )

        # Strictly omit temperature, top_p, top_k, frequency_penalty, presence_penalty, thinking_budget
        gen_config = self._types.GenerateContentConfig(
            system_instruction=SUMMARY_SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=PeriodSummarySchema,
        )

        for attempt in range(1, self.max_retries + 1):
            try:
                response = self.client.models.generate_content(
                    model=self.model,
                    contents=user_prompt,
                    config=gen_config,
                )
                parsed = getattr(response, "parsed", None)
                if isinstance(parsed, PeriodSummarySchema):
                    lines = [ln.strip() for ln in parsed.lines if ln and ln.strip()][:4]
                    if lines:
                        return lines, "gemini"
                text = (getattr(response, "text", None) or "").strip()
                if text:
                    obj = PeriodSummarySchema.model_validate_json(text)
                    lines = [ln.strip() for ln in obj.lines if ln and ln.strip()][:4]
                    if lines:
                        return lines, "gemini"
                raise ValueError("Empty Gemini summary response")
            except Exception as exc:
                msg = str(exc).lower()
                retryable = any(
                    sig in msg
                    for sig in ("429", "503", "resource_exhausted", "unavailable", "rate limit", "overloaded")
                )
                if attempt < self.max_retries and retryable:
                    sleep_sec = self.base_backoff * (2 ** (attempt - 1))
                    logger.warning(
                        "Gemini transient error for %s/%s (attempt %d/%d) — retrying in %.1fs",
                        company,
                        period_label,
                        attempt,
                        self.max_retries,
                        sleep_sec,
                    )
                    time.sleep(sleep_sec)
                    continue
                logger.warning(
                    "Gemini summary failed for %s/%s (%s); falling back.",
                    company,
                    period_label,
                    type(exc).__name__,
                )
                break

        return build_fallback_summary(company, period_label, articles, category_counts), "fallback"


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="LogiScope company analysis collector (365-day rolling archive + 4-period summary)"
    )
    parser.add_argument(
        "--backfill",
        action="store_true",
        help="Collect past 365 days in 30-day date chunks (initial or manual backfill)",
    )
    parser.add_argument(
        "--company",
        type=str,
        default="",
        help="Optional single target company name to collect (others retain existing archive)",
    )
    return parser.parse_args(argv)


def run(backfill: bool = False, only_company: str = "") -> int:
    load_dotenv(ROOT_DIR / ".env")
    config = load_config()
    collector_cfg = config.get("collectors", {})
    gnews_cfg = collector_cfg.get("google_news", {})

    timeout = int(collector_cfg.get("http_timeout_seconds", 15))
    user_agent = collector_cfg.get(
        "user_agent",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    )
    hl = gnews_cfg.get("hl", "ko")
    gl = gnews_cfg.get("gl", "KR")
    ceid = gnews_cfg.get("ceid", "KR:ko")

    now = now_kst()
    today_date = now.date()
    updated_at_str = now.strftime("%Y-%m-%d %H:%M KST")

    session = build_http_session(user_agent)
    summarizer = CompanyPeriodSummarizer(config)

    archive_data = load_json_file(ARCHIVE_PATH)
    archive_companies: dict[str, list[dict]] = archive_data.get("companies", {})
    if not isinstance(archive_companies, dict):
        archive_companies = {}

    prev_output = load_json_file(OUTPUT_PATH)
    prev_company_map: dict[str, dict] = {}
    for comp in prev_output.get("companies", []):
        if isinstance(comp, dict) and comp.get("name"):
            prev_company_map[comp["name"]] = comp

    new_archive_companies: dict[str, list[dict]] = {}
    output_companies: list[dict] = []

    for company in TARGET_COMPANIES:
        existing_list = archive_companies.get(company, [])
        if not isinstance(existing_list, list):
            existing_list = []

        if only_company and company != only_company:
            incoming = []
        else:
            incoming = collect_for_company(
                session=session,
                company=company,
                today_date=today_date,
                backfill=backfill,
                timeout=timeout,
                hl=hl,
                gl=gl,
                ceid=ceid,
            )

        merged, newly_added_titles = merge_and_prune_archive(
            existing_articles=existing_list,
            incoming_articles=incoming,
            today_date=today_date,
        )
        # Ensure existing articles for sub-tag companies carry sub_tag
        if company in COMPANY_SUB_TAG_RULES:
            for art in merged:
                if not art.get("sub_tag"):
                    detected = _detect_sub_tag(company, art["title"], "")
                    art["sub_tag"] = detected or company
        new_archive_companies[company] = merged

        today_new_count = len(newly_added_titles)
        latest_published_at = merged[0]["published_at"] if merged else ""
        prev_comp = prev_company_map.get(company, {})
        prev_periods = prev_comp.get("periods", {}) if isinstance(prev_comp, dict) else {}

        periods_out: dict[str, dict] = {}
        counts_out: dict[str, int] = {}

        for period_key, period_label, days in PERIOD_SPECS:
            cutoff_str = (today_date - timedelta(days=days)).strftime("%Y-%m-%d")
            bucket_articles = [a for a in merged if a["published_at"] >= cutoff_str]
            counts_out[period_key] = len(bucket_articles)

            cat_counts = {cat: 0 for cat in CATEGORIES}
            for art in bucket_articles:
                cat = art["category"] if art["category"] in cat_counts else "ESG·채용·기타"
                cat_counts[cat] += 1

            # Determine whether to reuse cached LLM summary to save API quota
            prev_p = prev_periods.get(period_key, {}) if isinstance(prev_periods, dict) else {}
            prev_lines = prev_p.get("summary_lines")
            prev_source = prev_p.get("summary_source")
            prev_count = prev_p.get("count")

            has_new_in_bucket = any(a.get("is_new") for a in bucket_articles)
            can_reuse_cached = (
                not backfill
                and isinstance(prev_lines, list)
                and len(prev_lines) > 0
                and prev_source == "gemini"
                and prev_count == len(bucket_articles)
                and (
                    (period_key == "1m" and not has_new_in_bucket)
                    or (period_key != "1m" and today_new_count == 0)
                )
            )

            if not bucket_articles:
                summary_lines, summary_source = (
                    [f"최근 {period_label} 동안 수집된 {company} 기사가 없습니다."],
                    "empty",
                )
            elif can_reuse_cached:
                summary_lines, summary_source = prev_lines, "gemini"
            else:
                summary_lines, summary_source = summarizer.summarize_period(
                    company=company,
                    period_label=period_label,
                    articles=bucket_articles,
                    category_counts=cat_counts,
                )

            # Frontend article shape
            clean_articles = []
            for a in bucket_articles:
                item_out = {
                    "title": a["title"],
                    "url": a["url"],
                    "source": a["source"],
                    "published_at": a["published_at"],
                    "category": a["category"],
                    "is_new": bool(a.get("is_new", False)),
                }
                if a.get("sub_tag"):
                    item_out["sub_tag"] = a["sub_tag"]
                clean_articles.append(item_out)

            periods_out[period_key] = {
                "label": period_label,
                "days": days,
                "count": len(clean_articles),
                "summary_lines": summary_lines,
                "summary_source": summary_source,
                "category_counts": cat_counts,
                "articles": clean_articles,
            }

        company_out = {
            "name": company,
            "today_new_count": today_new_count,
            "latest_published_at": latest_published_at,
            "counts": counts_out,
            "periods": periods_out,
        }
        if company in COMPANY_SCOPE_LABELS:
            company_out["scope_label"] = COMPANY_SCOPE_LABELS[company]
        output_companies.append(company_out)
        logger.info(
            "[%s] Archive=%d | New=%d | 1m=%d, 3m=%d, 6m=%d, 1y=%d",
            company,
            len(merged),
            today_new_count,
            counts_out["1m"],
            counts_out["3m"],
            counts_out["6m"],
            counts_out["1y"],
        )

    archive_payload = {
        "updated_at": updated_at_str,
        "retention_days": 365,
        "target_companies": TARGET_COMPANIES,
        "companies": new_archive_companies,
    }
    output_payload = {
        "updated_at": updated_at_str,
        "schedule_note": "매일 06:50 자동 갱신",
        "categories": CATEGORIES,
        "period_order": [key for key, _, _ in PERIOD_SPECS],
        "period_labels": {key: label for key, label, _ in PERIOD_SPECS},
        "companies": output_companies,
    }

    save_json_file(ARCHIVE_PATH, archive_payload)
    save_json_file(OUTPUT_PATH, output_payload)
    logger.info("Saved %s and %s", ARCHIVE_PATH.relative_to(ROOT_DIR), OUTPUT_PATH.relative_to(ROOT_DIR))
    return 0


if __name__ == "__main__":
    args = parse_args()
    raise SystemExit(run(backfill=args.backfill, only_company=args.company.strip()))
