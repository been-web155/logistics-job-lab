"""Daily incremental collector & summarizer entry point for LogiScope.

Usage:
    python scripts/run_daily.py
    python scripts/run_daily.py --force-speech
"""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

import yaml
from dotenv import load_dotenv

# Ensure project root is on sys.path when executed as `python scripts/run_daily.py`
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from collectors.base import RawItem, make_item_id, today_kst_str
from collectors.google_news_collector import collect_google_news
from collectors.kiet_collector import collect_kiet
from collectors.naver_research_collector import collect_naver_research
from collectors.thesis_collector import collect_thesis
from pipeline.speech_generator import generate_weekly_speech_if_needed
from pipeline.summarizer import GeminiSummarizer
from pipeline.updater import IncrementalStore

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("run_daily")


def load_config(root_dir: Path) -> dict:
    cfg_path = root_dir / "config.yaml"
    with cfg_path.open("r", encoding="utf-8") as f:
        return yaml.safe_load(f)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="LogiScope daily collector & speech generator")
    parser.add_argument(
        "--force-speech",
        action="store_true",
        help="Force regeneration of weekly 5-minute interview speech (docs/data/speech.json)",
    )
    return parser.parse_args(argv)


def run(force_speech: bool = False) -> int:
    load_dotenv(ROOT_DIR / ".env")
    config = load_config(ROOT_DIR)
    store = IncrementalStore(ROOT_DIR, config)
    summarizer = GeminiSummarizer(config)

    collector_specs = [
        ("google_news", collect_google_news),
        ("kiet", collect_kiet),
        ("naver_research", collect_naver_research),
        ("thesis", collect_thesis),
    ]

    all_candidates: list[RawItem] = []
    for name, fn in collector_specs:
        try:
            items = fn(config)
            logger.info("Collector '%s' returned %d items", name, len(items))
            all_candidates.extend(items)
        except Exception as exc:
            # Strictly isolate per-source failures so remaining sources and deploy succeed
            logger.exception("Collector '%s' failed (isolated, continuing): %s", name, exc)

    # Pre-filter candidates that are already stored (avoid unnecessary Gemini API calls)
    new_candidates: list[tuple[str, RawItem]] = []
    for raw in all_candidates:
        item_id = make_item_id(raw.source_type, raw.url, raw.title)
        if store.is_duplicate(item_id, raw.url, raw.title):
            continue
        new_candidates.append((item_id, raw))

    max_per_run = int(config.get("gemini", {}).get("max_items_per_run", 25))
    if len(new_candidates) > max_per_run:
        logger.info(
            "Trimming %d new candidates to max_items_per_run=%d",
            len(new_candidates),
            max_per_run,
        )
        new_candidates = new_candidates[:max_per_run]

    logger.info("Processing %d brand-new candidates with Gemini", len(new_candidates))

    added_by_category = {"A": 0, "B": 0, "C": 0, "D": 0}
    today_str = today_kst_str()

    if not summarizer.enabled:
        logger.warning(
            "Skipping Gemini enrichment because GEMINI_API_KEY is not configured; "
            "existing archive will be preserved and last_checked_at updated."
        )
    else:
        for item_id, raw in new_candidates:
            enriched = summarizer.summarize(raw)
            if enriched is None:
                continue
            if not enriched.is_relevant:
                logger.info("Filtered irrelevant item: %s", raw.title[:60])
                continue

            tags = [t.lstrip("#").strip() for t in (enriched.tags or []) if t.strip()][:3]
            if not tags:
                tags = ["물류산업", "운영관리"]

            record = {
                "id": item_id,
                "category": enriched.category,
                "sector": enriched.sector,
                "source_type": raw.source_type,
                "source_name": raw.source_name,
                "date": raw.date,
                "added_at": today_str,
                "title": enriched.clean_title.strip() or raw.title,
                "summary": enriched.summary.strip(),
                "tags": tags,
                "job_impact": enriched.job_impact.strip(),
                "url": raw.url,
            }
            if store.add_item(record, raw_title=raw.title):
                added_by_category[enriched.category] = (
                    added_by_category.get(enriched.category, 0) + 1
                )

    store.finalize_and_export(added_by_category)
    generate_weekly_speech_if_needed(ROOT_DIR, config, store.items, force=force_speech)
    return 0


if __name__ == "__main__":
    args = parse_args()
    raise SystemExit(run(force_speech=args.force_speech))
