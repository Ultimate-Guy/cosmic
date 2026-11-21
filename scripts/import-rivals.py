#!/usr/bin/env python3
"""Pin the Rivals imported catalog row to a revision of Ultimate-Guy/rivals.

The browser-visible launch URL stays frozen by generate-game-registry.py. The
Worker reads game-stable-launch-paths.json and rewrites the embedded revision,
so this script only has to advance the pinned revision recorded here.

The game build lives in Rivals/. Older revisions kept it in site/, so callers
pass --entry with the folder the pinned revision actually contains; the
registry generator records a file alias so old launch URLs keep working.
"""
from __future__ import annotations

import argparse
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "pages" / "lessons" / "ugs-games.json"
STATE = ROOT / ".github" / "source-sync" / "rivals-state.json"
REPOSITORY = "Ultimate-Guy/rivals"
NAME = "Rivals"
ENTRY = "Rivals/index.html"
ENTRY_CHOICES = ("Rivals/index.html", "site/index.html")
LAUNCH = "https://cosmicv2.v75ultimate.workers.dev/ugs-cdn/gh/{repository}@{revision}/{entry}"


def normalize(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", str(value or "").casefold())


def launch_url(revision: str, entry: str) -> str:
    return LAUNCH.format(repository=REPOSITORY, revision=revision, entry=entry)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-commit", required=True)
    parser.add_argument("--entry", default=ENTRY, choices=ENTRY_CHOICES)
    args = parser.parse_args()

    revision = str(args.source_commit).strip().lower()
    if not re.fullmatch(r"[a-f0-9]{40}", revision):
        raise SystemExit("The Rivals source commit must be a full 40-character SHA.")
    entry_path = args.entry

    rows = json.loads(REGISTRY.read_text(encoding="utf-8"))
    if not isinstance(rows, list):
        raise SystemExit(f"{REGISTRY} must contain a JSON array")

    owned = [
        index for index, row in enumerate(rows)
        if str(row.get("source") or "").casefold() == "rivals"
        or REPOSITORY.casefold() in str(row.get("path") or "").casefold()
    ]
    existing = rows[owned[0]] if owned else {}

    entry = {
        "name": NAME,
        "path": launch_url(revision, entry_path),
        "category": str(existing.get("category") or "Multiplayer"),
        "tags": existing.get("tags") if isinstance(existing.get("tags"), list) else ["FPS"],
        "featured": bool(existing.get("featured", False)),
        "source": "Rivals",
        "source_path": entry_path,
        "revision": revision,
        "name_evidence": f"Ultimate-Guy/rivals {entry_path} title",
    }

    for index, row in enumerate(rows):
        if index in owned:
            continue
        if normalize(row.get("name")) == normalize(NAME):
            raise SystemExit(
                f"Another imported entry already owns the {NAME!r} title: "
                f"{row.get('source_path') or row.get('path')}"
            )

    if owned:
        rows[owned[0]] = entry
        for index in reversed(owned[1:]):
            del rows[index]
    else:
        rows.append(entry)

    REGISTRY.write_text(json.dumps(rows, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(
        json.dumps(
            {
                "schemaVersion": 1,
                "repository": REPOSITORY,
                "branch": "main",
                "commit": revision,
                "entry": entry_path,
                "syncedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"Pinned {NAME} to {REPOSITORY}@{revision} ({entry_path}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
