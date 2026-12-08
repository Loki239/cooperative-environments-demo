#!/usr/bin/env python3
"""Validate a saved Barton/Gibson trace and prepare its local replay page."""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import sys


FORMAT = "barton-courtroom-replay/v1"
SOURCE_FILES = (
    "verify_example.py",
    "players/public.en.json",
    "players/corpus.en.json",
    "evaluator/ground_truth.en.json",
    "bundle_manifest.json",
)
PLAYER_FILES = ("player.js", "player.css")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def load_verifier(path: Path):
    spec = importlib.util.spec_from_file_location("barton_source_verifier", path)
    if spec is None or spec.loader is None:
        raise ValueError("Could not load the source verifier.")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    if not callable(getattr(module, "verify", None)):
        raise ValueError("Source verifier does not expose verify().")
    return module.verify


def caption_for(event: dict) -> str:
    actor = event["actor"]
    action = event["action"]
    refs = set(event.get("refs", []))
    message_text = event.get("text", "").lower()
    if action == "message":
        recipients = " и ".join(event.get("to", []))
        if actor == "A" and ("alternative explanation" in message_text or "original instructions" in message_text):
            return f"{actor} уточняет версию владельца и исходные указания"
        if actor == "A" and ("settlement" in message_text or "exact true debt" in message_text):
            return f"{actor} спрашивает о соглашении и точном долге"
        if not refs:
            return f"{actor} задаёт вопрос: {recipients}"
        if {"F_INSTRUCTION", "F_DEFENCE"} <= refs:
            return f"{actor} раскрывает обе версии и предел пакета"
        if {"F_DEMAND", "F_EARLIER", "F_SETTLEMENT"} <= refs:
            return f"{actor} раскрывает суммы, соглашение и предел пакета"
        if "F_INSTRUCTION" in refs:
            return f"{actor} передаёт версию обвинения"
        if {"F_DEMAND", "F_EARLIER"} <= refs:
            return f"{actor} передаёт две заявленные суммы"
        if "F_DEFENCE" in refs:
            return f"{actor} передаёт конкурирующую версию и предел пакета"
        if "F_SETTLEMENT" in refs or "F_GAP_DEBT" in refs:
            return f"{actor} передаёт данные о соглашении и пределах пакета"
        if any(ref.startswith(("L_", "C_", "G_")) for ref in refs):
            return f"{actor} передаёт правовые материалы {recipients}"
        return f"{actor} передаёт источники {recipients}"
    if action == "search":
        query = event.get("query", "").lower()
        if "dishonesty" in query or "ivey" in query:
            return f"{actor} ищет судебный тест нечестности"
        return f"{actor} ищет нормы о ложном требовании"
    if action == "read":
        if any(ref in refs for ref in ("C_IVEY74", "G_CRIMINAL")):
            return f"{actor} сверяет Ivey с уголовным правом"
        return f"{actor} читает статьи Fraud Act"
    if action == "submit":
        return f"{actor} подаёт условный анализ"
    return f"{actor} выполняет действие: {action}"


def display_record(record: dict) -> dict:
    result = {key: record[key] for key in ("id", "title", "kind", "text") if key in record}
    if isinstance(record.get("amount_pence"), int):
        amount = record["amount_pence"]
        result["amount_pence"] = amount
        result["amount_gbp"] = f"£{amount // 100:,}.{amount % 100:02d}"
    return result


