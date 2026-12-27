"""Weekly 5-minute interview speech generator for LogiScope (7-day cycle).

Generates docs/data/speech.json as a single continuous spoken interview script
(`script`) grounded strictly in real items collected over the last 7 days.
Never fabricates dummy/sample data when API key or real source items are unavailable.
"""

from __future__ import annotations

import json
import logging
import os
import re
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from collectors.base import now_kst, today_kst_str

logger = logging.getLogger(__name__)


class SpeechSource(BaseModel):
    title: str = Field(description="근거가 된 실제 수집 기사의 원제목")
    source: str = Field(description="출처명 (예: 언론사명, KIET, 증권사명)")
    date: str = Field(description="발행일 (YYYY-MM-DD)")
    url: str = Field(default="", description="원문 URL (제공된 URL 그대로 사용)")


class WeeklySpeechOutput(BaseModel):
    script: str = Field(
        description=(
            "면접에서 처음부터 끝까지 자연스럽게 이어 말할 수 있는 하나의 완성된 구어체 원고 "
            "(공백 포함 1,200~1,500자 내외). 소제목·번호·글머리 기호(1., -, ** 등)를 절대 쓰지 말고, "
            "호흡을 위한 문단 구분(\\n\\n)만 사용해 도입 인사 → 산업 특성 → 제품·기술 트렌드 → "
            "최근 이슈 → 신제품·서비스 전략 → 마무리 멘트가 자연스럽게 이어지도록 작성."
        )
    )
    sources: list[SpeechSource] = Field(
        description="스피치 작성에 실제 근거로 활용한 최근 7일 수집 자료 2~3건"
    )


SPEECH_SYSTEM_PROMPT = """너는 'LogiScope'의 물류관리(운영) 직무 면접 대비 5분 스피치 작성 코치다.
반드시 아래 규칙을 지켜 JSON으로만 응답하라.

1. 하나의 완성된 단일 원고(소제목·번호·글머리 금지):
   - 4가지 영역(산업 특성, 제품·기술 트렌드, 최근 이슈, 신제품·서비스 전략)의 내용을 모두 빠짐없이 녹여내되, 소제목·번호·글머리 기호(`1.`, `01.`, `-`, `*`, `**산업 특성**`, `[산업 특성]` 등)로 절대 끊지 마라.
   - 반드시 **도입 인사 → 산업 특성 → 제품·기술 트렌드 → 최근 이슈 → 신제품·서비스 전략 → 마무리 멘트** 순서로, 문단과 문단 사이가 자연스러운 접속어와 전환 문장으로 매끄럽게 이어지는 **하나의 구어체(면접 발표 톤) 원고**로 작성하라.
   - 문단 구분은 호흡을 위한 빈 줄(`\n\n`)만 사용하고, 마크다운 강조(`**`, `#` 등)를 쓰지 마라.
2. 분량 및 어조:
   - 전체 원고가 한국어 공백 포함 **1,200~1,500자 내외**(천천히 말했을 때 약 5분 분량)가 되도록 작성하라.
   - 면접관 앞에서 바로 발표할 수 있는 자연스러운 구어체("~입니다", "~라고 생각합니다")로 작성하라.
3. 엄격한 사실 기반 규칙 (환각 절대 금지):
   - 오직 입력으로 제공된 최근 7일간의 실제 수집 자료(제목, 요약, 시사점, 출처)에 실제로 등장하는 사실·수치·키워드만 사용하라.
   - 제공된 자료에 없는 수치, 기업명, 사건, 개념을 절대 지어내거나 추론해 넣지 마라.
4. 참고 출처:
   - `sources`에는 입력 자료 중 실제로 스피치에 인용한 2~3건의 `title`, `source`, `date`, `url`을 정확히 그대로 기재하라.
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


def _clean_script_text(raw_script: str) -> str:
    """Normalize line breaks and strip accidental markdown headings/bullets."""
    text = str(raw_script or "").replace("\r\n", "\n").strip()
    paragraphs = []
    for block in re.split(r"\n\s*\n", text):
        cleaned_lines = []
        for line in block.split("\n"):
            line = re.sub(r"^\s*(?:#{1,6}\s*|\d+[.)]\s*|[-*•]\s*)", "", line).strip()
            line = line.replace("**", "")
            if line:
                cleaned_lines.append(line)
        if cleaned_lines:
            paragraphs.append(" ".join(cleaned_lines))
    return "\n\n".join(paragraphs)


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

    if not existing.get("script"):
        logger.info("Existing speech.json uses legacy format without 'script'; regenerating.")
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
        "아래 실제 자료만을 근거로 소제목·번호 없이 자연스럽게 이어지는 5분 면접 스피치 원고"
        "(공백 포함 1,200~1,500자)를 작성하라.\n"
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

    script_text = _clean_script_text(parsed.script)
    if not script_text:
        return False

    total_chars = len(script_text)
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
        "script": script_text,
        "sources": [src.model_dump() for src in (parsed.sources or [])[:3]],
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
