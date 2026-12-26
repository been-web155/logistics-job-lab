"""Weekly 5-minute interview speech generator for LogiScope (7-day cycle).

Generates docs/data/speech.json grounded strictly in real items collected
over the last 7 days. Never fabricates dummy/sample data when API key or
real source items are unavailable.
"""

from __future__ import annotations

import json
import logging
import os
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from collectors.base import now_kst, today_kst_str

logger = logging.getLogger(__name__)


class SpeechReference(BaseModel):
    title: str = Field(description="근거가 된 실제 수집 기사의 원제목")
    source: str = Field(description="출처명 (예: 언론사명, KIET, 증권사명)")
    date: str = Field(description="발행일 (YYYY-MM-DD)")
    url: str = Field(default="", description="원문 URL (제공된 URL 그대로 사용)")


class WeeklySpeechOutput(BaseModel):
    industry: str = Field(
        description="1. 산업 특성 (현재 물류 산업의 핵심 구조·흐름, 구어체 면접 발표 톤, 공백 포함 280~380자)"
    )
    tech: str = Field(
        description="2. 제품·기술 트렌드 (자동화, AI, 플랫폼, 친환경 등 실제 기사 기반, 공백 포함 280~380자)"
    )
    issue: str = Field(
        description="3. 최근 이슈 (이번 주 주목할 만한 주요 사건·동향, 공백 포함 280~380자)"
    )
    strategy: str = Field(
        description="4. 신제품·서비스 전략 (기업들의 대응 전략 및 지원자 관점 시사점, 공백 포함 280~380자)"
    )
    references: list[SpeechReference] = Field(
        description="스피치 작성에 실제 근거로 활용한 최근 7일 수집 자료 2~3건"
    )


SPEECH_SYSTEM_PROMPT = """너는 'LogiScope'의 물류관리(운영) 직무 면접 대비 5분 스피치 작성 코치다.
반드시 아래 규칙을 지켜 JSON으로만 응답하라.

1. 엄격한 사실 기반 (환각 절대 금지):
   - 오직 입력으로 제공된 최근 7일간의 실제 수집 자료(제목, 요약, 시사점, 출처)에 등장하는 사실·사건·키워드만 사용하라.
   - 제공된 자료에 없는 수치, 기업명, 사건, 개념을 절대 지어내거나 추론해 넣지 마라.
2. 분량 및 어조:
   - 전체 4개 섹션 합계가 한국어 공백 포함 **1,200~1,500자 내외**(약 5분 구두 발표 분량)가 되도록 균형 있게 작성하라.
   - 자연스러운 구어체·면접 발표 톤("~입니다", "~라고 볼 수 있습니다")으로 작성하라.
3. 4개 섹션 구성:
   - industry (산업 특성): 최근 자료에서 드러나는 물류 산업의 구조와 흐름
   - tech (제품·기술 트렌드): 자동화, AI, 플랫폼, 시뮬레이션, 친환경 등 실제 자료 기반 기술 변화
   - issue (최근 이슈): 이번 주 주목할 만한 주요 사건·현안
   - strategy (신제품·서비스 전략): 업계의 대응 전략과 물류관리(운영) 지원자 관점의 실무 시사점
4. 근거 출처:
   - references에는 입력 자료 중 실제로 스피치에 인용한 2~3건의 title, source, date, url을 정확히 그대로 기재하라.
"""


def _is_retryable_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(
        sig in msg
        for sig in ("429", "503", "resource_exhausted", "unavailable", "rate limit", "overloaded")
    )


def _parse_iso_date(val: str | None) -> date | None:
    if not val:
        return None
    try:
        return date.fromisoformat(str(val)[:10])
    except ValueError:
        return None


def should_regenerate_speech(speech_path: Path, today: date, force: bool = False) -> bool:
    """Return True if speech.json should be generated or refreshed (7-day cycle or Monday)."""
    if force:
        logger.info("Speech regeneration forced via --force-speech.")
        return True
    if not speech_path.exists():
        logger.info("speech.json does not exist yet; scheduling initial generation.")
        return True

    try:
        existing = json.loads(speech_path.read_text(encoding="utf-8"))
    except Exception:
        logger.warning("Existing speech.json is unreadable; regenerating.")
        return True

    gen_date = _parse_iso_date(existing.get("generated_date"))
    if gen_date is None:
        return True

    days_elapsed = (today - gen_date).days
    if days_elapsed >= 7:
        logger.info("Last speech was %d days ago (>= 7); regenerating.", days_elapsed)
        return True

    # Refresh on Monday if not already generated today
    if today.weekday() == 0 and gen_date < today:
        logger.info("Weekly Monday refresh triggered for speech.json.")
        return True

    logger.info(
        "speech.json is up to date (generated %s, next update %s); skipping.",
        gen_date.isoformat(),
        existing.get("next_update_date"),
    )
    return False