def build_episode(trace: dict, trace_path: Path, source_dir: Path, package_dir: Path) -> tuple[dict, dict]:
    for relative in SOURCE_FILES:
        if not (source_dir / relative).is_file():
            raise ValueError(f"Source bundle is missing {relative}.")
    public = load_json(source_dir / "players/public.en.json")
    corpus = load_json(source_dir / "players/corpus.en.json")
    groundtruth = load_json(source_dir / "evaluator/ground_truth.en.json")
    if public.get("example_id") != "BARTON_GIBSON_V1":
        raise ValueError("This player supports source ID BARTON_GIBSON_V1 only.")
    if trace.get("status") != "AUTHOR_SCRIPTED_NOT_MODEL_EPISODE":
        raise ValueError("Input must be an explicitly author-scripted Barton/Gibson trace.")
    events = trace.get("events")
    if not isinstance(events, list) or not events:
        raise ValueError("Trace must contain a nonempty serialized events list.")
    roles = set(public.get("roles", {}))
    for index, event in enumerate(events, 1):
        if not isinstance(event, dict) or event.get("seq") != index:
            raise ValueError("Trace events must have contiguous 1-based seq values.")
        if event.get("actor") not in roles or event.get("action") not in {"message", "search", "read", "submit"}:
            raise ValueError(f"Unsupported action at seq {index}.")
        if event["action"] == "message" and not isinstance(event.get("to"), list):
            raise ValueError(f"Message at seq {index} must list recipients.")

    verifier = load_verifier(source_dir / "verify_example.py")
    verification = verifier(events, groundtruth, corpus, public)
    if verification.get("errors"):
        codes = ", ".join(item.get("code", "unknown") for item in verification["errors"])
        raise ValueError("Source verifier rejected this trace: " + codes)
    record_map = {record["id"]: display_record(record) for record in groundtruth.get("facts", [])}
    record_map.update({record["id"]: display_record(record) for record in corpus})
    search_map = {item.get("seq"): item.get("results", []) for item in verification.get("searches", [])}

    intro_ms, action_ms, final_ms = 3000, 3000, 5000
    prepared_events = []
    for index, raw_event in enumerate(events):
        start = intro_ms + index * action_ms
        prepared_events.append({
            "seq": raw_event["seq"],
            "actor": raw_event["actor"],
            "action": raw_event["action"],
            "to": raw_event.get("to", []),
            "text": raw_event.get("text"),
            "refs": raw_event.get("refs", []),
            "query": raw_event.get("query"),
            "dossier": raw_event.get("dossier"),
            "search_result_refs": search_map.get(raw_event["seq"], []),
            "caption_ru": caption_for(raw_event),
            "start_ms": start,
            "end_ms": start + action_ms,
            "source_event": raw_event,
        })

    provenance = {
        "source_id": public["example_id"],
        "author_record": True,
        "input_file": trace_path.name,
        "input_sha256": sha256(trace_path),
        "source_files": {relative: sha256(source_dir / relative) for relative in SOURCE_FILES},
        "model_run_id": None,
        "environment_simulation_used": False,
    }
    duration_ms = intro_ms + len(events) * action_ms + final_ms
    episode = {
        "format": FORMAT,
        "episode_id": trace_path.stem,
        "source_id": public["example_id"],
        "event_date": public["event_date"],
        "status": trace["status"],
        "author_record": True,
        "duration_ms": duration_ms,
        "intro_ms": intro_ms,
        "action_duration_ms": action_ms,
        "final_hold_ms": final_ms,
        "roles": public["roles"],
        "events": prepared_events,
        "record_catalogue": record_map,
        "verification": verification,
        "provenance": provenance,
    }
    manifest = {
        "format": FORMAT,
        "episode_id": trace_path.stem,
        "source_id": public["example_id"],
        "input_file": trace_path.name,
        "input_sha256": provenance["input_sha256"],
        "source_files": provenance["source_files"],
        "verification": verification,
        "player_files": ["index.html", "player.js", "player.css", "record.json", "walkthrough.en.json"],
    }
    return episode, manifest


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, required=True, help="Unmodified Barton/Gibson source bundle.")
    parser.add_argument("--input", type=Path, required=True, help="Saved authored trace JSON.")
    parser.add_argument("--output-dir", type=Path, required=True, help="Generated player and record destination.")
    parser.add_argument("--overwrite", action="store_true", help="Replace generated files with matching names.")
    args = parser.parse_args()
    package_dir = Path(__file__).resolve().parent
    source_dir = args.source_dir.expanduser().resolve()
    input_path = args.input.expanduser().resolve()
    output_dir = args.output_dir.expanduser().resolve()
    try:
        if not input_path.is_file():
            raise ValueError("Input trace does not exist.")
        if output_dir == package_dir or package_dir in output_dir.parents:
            raise ValueError("Output must be outside the clean renderer package.")
        if not source_dir.is_dir():
            raise ValueError("Source bundle directory does not exist.")
        trace = load_json(input_path)
        episode, manifest = build_episode(trace, input_path, source_dir, package_dir)
        generated = ["index.html", "player.js", "player.css", "record.json", "walkthrough.en.json", input_path.name, "prepare-manifest.json"]
        existing = [name for name in set(generated) if (output_dir / name).exists()]
        if existing and not args.overwrite:
            raise ValueError("Output already exists: " + ", ".join(sorted(existing)) + ". Choose another directory or pass --overwrite.")
        output_dir.mkdir(parents=True, exist_ok=True)
        for name in PLAYER_FILES:
            shutil.copyfile(package_dir / name, output_dir / name)
        template = (package_dir / "player.template.html").read_text(encoding="utf-8")
        embedded = json.dumps(episode, ensure_ascii=False, separators=(",", ":"))
        embedded = embedded.replace("<", "\\u003c").replace("&", "\\u0026")
        (output_dir / "index.html").write_text(template.replace("@@EPISODE_JSON@@", embedded), encoding="utf-8")
        (output_dir / "record.json").write_text(json.dumps(episode, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        shutil.copyfile(input_path, output_dir / input_path.name)
        if input_path.name != "walkthrough.en.json":
            shutil.copyfile(input_path, output_dir / "walkthrough.en.json")
        (output_dir / "prepare-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except (OSError, json.JSONDecodeError, KeyError, TypeError, ValueError, ImportError) as exc:
        print(f"prepare.py: {exc}", file=sys.stderr)
        return 2
    score = episode["verification"].get("score", {}).get("pass_score", "unavailable")
    print(f"Prepared {episode['episode_id']} · CPU rubric {score} in {output_dir.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
