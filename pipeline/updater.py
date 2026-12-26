"""Incremental accumulation, deduplication, and frontend JSON export for LogiScope."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from collectors.base import (
    KST,
    canonicalize_url,
    normalize_title,
    now_kst,
    today_kst_str,
)

logger = logging.getLogger(__name__)

VALID_CATEGORIES = ("A", "B", "C", "D")


def _load_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        logger.warning("Failed to parse JSON %s: %s", path, exc)
        return default


def _write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


class IncrementalStore:
    """Manages canonical data/items.json, data/state.json, and docs/data/*.json exports."""

    def __init__(self, root_dir: Path, config: dict) -> None:
        self.root_dir = root_dir
        self.config = config
        paths_cfg = config.get("paths", {})
        self.items_path = root_dir / paths_cfg.get("canonical_items", "data/items.json")
        self.state_path = root_dir / paths_cfg.get("state_file", "data/state.json")
        self.docs_data_dir = root_dir / paths_cfg.get("docs_data_dir", "docs/data")

        raw_items: list[dict] = _load_json(self.items_path, [])
        # 샘플/시드(더미) 항목은 영구 배제
        self.items: list[dict] = [
            it
            for it in raw_items
            if not it.get("is_seed") and not str(it.get("id", "")).startswith("seed-")
        ]
        self.state: dict = _load_json(
            self.state_path,
            {
                "last_checked_at": None,
                "last_updated_at": None,
                "categories": {
                    cat: {"last_updated_at": None, "count": 0}
                    for cat in VALID_CATEGORIES
                },
            },
        )

        # Build deduplication lookup sets
        self._seen_ids: set[str] = set()
        self._seen_urls: set[str] = set()
        self._seen_norm_titles: set[str] = set()
        for item in self.items:
            if item.get("id"):
                self._seen_ids.add(str(item["id"]))
            if item.get("url"):
                self._seen_urls.add(canonicalize_url(item["url"]))
            if item.get("title"):
                self._seen_norm_titles.add(normalize_title(item["title"]))
            if item.get("raw_title"):
                self._seen_norm_titles.add(normalize_title(item["raw_title"]))

    def is_duplicate(self, item_id: str, url: str, title: str) -> bool:
        if item_id and item_id in self._seen_ids:
            return True
        c_url = canonicalize_url(url)
        if c_url and c_url in self._seen_urls:
            return True
        n_title = normalize_title(title)
        if n_title and n_title in self._seen_norm_titles:
            return True
        return False

    def add_item(self, item: dict, raw_title: str | None = None) -> bool:
        """Append a strictly new item; returns True if added, False if duplicate."""
        item_id = str(item.get("id", ""))
        url = str(item.get("url", ""))
        title = str(item.get("title", ""))

        if self.is_duplicate(item_id, url, title):
            return False
        if raw_title and normalize_title(raw_title) in self._seen_norm_titles:
            return False

        self.items.append(item)
        if item_id:
            self._seen_ids.add(item_id)
        if url:
            self._seen_urls.add(canonicalize_url(url))
        if title:
            self._seen_norm_titles.add(normalize_title(title))
        if raw_title:
            self._seen_norm_titles.add(normalize_title(raw_title))
        return True

    def finalize_and_export(self, added_by_category: dict[str, int]) -> dict:
        """Update timestamps (last_checked_at always, last_updated_at only if new items added)
        and write canonical + docs/data JSON files."""
        now_iso = now_kst().isoformat(timespec="seconds")
        today_str = today_kst_str()
        total_added = sum(added_by_category.values())

        # Sort items newest first by (date, added_at, id)
        self.items.sort(
            key=lambda x: (x.get("date", ""), x.get("added_at", ""), x.get("id", "")),
            reverse=True,
        )

        # Always update last_checked_at
        self.state["last_checked_at"] = now_iso
        if total_added > 0 or not self.state.get("last_updated_at"):
            self.state["last_updated_at"] = now_iso

        cat_state = self.state.setdefault("categories", {})
        for cat in VALID_CATEGORIES:
            cat_items = [it for it in self.items if it.get("category") == cat]
            entry = cat_state.setdefault(cat, {"last_updated_at": None, "count": 0})
            entry["count"] = len(cat_items)
            if added_by_category.get(cat, 0) > 0:
                entry["last_updated_at"] = today_str
            elif not entry.get("last_updated_at") and cat_items:
                entry["last_updated_at"] = max(
                    (it.get("added_at") or it.get("date") or today_str) for it in cat_items
                )

        # Write canonical store
        _write_json(self.items_path, self.items)
        _write_json(self.state_path, self.state)

        # Export docs/data/A.json .. D.json and docs/data/index.json
        new_badge_days = int(self.config.get("app", {}).get("new_badge_days", 7))
        cutoff_date = (now_kst() - timedelta(days=new_badge_days)).strftime("%Y-%m-%d")
        cat_meta_cfg = self.config.get("categories", {})

        categories_summary: dict[str, dict] = {}
        public_items: list[dict] = []

        # Strip internal fields (if any) when exporting to docs/data/
        public_fields = (
            "id",
            "category",
            "sector",
            "source_type",
            "source_name",
            "date",
            "added_at",
            "title",
            "summary",
            "tags",
            "job_impact",
            "url",
        )
        for item in self.items:
            if item.get("is_seed") or str(item.get("id", "")).startswith("seed-"):
                continue
            exported = {k: item.get(k) for k in public_fields}
            public_items.append(exported)

        for cat in VALID_CATEGORIES:
            cat_items = [it for it in public_items if it.get("category") == cat]
            meta = cat_meta_cfg.get(cat, {})
            latest_item = cat_items[0] if cat_items else None

            # Collect top 3 representative tags from actual collected items only
            tag_pool: list[str] = []
            for it in cat_items[:5]:
                for t in it.get("tags") or []:
                    if t not in tag_pool:
                        tag_pool.append(t)
                    if len(tag_pool) >= 3:
                        break
                if len(tag_pool) >= 3:
                    break

            has_new = any((it.get("added_at") or "") >= cutoff_date for it in cat_items)
            cat_last_updated = (
                self.state["categories"].get(cat, {}).get("last_updated_at")
                or (latest_item.get("added_at") if latest_item else None)
            )

            categories_summary[cat] = {
                "code": cat,
                "name": meta.get("name", cat),
                "short_desc": meta.get("short_desc", ""),
                "count": len(cat_items),
                "has_new": has_new,
                "last_updated_at": cat_last_updated,
                "latest_summary": latest_item.get("summary", "") if latest_item else "",
                "tags": tag_pool[:3],
                "data_file": f"data/{cat}.json",
            }

            _write_json(
                self.docs_data_dir / f"{cat}.json",
                {
                    "category": cat,
                    "name": meta.get("name", cat),
                    "last_checked_at": self.state["last_checked_at"],
                    "last_updated_at": cat_last_updated,
                    "count": len(cat_items),
                    "items": cat_items,
                },
            )

        source_counts: dict[str, int] = {"news": 0, "kiet": 0, "naver_research": 0, "thesis": 0}
        for it in public_items:
            st = it.get("source_type")
            if st in source_counts:
                source_counts[st] += 1

        index_payload = {
            "app_name": self.config.get("app", {}).get("name", "LogiScope"),
            "last_checked_at": self.state["last_checked_at"],
            "last_updated_at": self.state["last_updated_at"],
            "total_count": len(public_items),
            "source_counts": source_counts,
            "categories": categories_summary,
            "items": public_items,
        }
        _write_json(self.docs_data_dir / "index.json", index_payload)

        logger.info(
            "Export complete: total=%d, added=%d (%s)",
            len(public_items),
            total_added,
            added_by_category,
        )
        return index_payload