def _filter_recent_real_items(items: list[dict], today: date, days: int = 7) -> list[dict]:
    cutoff = (today - timedelta(days=days)).isoformat()
    recent: list[dict] = []
    for it in items:
        if it.get("is_seed") or str(it.get("id", "")).startswith("seed-"):
            continue
        item_date = str(it.get("added_at") or it.get("date") or "")[:10]
        if item_date >= cutoff:
            recent.append(it)
    return recent


def generate_weekly_speech_if_needed(
    root_dir: Path,
    config: dict,
    items: list[dict],
    force: bool = False,
) -> bool:
    """Generate docs/data/speech.json if due (or forced). Returns True if written."""
    docs_data_dir = root_dir / config.get("paths", {}).get("docs_data_dir", "docs/data")
    speech_path = docs_data_dir / "speech.json"
    today = now_kst().date()

    if not should_regenerate_speech(speech_path, today, force=force):
        return False

    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key:
        logger.warning(
            "GEMINI_API_KEY is not set; skipping speech.json generation (no dummy fallback)."
        )
        return False

    recent_items = _filter_recent_real_items(items, today, days=7)
    if not recent_items:
        logger.warning(
            "No real items collected in the last 7 days; skipping speech.json generation."
        )
        return False

    # Prepare compact factual context (up to 30 most recent items)
    context_items = [
        {
            "category": it.get("category"),
            "sector": it.get("sector"),
            "date": it.get("date"),
            "source": it.get("source_name"),
            "title": it.get("title"),
            "summary": it.get("summary"),
            "job_impact": it.get("job_impact"),
            "url": it.get("url", ""),
        }
        for it in recent_items[:30]
    ]

    gemini_cfg = config.get("gemini", {})
    model = (
        os.getenv("GEMINI_MODEL")
        or gemini_cfg.get("model")
        or "gemini-3.5-flash-lite"
    ).strip()
    api_version = (gemini_cfg.get("api_version") or "v1").strip()
    max_retries = int(gemini_cfg.get("max_retries", 3))
    base_backoff = float(gemini_cfg.get("base_backoff_seconds", 2.0))

    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(api_version=api_version),
    )

    user_prompt = (
        f"기준일: {today.isoformat()} (최근 7일간 수집된 실제 자료 {len(context_items)}건)\n"
        "아래 실제 자료만을 근거로 5분 면접 스피치(공백 포함 1,200~1,500자)를 작성하라.\n"
        + json.dumps(context_items, ensure_ascii=False, indent=2)
    )

    gen_config = types.GenerateContentConfig(
        system_instruction=SPEECH_SYSTEM_PROMPT,
        response_mime_type="application/json",
        response_schema=WeeklySpeechOutput,
    )

    parsed: WeeklySpeechOutput | None = None
    for attempt in range(1, max_retries + 1):
        try:
            response = client.models.generate_content(
                model=model,
                contents=user_prompt,
                config=gen_config,
            )
            obj = getattr(response, "parsed", None)
            if isinstance(obj, WeeklySpeechOutput):
                parsed = obj
                break
            text = (getattr(response, "text", None) or "").strip()
            if text:
                parsed = WeeklySpeechOutput.model_validate_json(text)
                break
            raise ValueError("Empty response from Gemini API")
        except Exception as exc:
            if attempt < max_retries and _is_retryable_error(exc):
                sleep_sec = base_backoff * (2 ** (attempt - 1))
                logger.warning(
                    "Speech generation transient error (attempt %d/%d): %s — retrying in %.1fs",
                    attempt,
                    max_retries,
                    exc,
                    sleep_sec,
                )
                time.sleep(sleep_sec)
                continue
            logger.error("Speech generation failed: %s", exc)
            return False

    if parsed is None:
        return False

    sections = [
        {"key": "industry", "number": "01", "title": "산업 특성", "content": parsed.industry.strip()},
        {"key": "tech", "number": "02", "title": "제품·기술 트렌드", "content": parsed.tech.strip()},
        {"key": "issue", "number": "03", "title": "최근 이슈", "content": parsed.issue.strip()},
        {"key": "strategy", "number": "04", "title": "신제품·서비스 전략", "content": parsed.strategy.strip()},
    ]
    total_chars = sum(len(s["content"]) for s in sections)
    period_start = (today - timedelta(days=7)).isoformat()
    next_update = (today + timedelta(days=7)).isoformat()

    payload: dict[str, Any] = {
        "generated_date": today_kst_str(),
        "next_update_date": next_update,
        "period_start": period_start,
        "period_end": today_kst_str(),
        "estimated_minutes": 5,
        "char_count": total_chars,
        "source_count": len(recent_items),
        "sections": sections,
        "references": [ref.model_dump() for ref in (parsed.references or [])[:3]],
    }

    speech_path.parent.mkdir(parents=True, exist_ok=True)
    speech_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    logger.info(
        "Generated %s (%d chars, %d source items, next update %s)",
        speech_path,
        total_chars,
        len(recent_items),
        next_update,
    )
    return True
