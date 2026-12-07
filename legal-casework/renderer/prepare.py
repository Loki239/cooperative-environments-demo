#!/usr/bin/env python3
"""Validate one authored legal-casework input and prepare a local browser player."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import shutil
import sys

from build_example import FORMAT, validate_episode


ASSETS = ("player.html", "player.css", "player.js")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True, help="Authored walkthrough JSON snapshot.")
    parser.add_argument("--output-dir", type=Path, required=True, help="Generated player directory.")
    parser.add_argument("--overwrite", action="store_true", help="Replace generated files with matching names.")
    args = parser.parse_args()

    input_path = args.input.expanduser().resolve()
    output_dir = args.output_dir.expanduser().resolve()
    package_dir = Path(__file__).resolve().parent
    try:
        if not input_path.is_file():
            raise ValueError(f"Input JSON does not exist: {input_path.name}")
        data = json.loads(input_path.read_text(encoding="utf-8"))
        validate_episode(data)
        if output_dir == package_dir or package_dir in output_dir.parents:
            raise ValueError("Output directory must be outside the clean renderer package.")
        output_dir.mkdir(parents=True, exist_ok=True)
        generated_names = ["index.html", "player.css", "player.js", "walkthrough.en.json", "prepare-manifest.json"]
        existing = [name for name in generated_names if (output_dir / name).exists()]
        if existing and not args.overwrite:
            raise ValueError("Generated output already exists: " + ", ".join(existing) + ". Choose a new directory or pass --overwrite.")
        for source_name in ASSETS:
            target_name = "index.html" if source_name == "player.html" else source_name
            shutil.copyfile(package_dir / source_name, output_dir / target_name)
        shutil.copyfile(input_path, output_dir / "walkthrough.en.json")
        input_hash = hashlib.sha256(input_path.read_bytes()).hexdigest()
        metadata = {
            "format": FORMAT,
            "episode_id": data["episode_id"],
            "input_file": input_path.name,
            "input_sha256": input_hash,
            "player_files": ["index.html", "player.css", "player.js", "walkthrough.en.json"],
        }
        (output_dir / "prepare-manifest.json").write_text(
            json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
    except (OSError, json.JSONDecodeError, KeyError, TypeError, ValueError) as exc:
        print(f"prepare.py: {exc}", file=sys.stderr)
        return 2
    print(f"Prepared {data['episode_id']} in {output_dir.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
