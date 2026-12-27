"""Weekly 5-minute interview speech generator for LogiScope (7-day cycle).

Generates docs/data/speech.json with seamless continuous segments
(`intro` / `A` / `B` / `C` / `D` / `outro`) grounded strictly in real items
collected over the last 7 days. Never fabricates dummy/sample data when API key
or real source items are unavailable.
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
    intro: str = Field(
        default="",
        description="짧은 도입 인사 1~2문장 (선택, 자연스럽게 A 구간으로 이어지도록 작성. 소제목/번호 금지)",
    )
    segment_a: str = Field(
        description="A(산업 특성) 구간 본문. intro에서 자연스럽게 이어지며 B로 넘어가는 구어체 문단 (소제목·번호·기호 금지)"
    )
    segment_b: str = Field(
        description="B(제품·기술 트렌드) 구간 본문. A에서 자연스러운 접속어로 이어지는 구어체 문단 (소제목·번호·기호 금지)"
    )
    segment_c: str = Field(
        description="C(최근 이슈) 구간 본문. B에서 자연스러운 접속어로 이어지는 구어체 문단 (소제목·번호·기호 금지)"
    )
    segment_d: str = Field(
        description="D(신제품·서비스 전략 및 지원자 시사점) 구간 본문. C에서 자연스럽게 이어지는 구어체 문단 (소제목·번호·기호 금지)"
    )
    outro: str = Field(
        default="",
        description="짧은 마무리 멘트 1~2문장 (선택, D 구간에서 자연스럽게 마무리. 소제목/번호 금지)",
    )
    sources: list[SpeechSource] = Field(
        description="스피치 작성에 실제 근거로 활용한 최근 7일 수집 자료 2~3건"
    )


SPEECH_SYSTEM_PROMPT = """너는 'LogiScope'의 물류관리(운영) 직무 면접 대비 5분 스피치 작성 코치다.
반드시 아래 규칙을 지켜 JSON으로만 응답하라.

1. 하나의 완성된 단일 원고 흐름 (구간 배열 출력, 소제목·번호·기호 절대 금지):
   - 출력은 `intro`, `segment_a`(산업 특성), `segment_b`(제품·기술 트렌드), `segment_c`(최근 이슈), `segment_d`(신제품·서비스 전략), `outro` 필드로 나누어 담되, 각 필드를 순서대로 이어 붙였을 때 **처음부터 끝까지 한 편의 완성된 구어체 면접 대본**처럼 매끄럽게 이어져야 한다.
   - 문단과 문단 사이는 자연스러운 접속어·전환 문장("이러한 산업 구조 변화 속에서...", "이번 주 주목할 만한 현안으로는...", "이러한 흐름에 발맞추어...")으로 연결하라.
   - 어떤 필드 안에도 `A.`, `1.`, `[산업 특성]`, `-`, `**` 같은 소제목·번호·글머리·마크다운 기호를 절대 넣지 마라.
2. 분량 및 어조:
   - 모든 구간을 합친 전체 원고가 한국어 공백 포함 **1,200~1,500자 내외**(천천히 말했을 때 약 5분 분량)가 되도록 균형 있게 작성하라.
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


def _clean_segment_text(raw_text: str) -> str:
    """Normalize whitespace and strip any accidental heading/bullet markers."""
    text = str(raw_text or "").replace("\r\n", "\n").strip()
    lines = []
    for line in text.split("\n"):
        line = re.sub(r"^\s*(?:#{1,6}\s*|[A-Da-d0-9]+[.)]\s*|[-*•]\s*|\[[^\]]{1,20}\]\s*)", "", line).strip()
        line = line.replace("**", "")
        if line:
            lines.append(line)
    return " ".join(lines).strip()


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

    if not isinstance(existing.get("segments"), list) or not existing.get("segments"):
        logger.info("Existing speech.json lacks 'segments' array; regenerating.")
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
        "아래 실제 자료만을 근거로 intro/A/B/C/D/outro가 하나의 자연스러운 5분 면접 대본"
        "(공백 포함 1,200~1,500자)으로 이어지도록 작성하라.\n"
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

    raw_segments = [
        ("intro", "", parsed.intro),
        ("A", "산업 특성", parsed.segment_a),
        ("B", "제품·기술 트렌드", parsed.segment_b),
        ("C", "최근 이슈", parsed.segment_c),
        ("D", "신제품·서비스 전략", parsed.segment_d),
        ("outro", "", parsed.outro),
    ]
    segments = []
    for seg_id, label, raw_txt in raw_segments:
        cleaned = _clean_segment_text(raw_txt)
        if cleaned:
            segments.append({"id": seg_id, "label": label, "text": cleaned})

    if not segments:
        return False

    script_text = "\n\n".join(seg["text"] for seg in segments)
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
        "segments": segments,
        "script": script_text,
        "sources": [src.model_dump() for src in (parsed.sources or [])[:3]],
    }

    speech_path.parent.mkdir(parents=True, exist_ok=True)
    speech_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    logger.info(
        "Generated %s (%d segments, %d chars, %d source items, next update %s)",
        speech_path,
        len(segments),
        total_chars,
        len(recent_items),
        next_update,
    )
    return True
