"""Gemini API summarizer using official google-genai SDK (v1, Structured Output).

Strict model parameter rules for gemini-3.5-flash-lite:
- Do NOT pass: temperature, top_p, top_k, frequency_penalty, presence_penalty, thinking_budget.
- Use explicit model name (from GEMINI_MODEL env or config.yaml, default gemini-3.5-flash-lite).
- Use Structured Output (JSON schema via Pydantic) + exponential backoff on 429/503 (max 3 retries).
"""

from __future__ import annotations

import json
import logging
import os
import re
import time
from typing import Literal

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from collectors.base import RawItem

logger = logging.getLogger(__name__)

CategoryCode = Literal["A", "B", "C", "D"]
SectorName = Literal[
    "전체",
    "유통·풀필먼트",
    "편의점·콜드체인",
    "택배·3PL",
    "제조SCM",
]


class EnrichedAnalysis(BaseModel):
    """Structured output schema returned by Gemini for a single logistics item."""

    is_relevant: bool = Field(
        description="순수 물류 산업·업태·공급망·유통운영과 직접 관련이 있으면 true, 단순 개별기업 주가/광고/무관 기사면 false"
    )
    category: CategoryCode = Field(
        description="A(산업특성) | B(제품·기술 트렌드) | C(최근 이슈) | D(신제품·신규 운영모델 전략)"
    )
    sector: SectorName = Field(
        description="가장 적합한 업태 1개: 전체 | 유통·풀필먼트 | 편의점·콜드체인 | 택배·3PL | 제조SCM"
    )
    clean_title: str = Field(
        description="원문 텍스트에 실제로 등장하는 사실·키워드만 사용해 간결하게 다듬은 한국어 제목 (50자 이내). 원문에 없는 개념(예: SCM, 스마트물류, AI 에이전트 등) 절대 추가 금지, 제목 핵심 키워드는 summary에도 반드시 포함."
    )
    summary: str = Field(
        description="원문 텍스트에 실제로 등장하는 사실·수치·키워드만 반영한 1~2줄 요약 (한국어, 110~180자). 원문에 없는 개념 추론·확장 절대 금지, clean_title의 핵심 키워드와 근거를 반드시 포함."
    )
    job_impact: str = Field(
        description="물류관리(운영) 직무 시사점 1~2줄 (KPI, 원가·재고·배차·센터운영·SLA 등 실무 연결 관점, 80~150자)"
    )
    tags: list[str] = Field(
        description="핵심 해시태그 2~3개 (# 기호 제외, 각 2~10자)"
    )


SYSTEM_PROMPT = """너는 'LogiScope'의 물류관리(운영) 직무 대비 순수 산업·업태 분석 에디터다.
다음 원칙을 반드시 지켜 JSON으로만 응답하라.

1. 엄격한 사실 기반 작성 규칙 (최우선 원칙):
   - 반드시 제공된 원문 텍스트(title, snippet)에 **실제로 등장하는 사실·수치·키워드만** 사용하라.
   - 원문에 없는 개념(예: `SCM`, `스마트물류`, `AI 에이전트`, `AX`, `풀필먼트`, `콜드체인` 등)을 제목(`clean_title`)이나 요약(`summary`)에 임의로 추론·확장해 끼워 넣지 마라.
   - 제목(`clean_title`)에 사용한 핵심 키워드·약어는 반드시 요약 본문(`summary`)에도 원문 근거와 함께 그대로 포함되어야 한다.
   - 원문 내용이 지나치게 빈약하거나 물류 산업·운영 주제와 직접 관련이 없으면 억지로 끼워 맞춰 요약하지 말고 반드시 `is_relevant: false`로 수집 대상에서 제외하라.
2. 순수 산업·업태 분석 집중:
   - 특정 개별 기업의 단순 홍보·주가 보도는 제외하고, 실제 원문이 다루는 물류 업태(유통·풀필먼트, 편의점·콜드체인, 택배·3PL, 제조SCM)와 산업 구조 관점으로 정리하라.
   - 5분 스피치, 면접 대본, 타이머 문구는 절대 넣지 마라.
3. 카테고리 분류 기준:
   - A (산업특성): 업태별 구조, 물류비·원가 구조, 공급망 체계, 장기 산업 동향
   - B (제품·기술 트렌드): 자동화 설비, 로봇(AMR/AGV), WMS/TMS/AI 수요예측, 친환경·그린 물류 기술
   - C (최근 이슈): 배송 체계 변화(주7일 등), 운임·유가·인력·규제, 공급망 교란 등 현안
   - D (신제품 전략): 신규 풀필먼트 서비스, 콜드체인 고도화 모델, 구독형·당일/새벽 배송 운영모델 전략
4. 메타데이터 전용 항목 처리:
   - 입력에 `metadata_only: true`가 표시되어 있거나 본문 스니펫이 없는 경우, 본문에 없는 수치·통계·실적을 절대 지어내지 말고 원제목에 실제로 명시된 범위 내에서만 담백하게 정리하라.
   - 원제목만으로 물류 운영과의 직접 연관성이 불분명하면 `is_relevant: false`로 제외하라.
5. 관련성 필터링:
   - 단순 개별 기업 실적 속보, 주식 매수/목표가 추천, 부동산/정치/연예 등 물류 운영과 무관한 항목은 `is_relevant: false`로 표시하라.
"""


