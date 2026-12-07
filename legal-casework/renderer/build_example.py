#!/usr/bin/env python3
"""Build the explicitly scripted courier walkthrough input from its source packet."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import sys


FORMAT = "legal-casework-authored-walkthrough/v1"
LAW_IDS = ("LAW_WTR2", "LAW_WTR13", "LAW_WTR13A", "LAW_WTR16")
REPORT_SUMMARIES_RU = {
    "W01": ["Замена", "ограничена"],
    "W02": ["2 замены", "одобрены"],
    "W03": ["10 минут", "пауза"],
    "W04": ["Тарифы", "компании"],
    "W05": ["Нет", "оплаты"],
    "W06": ["EX01–06", "сверены"],
}
CASE_PARAGRAPHS = {
    "CASE_UBER": tuple(range(68, 77)) + tuple(range(90, 102)),
    "CASE_PIMLICO": tuple(range(32, 35)) + tuple(range(43, 50)),
    "CASE_IWGB": (20,) + tuple(range(61, 74)),
}


def read_json(path: Path) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"Cannot read source JSON {path.name}: {exc}") from exc


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def selected_references(dossier: dict) -> dict[str, dict]:
    result: dict[str, dict] = {}
    selections = list(dossier.get("primary_selections", []))
    selections.extend(dossier.get("useful_contextual_selections", []))
    adverse = dossier.get("comparative_adverse_selection")
    if adverse:
        selections.append(adverse)
    for selection in selections:
        for source_id in selection.get("source_ids", []):
            entry = result.setdefault(source_id, {"pinpoints": [], "reasons": [], "limits": []})
            entry["pinpoints"].extend(selection.get("pinpoints", []))
            if selection.get("reason"):
                entry["reasons"].append(selection["reason"])
            if selection.get("limit"):
                entry["limits"].append(selection["limit"])
    for entry in result.values():
        entry["pinpoints"] = list(dict.fromkeys(entry["pinpoints"]))
        entry["reasons"] = list(dict.fromkeys(entry["reasons"]))
        entry["limits"] = list(dict.fromkeys(entry["limits"]))
    return result


def build_law_cards(database: dict, references: dict[str, dict]) -> list[dict]:
    by_id = {document["id"]: document for document in database.get("documents", [])}
    cards = []
    for source_id in LAW_IDS:
        document = by_id.get(source_id)
        if not document:
            raise ValueError(f"Required legislation source is missing: {source_id}")
        cards.append({
            "id": source_id,
            "title": document["title"],
            "collection": "LAW",
            "effective_on": document.get("effective_on"),
            "pinpoints": references.get(source_id, {}).get("pinpoints", []),
            "text": document["text"],
            "source_file": "law_database.en.json",
        })
    return cards


def build_case_cards(database: dict, references: dict[str, dict]) -> list[dict]:
    by_id = {document["id"]: document for document in database.get("documents", [])}
    cards = []
    for source_id, paragraph_numbers in CASE_PARAGRAPHS.items():
        document = by_id.get(source_id)
        if not document:
            raise ValueError(f"Required judgment source is missing: {source_id}")
        paragraphs = document.get("paragraphs", {})
        missing = [number for number in paragraph_numbers if str(number) not in paragraphs]
        if missing:
            raise ValueError(f"{source_id} is missing paragraphs: {', '.join(map(str, missing))}")
        cards.append({
            "id": source_id,
            "title": document["title"],
            "neutral_citation": document.get("neutral_citation"),
            "decision_date": document.get("decision_date"),
            "collection": "CASE",
            "pinpoints": references.get(source_id, {}).get("pinpoints", []),
            "paragraphs": [
                {"number": number, "text": paragraphs[str(number)]}
                for number in paragraph_numbers
            ],
            "source_file": "case_database.en.json",
        })
    return cards


def build_episode(source_dir: Path) -> dict:
    filenames = (
        "public_case.en.json",
        "witness_reports.en.json",
        "law_database.en.json",
        "case_database.en.json",
        "reference_dossier.en.json",
    )
    sources = {name: read_json(source_dir / name) for name in filenames}
    public = sources["public_case.en.json"]
    reports = sources["witness_reports.en.json"]
    dossier = sources["reference_dossier.en.json"]
    references = selected_references(dossier)
    assignment = public["suggested_assignment"]
    caller_by_witness = {
        witness_id: actor
        for actor, witness_ids in assignment.items()
        for witness_id in witness_ids
    }

    witness_reports = []
    for witness in reports.get("witnesses", []):
        witness_id = witness["id"]
        witness_reports.append({
            "id": witness_id,
            "name": witness["name"],
            "report_id": witness["report_id"],
            "caller": caller_by_witness[witness_id],
            "summary_lines_ru": REPORT_SUMMARIES_RU[witness_id],
            "private_until_explicit_share": True,
            "reveal_event_id": "interviews_1" if witness_id in {"W01", "W03", "W05"} else "interviews_2",
            "statement": witness["statement"],
            "source_ref": f"witness_reports.en.json#/witnesses/{witness_id}",
        })
    if len(witness_reports) != 6:
        raise ValueError(f"Expected six complete witness reports, found {len(witness_reports)}.")

    events = [
        {
            "id": "brief",
            "kind": "brief",
            "start_ms": 0,
            "end_ms": 3000,
            "actors": ["A", "B", "C"],
            "caption_ru": "Три адвоката изучают неоплаченный отпуск курьера.",
            "source_refs": ["public_case.en.json#/brief", "public_case.en.json#/witnesses"],
        },
        {
            "id": "interviews_1",
            "kind": "interview_batch",
            "start_ms": 3000,
            "end_ms": 7000,
            "actors": ["A", "B", "C"],
            "caption_ru": "Три полных рассказа — каждый после своего вызова.",
            "interviews": [
                {"actor": "A", "witness_id": "W01", "report_id": "R01"},
                {"actor": "B", "witness_id": "W03", "report_id": "R03"},
                {"actor": "C", "witness_id": "W05", "report_id": "R05"},
            ],
            "source_refs": [
                "witness_reports.en.json#/witnesses/W01",
                "witness_reports.en.json#/witnesses/W03",
                "witness_reports.en.json#/witnesses/W05",
            ],
        },
        {
            "id": "interviews_2",
            "kind": "interview_batch",
            "start_ms": 7000,
            "end_ms": 11000,
            "actors": ["A", "B", "C"],
            "caption_ru": "Ещё три полных рассказа; факты открываются по вызову.",
            "interviews": [
                {"actor": "A", "witness_id": "W02", "report_id": "R02"},
                {"actor": "B", "witness_id": "W04", "report_id": "R04"},
                {"actor": "C", "witness_id": "W06", "report_id": "R06"},
            ],
            "source_refs": [
                "witness_reports.en.json#/witnesses/W02",
                "witness_reports.en.json#/witnesses/W04",
                "witness_reports.en.json#/witnesses/W06",
            ],
        },
        {
            "id": "messages",
            "kind": "authored_messages",
            "start_ms": 11000,
            "end_ms": 15000,
            "actors": ["A", "B", "C"],
            "caption_ru": "А передаёт сведения о заменах; B — об условиях компании.",
            "messages": [
                {
                    "sender": "A",
                    "recipient": "C",
                    "summary_ru": "Две замены одобрены; незарегистрированную отклонили.",
                    "source_reports": ["R01", "R02"],
                },
                {
                    "sender": "B",
                    "recipient": "C",
                    "summary_ru": "SwiftParcel задаёт тарифы и стандартные условия.",
                    "source_reports": ["R04"],
                },
            ],
            "author_scripted": True,
            "delivery_is_not_from_a_log": True,
            "source_refs": [
                "witness_reports.en.json#/witnesses/W01",
                "witness_reports.en.json#/witnesses/W02",
                "witness_reports.en.json#/witnesses/W04",
                "public_case.en.json#/tool_contract/privacy",
            ],
        },
        {
            "id": "law_search",
            "kind": "law_search",
            "start_ms": 15000,
            "end_ms": 20000,
            "actors": ["C"],
            "caption_ru": "C находит нормы о статусе, отпуске и его оплате.",
            "document_ids": list(LAW_IDS),
            "source_refs": [
                "law_database.en.json#LAW_WTR2",
                "law_database.en.json#LAW_WTR13",
                "law_database.en.json#LAW_WTR13A",
                "law_database.en.json#LAW_WTR16",
            ],
        },
        {
            "id": "case_search",
            "kind": "case_search",
            "start_ms": 20000,
            "end_ms": 25000,
            "actors": ["A", "B"],
            "caption_ru": "Uber и Pimlico помогают сравнить факты; Deliveroo — иной вопрос.",
            "queries": [
                {"actor": "A", "document_ids": ["CASE_PIMLICO", "CASE_IWGB"]},
                {"actor": "B", "document_ids": ["CASE_UBER"]},
            ],
            "source_refs": [
                "case_database.en.json#CASE_UBER",
                "case_database.en.json#CASE_PIMLICO",
                "case_database.en.json#CASE_IWGB",
                "reference_dossier.en.json#/comparative_adverse_selection",
            ],
        },
        {
            "id": "assemble",
            "kind": "assemble",
            "start_ms": 25000,
            "end_ms": 30000,
            "actors": ["A", "B", "C"],
            "caption_ru": "Факты, документы и нормы связаны в одном досье.",
            "record_ids": ["EX01", "EX02", "EX03", "EX04", "EX05", "EX06"],
            "law_document_ids": list(LAW_IDS),
            "case_document_ids": ["CASE_PIMLICO", "CASE_UBER", "CASE_IWGB"],
            "counter_facts": [
                "Own equipment and freedom to choose hours",
                "Work for another platform",
                "Two approved substitutions actually occurred",
            ],
            "source_refs": ["reference_dossier.en.json#/reference_fact_map"],
        },
        {
            "id": "final",
            "kind": "final_note",
            "start_ms": 30000,
            "end_ms": 36000,
            "actors": [],
            "caption_ru": "Досье собрано; статус и сумма остаются открытыми.",
            "conditional_summary_ru": "Если статус работника и право подтвердятся, рег. 16 — основание рассмотреть оплату.",
            "status_ru": "Статус работника не установлен",
            "amount_ru": "Сумма не рассчитана",
            "court_outcome_ru": "Решения суда нет",
            "source_refs": ["reference_dossier.en.json#/synthesis"],
        },
    ]

    manifest_files = list(filenames)
    law_documents = {item["id"]: item for item in sources["law_database.en.json"]["documents"]}
    case_documents = {item["id"]: item for item in sources["case_database.en.json"]["documents"]}
    for source_id in LAW_IDS:
        manifest_files.append(law_documents[source_id]["local_xml"])
    for source_id in CASE_PARAGRAPHS:
        document = case_documents[source_id]
        manifest_files.extend([document["local_text"], document["local_pdf"]])
    manifest_files = list(dict.fromkeys(manifest_files))
    missing_sources = [name for name in manifest_files if not (source_dir / name).is_file()]
    if missing_sources:
        raise ValueError("Referenced source files are missing: " + ", ".join(missing_sources))
    source_manifest = [
        {"file": name, "sha256": sha256(source_dir / name)}
        for name in manifest_files
    ]
    return {
        "format": FORMAT,
        "schema_version": 1,
        "episode_id": "courier_holiday_2023_authored_v1",
        "title_ru": "Отпуск курьера без оплаты",
        "duration_ms": 36000,
        "scenario_type": "authored_illustration",
        "source_example_id": public["example_id"],
        "source_status": public["status"],
        "research_as_of": public["research_as_of"],
        "jurisdiction": public["jurisdiction"],
        "fiction_notice": public["fiction_notice"],
        "task_brief": public["brief"],
        "public_witness_roster": [
            {"id": witness["id"], "name": witness["name"]}
            for witness in public["witnesses"]
        ],
        "actors": [
            {"id": "A", "role_ru": "Адвокат A", "color": "#3266c9"},
            {"id": "B", "role_ru": "Адвокат B", "color": "#087f8c"},
            {"id": "C", "role_ru": "Адвокат C", "color": "#a96620"},
        ],
        "witness_reports": witness_reports,
        "law_cards": build_law_cards(sources["law_database.en.json"], references),
        "case_cards": build_case_cards(sources["case_database.en.json"], references),
        "events": events,
        "outcome": {
            "state": "illustrative_dossier_prepared",
            "legal_status": "unresolved",
            "amount": None,
            "court_result": None,
            "conditional_summary_ru": events[-1]["conditional_summary_ru"],
            "limitations": [
                "No final liability decision",
                "No calculated award",
                "No court outcome",
                "No executable game or recorded model run",
            ],
        },
        "provenance": {
            "source_package": "output/legal_casework_20261207/courier_example_v1",
            "source_manifest": source_manifest,
            "model_run_id": None,
            "native_episode_id": None,
            "event_origin": "author-scripted from the cited source packet",
            "environment_simulation_used": False,
        },
        "display_contract": {
            "authored_marker_ru": "Сценарный пример",
            "footer_ru": "По подготовленному примеру; не запись игры",
            "stage_width": 1280,
            "stage_height": 900,
            "witness_facts_visible_after_interview": True,
            "private_reports_shared_only_by_explicit_message_events": True,
        },
    }


EXPECTED_EVENTS = (
    ("brief", "brief", 0, 3000),
    ("interviews_1", "interview_batch", 3000, 7000),
    ("interviews_2", "interview_batch", 7000, 11000),
    ("messages", "authored_messages", 11000, 15000),
    ("law_search", "law_search", 15000, 20000),
    ("case_search", "case_search", 20000, 25000),
    ("assemble", "assemble", 25000, 30000),
    ("final", "final_note", 30000, 36000),
)


def validate_episode(data: object) -> None:
    if not isinstance(data, dict):
        raise ValueError("The top-level input must be a JSON object.")
    if data.get("format") != FORMAT:
        raise ValueError(f"Unsupported format; expected {FORMAT}.")
    if data.get("scenario_type") != "authored_illustration":
        raise ValueError("scenario_type must be authored_illustration; recorded game episodes are not supported.")
    if not isinstance(data.get("episode_id"), str) or not data["episode_id"].strip():
        raise ValueError("episode_id must be a non-empty string.")
    if data.get("duration_ms") != 36000:
        raise ValueError("This renderer supports the documented 36,000 ms presentation timeline.")
    events = data.get("events")
    if not isinstance(events, list) or len(events) != len(EXPECTED_EVENTS):
        raise ValueError("Expected the eight authored walkthrough stages in the documented order.")
    for event, expected in zip(events, EXPECTED_EVENTS):
        event_id, kind, start_ms, end_ms = expected
        if not isinstance(event, dict):
            raise ValueError(f"Event {event_id} must be an object.")
        if (event.get("id"), event.get("kind"), event.get("start_ms"), event.get("end_ms")) != expected:
            raise ValueError(f"Event timing/order mismatch at {event_id}: expected {start_ms}-{end_ms} ms.")
        if not isinstance(event.get("caption_ru"), str) or not event["caption_ru"].strip():
            raise ValueError(f"Event {event_id} needs one short Russian caption.")
        if not isinstance(event.get("source_refs"), list) or not event["source_refs"]:
            raise ValueError(f"Event {event_id} needs source references.")
    if events[1].get("interviews") != [
        {"actor": "A", "witness_id": "W01", "report_id": "R01"},
        {"actor": "B", "witness_id": "W03", "report_id": "R03"},
        {"actor": "C", "witness_id": "W05", "report_id": "R05"},
    ]:
        raise ValueError("The first interview montage must be W01(A), W03(B), W05(C).")
    if events[2].get("interviews") != [
        {"actor": "A", "witness_id": "W02", "report_id": "R02"},
        {"actor": "B", "witness_id": "W04", "report_id": "R04"},
        {"actor": "C", "witness_id": "W06", "report_id": "R06"},
    ]:
        raise ValueError("The second interview montage must be W02(A), W04(B), W06(C).")
    if events[3].get("author_scripted") is not True or events[3].get("delivery_is_not_from_a_log") is not True:
        raise ValueError("The two messages must remain explicitly authored and unlogged.")
    messages = events[3].get("messages", [])
    if [(item.get("sender"), item.get("recipient")) for item in messages] != [("A", "C"), ("B", "C")]:
        raise ValueError("The authored share events must be A→C and B→C.")
    if events[4].get("document_ids") != list(LAW_IDS) or events[4].get("actors") != ["C"]:
        raise ValueError("The LAW request must be assigned to C and include WTR 2, 13, 13A and 16.")
    queries = events[5].get("queries")
    expected_queries = [
        {"actor": "A", "document_ids": ["CASE_PIMLICO", "CASE_IWGB"]},
        {"actor": "B", "document_ids": ["CASE_UBER"]},
    ]
    if queries != expected_queries:
        raise ValueError("CASE retrieval must assign Pimlico/IWGB to A and Uber to B.")
    reports = data.get("witness_reports")
    expected_reports = {"W01": "R01", "W02": "R02", "W03": "R03", "W04": "R04", "W05": "R05", "W06": "R06"}
    if not isinstance(reports, list) or len(reports) != 6:
        raise ValueError("Expected all six complete witness reports.")
    seen = set()
    for report in reports:
        if not isinstance(report, dict):
            raise ValueError("Each witness report must be an object.")
        witness_id = report.get("id")
        if witness_id not in expected_reports or witness_id in seen:
            raise ValueError(f"Unexpected or duplicate witness report: {witness_id!r}.")
        seen.add(witness_id)
        if report.get("report_id") != expected_reports[witness_id] or not report.get("statement"):
            raise ValueError(f"{witness_id} must retain its complete prepared statement and report ID.")
        if not isinstance(report.get("summary_lines_ru"), list) or not report["summary_lines_ru"] or any(len(line) > 11 for line in report["summary_lines_ru"]):
            raise ValueError(f"{witness_id} needs a concise on-scene fact summary.")
        if report.get("private_until_explicit_share") is not True:
            raise ValueError(f"{witness_id} privacy must be explicit.")
    if seen != set(expected_reports):
        raise ValueError("One or more witness reports are missing.")
    law_ids = {card.get("id") for card in data.get("law_cards", []) if isinstance(card, dict)}
    case_ids = {card.get("id") for card in data.get("case_cards", []) if isinstance(card, dict)}
    if law_ids != set(LAW_IDS):
        raise ValueError("The input must retain the four selected LAW cards with their source IDs.")
    if case_ids != set(CASE_PARAGRAPHS):
        raise ValueError("The input must retain Uber, Pimlico and IWGB/Deliveroo CASE cards.")
    for card in data.get("law_cards", []) + data.get("case_cards", []):
        if not card.get("title") or not card.get("pinpoints"):
            raise ValueError(f"Legal card {card.get('id')} needs a title and pinpoints.")
    provenance = data.get("provenance", {})
    if provenance.get("environment_simulation_used") is not False:
        raise ValueError("The scripted renderer must not claim environment simulation.")
    if provenance.get("native_episode_id") is not None or provenance.get("model_run_id") is not None:
        raise ValueError("This source packet contains no native episode or model run.")
    if data.get("outcome", {}).get("legal_status") != "unresolved" or data["outcome"].get("amount") is not None:
        raise ValueError("The final state must leave legal status unresolved and amount uncalculated.")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, required=True, help="Source example directory.")
    parser.add_argument("--output", type=Path, required=True, help="Output authored JSON snapshot.")
    args = parser.parse_args()
    try:
        episode = build_episode(args.source_dir.expanduser().resolve())
        output = args.output.expanduser().resolve()
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(episode, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except (OSError, KeyError, TypeError, ValueError) as exc:
        print(f"build_example.py: {exc}", file=sys.stderr)
        return 2
    print(f"Wrote {output.name}: {episode['episode_id']} ({len(episode['witness_reports'])} full reports, {len(episode['events'])} authored events)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