def _validate_grounded_result(raw: RawItem, result: EnrichedAnalysis) -> EnrichedAnalysis | None:
    """Reject or sanitize results where title introduces acronyms absent from source or summary."""
    if not result.is_relevant:
        return result

    source_text = f"{raw.title} {raw.snippet}".lower()
    summary_text = (result.summary or "").lower()
    title_acronyms = re.findall(r"[A-Z]{2,}[0-9]*", result.clean_title or "")

    ungrounded = [
        ac
        for ac in title_acronyms
        if ac.lower() not in source_text or ac.lower() not in summary_text
    ]
    if ungrounded:
        logger.info(
            "Dropping ungrounded item (title acronyms %s missing in source/summary): %s",
            ungrounded,
            result.clean_title[:60],
        )
        return None
    return result


def _is_retryable_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    retry_signals = (
        "429",
        "503",
        "resource_exhausted",
        "unavailable",
        "rate limit",
        "overloaded",
        "temporarily",
    )
    return any(sig in msg for sig in retry_signals)


class GeminiSummarizer:
    """Wrapper around google-genai Client with Structured Output and retry logic."""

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
        self.enabled = bool(api_key)
        self.client = None
        if self.enabled:
            self.client = genai.Client(
                api_key=api_key,
                http_options=types.HttpOptions(api_version=self.api_version),
            )
            logger.info(
                "GeminiSummarizer initialized (model=%s, api_version=%s)",
                self.model,
                self.api_version,
            )
        else:
            logger.warning("GEMINI_API_KEY is not set; Gemini enrichment will be skipped.")

    def _build_user_prompt(self, raw: RawItem) -> str:
        payload = {
            "source_type": raw.source_type,
            "source_name": raw.source_name,
            "date": raw.date,
            "category_hint": raw.category_hint,
            "metadata_only": raw.metadata_only,
            "title": raw.title,
            "snippet": raw.snippet,
        }
        return (
            "아래 수집 자료를 분석해 지정된 JSON 스키마로 정리하라.\n"
            + json.dumps(payload, ensure_ascii=False, indent=2)
        )

    def summarize(self, raw: RawItem) -> EnrichedAnalysis | None:
        """Analyze and summarize a single RawItem. Returns None on failure or irrelevance."""
        if not self.enabled or self.client is None:
            return None

        user_prompt = self._build_user_prompt(raw)
        # Strictly omit temperature, top_p, top_k, frequency_penalty, presence_penalty, thinking_budget
        gen_config = types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=EnrichedAnalysis,
        )

        last_err: Exception | None = None
        for attempt in range(1, self.max_retries + 1):
            try:
                response = self.client.models.generate_content(
                    model=self.model,
                    contents=user_prompt,
                    config=gen_config,
                )
                parsed = getattr(response, "parsed", None)
                if isinstance(parsed, EnrichedAnalysis):
                    return _validate_grounded_result(raw, parsed)
                text = (getattr(response, "text", None) or "").strip()
                if text:
                    return _validate_grounded_result(raw, EnrichedAnalysis.model_validate_json(text))
                raise ValueError("Empty response from Gemini API")
            except Exception as exc:
                last_err = exc
                if attempt < self.max_retries and _is_retryable_error(exc):
                    sleep_sec = self.base_backoff * (2 ** (attempt - 1))
                    logger.warning(
                        "Gemini transient error (attempt %d/%d) for '%s': %s — retrying in %.1fs",
                        attempt,
                        self.max_retries,
                        raw.title[:40],
                        exc,
                        sleep_sec,
                    )
                    time.sleep(sleep_sec)
                    continue
                logger.error(
                    "Gemini summarization failed for '%s': %s",
                    raw.title[:50],
                    exc,
                )
                break

        if last_err:
            logger.debug("Final Gemini error detail: %r", last_err)
        return None
