"""Portable replay and native-runtime access for the selected BFCL tasks."""

from __future__ import annotations

import hashlib
import importlib
import importlib.util
import json
import platform
import sys
import types
from pathlib import Path
from typing import Any


TASK_IDS = ("BTS001", "BTS003", "LBG003", "LBG104", "LBG107")
WORLD_COUNTS = {"BTS001": 8, "BTS003": 8, "LBG003": 4, "LBG104": 8, "LBG107": 4}
NO_DELIVERY_WINS = {"BTS001": 1, "BTS003": 1, "LBG003": 1, "LBG104": 2, "LBG107": 1}
CONTROL_FILES = {
    "BTS001": ("bfcl/evidence/saved_controls/BTS001.json", "no_delivery"),
    "BTS003": ("bfcl/evidence/saved_controls/BTS003.json", "no_delivery"),
    "LBG003": ("bfcl/evidence/saved_controls/LBG003.json", "no_delivery"),
    "LBG104": ("bfcl/evidence/saved_controls/LBG104.json", "no_delivery"),
    "LBG107": ("bfcl/evidence/saved_controls/LBG107.json", "no_delivery"),
}
FINAL_CONTROL_FILES = {
    "LBG003": "bfcl/evidence/final_controls/LBG003.json",
    "LBG107": "bfcl/evidence/final_controls/LBG107.json",
}

PACKAGE_ROOT = Path(__file__).resolve().parents[1]
BFCL_ROOT = Path(__file__).resolve().parent
RUNTIME_ROOT = BFCL_ROOT / "runtime"
RESEARCH_ROOT = RUNTIME_ROOT / "research"
SNAPSHOT_ROOT = RESEARCH_ROOT / "bfcl_snapshot/berkeley-function-call-leaderboard"
PROFILE8_PATH = BFCL_ROOT / "profiles/schema_profile8.py"
MANIFEST_PATH = BFCL_ROOT / "evidence/bfcl_source_manifest.json"

_EXPECTED_MODULE_PATHS = {
    "research.backend_task_synthesis.generate": "bfcl/runtime/research/backend_task_synthesis/generate.py",
    "research.backend_task_synthesis.runtime": "bfcl/runtime/research/backend_task_synthesis/runtime.py",
    "research.backend_task_synthesis.validate": "bfcl/runtime/research/backend_task_synthesis/validate.py",
    "research.backend_task_synthesis_llm.catalogue": "bfcl/runtime/research/backend_task_synthesis_llm/catalogue.py",
    "research.backend_task_synthesis_llm.expressions": "bfcl/runtime/research/backend_task_synthesis_llm/expressions.py",
    "research.backend_task_synthesis_llm.runtime": "bfcl/runtime/research/backend_task_synthesis_llm/runtime.py",
    "research.backend_task_synthesis_llm.schema": "bfcl/runtime/research/backend_task_synthesis_llm/schema.py",
    "research.backend_task_synthesis_llm.validate": "bfcl/runtime/research/backend_task_synthesis_llm/validate.py",
    "research.scripts.audit_bfcl": "bfcl/runtime/research/scripts/audit_bfcl.py",
    "bfcl_eval.constants.executable_backend_config": "bfcl/runtime/research/bfcl_snapshot/berkeley-function-call-leaderboard/bfcl_eval/constants/executable_backend_config.py",
}
_API_MODULES = (
    "gorilla_file_system",
    "message_api",
    "posting_api",
    "ticket_api",
    "trading_bot",
    "vehicle_control",
    "long_context",
)


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def _canonical(value: Any) -> str:
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def _manifest() -> dict[str, Any]:
    data = _json(MANIFEST_PATH)
    if data.get("schema") != "curated-seven-bfcl-provenance/v1":
        raise RuntimeError("unsupported BFCL source manifest")
    if tuple(data.get("source_selection", {}).get("selected_task_ids", ())) != TASK_IDS:
        raise RuntimeError("BFCL package task selection differs from its source manifest")
    for package_path, entry in data.get("files", {}).items():
        target = (PACKAGE_ROOT / package_path).resolve()
        try:
            target.relative_to(PACKAGE_ROOT.resolve())
        except ValueError as exc:
            raise RuntimeError(f"manifest path escapes the pool: {package_path}") from exc
        if not target.is_file() or _sha256(target) != entry.get("sha256"):
            raise RuntimeError(f"packaged BFCL source hash mismatch: {package_path}")
        if entry.get("source_sha256") != entry.get("sha256"):
            raise RuntimeError(f"packaged copy differs from its recorded source: {package_path}")
    for task_id in TASK_IDS:
        task_rel = f"tasks/{task_id}.json"
        report_rel = f"bfcl/evidence/saved_full/{task_id}.json"
        if data["files"][task_rel]["source_sha256"] != data["tasks"][task_id]["selected_task_sha256"]:
            raise RuntimeError(f"selected task provenance mismatch: {task_id}")
        if data["files"][report_rel]["source_sha256"] != data["tasks"][task_id]["saved_full_policy_sha256"]:
            raise RuntimeError(f"saved full-policy provenance mismatch: {task_id}")
    return data


def _pin_runtime() -> tuple[dict[str, Any], dict[str, Any]]:
    if sys.version_info < (3, 12):
        raise RuntimeError("the packaged BFCL runtime requires Python 3.12 or newer")
    manifest = _manifest()

    for namespace in ("research", "bfcl_eval"):
        for name in tuple(sys.modules):
            if name == namespace or name.startswith(namespace + "."):
                del sys.modules[name]
    for path in (SNAPSHOT_ROOT, RUNTIME_ROOT):
        value = str(path.resolve())
        sys.path[:] = [item for item in sys.path if str(Path(item or ".").resolve()) != value]
        sys.path.insert(0, value)

    research = types.ModuleType("research")
    research.__package__ = "research"
    research.__path__ = [str(RESEARCH_ROOT.resolve())]
    sys.modules["research"] = research

    for name in _EXPECTED_MODULE_PATHS:
        importlib.import_module(name)
    profile_spec = importlib.util.spec_from_file_location(
        "research.backend_task_synthesis_llm.schema_profile8", PROFILE8_PATH
    )
    if profile_spec is None or profile_spec.loader is None:
        raise RuntimeError("could not load the pinned eight-world schema profile")
    profile = importlib.util.module_from_spec(profile_spec)
    sys.modules[profile_spec.name] = profile
    profile_spec.loader.exec_module(profile)
    from research.backend_task_synthesis_llm import runtime as llm_runtime
    from research.backend_task_synthesis_llm import validate as llm_validate

    profile_manifest_path = BFCL_ROOT / "profiles/profile_manifest.json"
    profile_manifest = _json(profile_manifest_path)
    expected_profile_hash = manifest["runtime"]["profile8_expected_sha256"]
    if profile_manifest.get("profile_sha256") != expected_profile_hash:
        raise RuntimeError("profile manifest does not describe the selected profile 8")
    if _sha256(PROFILE8_PATH) != expected_profile_hash:
        raise RuntimeError("schema profile 8 hash mismatch")
    llm_runtime.validate_spec = profile.validate_spec
    llm_validate.validate_spec = profile.validate_spec

    for name, package_path in _EXPECTED_MODULE_PATHS.items():
        module = sys.modules[name]
        if Path(module.__file__).resolve() != (PACKAGE_ROOT / package_path).resolve():
            raise RuntimeError(f"runtime import shadowed by a non-package module: {name}")
        if _sha256(Path(module.__file__)) != manifest["files"][package_path]["sha256"]:
            raise RuntimeError(f"runtime module hash mismatch: {name}")
    profile_path = "bfcl/profiles/schema_profile8.py"
    if Path(profile.__file__).resolve() != PROFILE8_PATH.resolve():
        raise RuntimeError("schema profile imported from outside the package")
    if _sha256(PROFILE8_PATH) != manifest["files"][profile_path]["sha256"]:
        raise RuntimeError("schema profile package hash mismatch")
    _assert_local_imports()
    return manifest, {
        "python": platform.python_version(),
        "research_root": "bfcl/runtime/research",
        "bfcl_snapshot_root": "bfcl/runtime/research/bfcl_snapshot/berkeley-function-call-leaderboard",
        "modules": {
            name: manifest["files"][path]["sha256"]
            for name, path in _EXPECTED_MODULE_PATHS.items()
        },
        "schema_profile8_sha256": _sha256(PROFILE8_PATH),
    }


def _assert_local_imports() -> None:
    research_root = RESEARCH_ROOT.resolve()
    bfcl_root = (SNAPSHOT_ROOT / "bfcl_eval").resolve()
    profile_root = PROFILE8_PATH.resolve()
    for name, module in tuple(sys.modules.items()):
        if name == "research" or name.startswith("research."):
            if name == "research.backend_task_synthesis_llm.schema_profile8":
                if Path(module.__file__).resolve() != profile_root:
                    raise RuntimeError("schema profile import escaped the package")
                continue
            module_file = getattr(module, "__file__", None)
            if module_file is not None:
                try:
                    Path(module_file).resolve().relative_to(research_root)
                except ValueError as exc:
                    raise RuntimeError(f"foreign research module imported: {name} -> {module_file}") from exc
            else:
                for location in getattr(module, "__path__", ()):
                    try:
                        Path(location).resolve().relative_to(research_root)
                    except ValueError as exc:
                        raise RuntimeError(f"foreign research namespace imported: {name} -> {location}") from exc
        elif name == "bfcl_eval" or name.startswith("bfcl_eval."):
            module_file = getattr(module, "__file__", None)
            if module_file is not None:
                try:
                    Path(module_file).resolve().relative_to(bfcl_root)
                except ValueError as exc:
                    raise RuntimeError(f"foreign BFCL API module imported: {name} -> {module_file}") from exc
            else:
                for location in getattr(module, "__path__", ()):
                    try:
                        Path(location).resolve().relative_to(bfcl_root)
                    except ValueError as exc:
                        raise RuntimeError(f"foreign BFCL API namespace imported: {name} -> {location}") from exc


def _task_and_report(manifest: dict[str, Any], task_id: str) -> tuple[dict[str, Any], dict[str, Any]]:
    task = _json(PACKAGE_ROOT / f"tasks/{task_id}.json")
    saved = _json(BFCL_ROOT / f"evidence/saved_full/{task_id}.json")
    if task.get("id") != task_id or saved.get("id") != task_id:
        raise ValueError(f"task or saved report ID mismatch: {task_id}")
    if len(task.get("worlds", ())) != WORLD_COUNTS[task_id]:
        raise ValueError(f"selected world count mismatch: {task_id}")
    return task, saved


def _make_runtime(manifest: dict[str, Any], task_id: str, world_index: int, mode: str):
    task, saved = _task_and_report(manifest, task_id)
    if not isinstance(world_index, int) or isinstance(world_index, bool) or not 0 <= world_index < len(task["worlds"]):
        raise ValueError(f"world_index out of range for {task_id}: {world_index!r}")
    if task_id.startswith("BTS"):
        from research.backend_task_synthesis.runtime import Runtime

        spec = task
    else:
        from research.backend_task_synthesis_llm.runtime import Runtime

        spec = saved["compiled_spec"]
        raw_hash = hashlib.sha256(_canonical(task).encode("utf-8")).hexdigest()
        if spec.get("compilation", {}).get("raw_spec_sha256") != raw_hash:
            raise ValueError(f"saved compiled spec does not derive from selected task: {task_id}")
        if spec.get("worlds") != task["worlds"]:
            raise ValueError(f"compiled worlds differ from selected task: {task_id}")
    return Runtime(spec, task["worlds"][world_index], mode=mode)


def make_runtime(task_id: str, world_index: int = 0, mode: str = "full"):
    """Return the bundled native Runtime for direct legal-action interaction.

    The returned object is not wrapped: use its native ``observe``,
    ``legal_actions``, ``step``, ``done`` and ``success`` interface.
    """
    if not isinstance(task_id, str) or task_id not in TASK_IDS:
        raise ValueError(f"unknown packaged BFCL task: {task_id!r}")
    if not isinstance(mode, str) or mode not in {"full", "no_delivery", "initial_only"}:
        raise ValueError(f"unsupported runtime mode: {mode!r}")
    manifest, _ = _pin_runtime()
    runtime = _make_runtime(manifest, task_id, world_index, mode)
    _assert_local_imports()
    return runtime


def _policy_from_serialized(rows: list[dict[str, Any]]) -> dict[str, Any]:
    policy: dict[str, Any] = {}
    for row in rows:
        key = _canonical({
            "role": row["information"]["role"],
            "observation": row["information"]["observation"],
        })
        action = row["action"]
        if key in policy and policy[key] != action:
            raise ValueError("saved compiled policy conflicts at identical local histories")
        policy[key] = action
    return policy


def _provenance(manifest: dict[str, Any], task_id: str) -> dict[str, Any]:
    task_entry = manifest["files"][f"tasks/{task_id}.json"]
    full_entry = manifest["files"][f"bfcl/evidence/saved_full/{task_id}.json"]
    return {
        "task_source_path": task_entry["source_path"],
        "task_sha256": task_entry["source_sha256"],
        "saved_full_policy_source_path": full_entry["source_path"],
        "saved_full_policy_sha256": full_entry["source_sha256"],
    }


def _saved_control(manifest: dict[str, Any], task_id: str) -> dict[str, Any]:
    package_path, field = CONTROL_FILES[task_id]
    artifact = _json(PACKAGE_ROOT / package_path)
    try:
        task_row = artifact["tasks"][task_id]
        certificate = task_row[field]
    except (KeyError, TypeError) as exc:
        raise ValueError(f"saved exact no-delivery certificate missing for {task_id}") from exc
    if certificate.get("status") != "EXACT" or certificate.get("wins") != NO_DELIVERY_WINS[task_id]:
        raise ValueError(f"saved no-delivery result is not the selected exact certificate: {task_id}")
    if certificate.get("world_count") != WORLD_COUNTS[task_id]:
        raise ValueError(f"saved no-delivery world count mismatch: {task_id}")
    task_source_hash = task_row.get("provenance", {}).get("task_sha256")
    if task_source_hash != manifest["tasks"][task_id]["selected_task_sha256"]:
        raise ValueError(f"saved no-delivery certificate refers to a different task: {task_id}")

    crosscheck = None
    if task_id in FINAL_CONTROL_FILES:
        final_rel = FINAL_CONTROL_FILES[task_id]
        final = _json(PACKAGE_ROOT / final_rel)
        final_result = final["controls"]["no_delivery"]
        source_control = task_row["control_spec"]
        source_expected = manifest["files"][final_rel]["source_sha256"]
        if source_control["final_report_sha256"] != source_expected:
            raise ValueError(f"final control report source hash mismatch: {task_id}")
        saved_report = manifest["files"][f"bfcl/evidence/saved_full/{task_id}.json"]
        if source_control["final_report_source_sha256"] != saved_report["source_sha256"]:
            raise ValueError(f"final control report links a different task report: {task_id}")
        for key in ("status", "wins", "world_count", "optimal_rate", "nodes"):
            if final_result.get(key) != certificate.get(key):
                raise ValueError(f"selected no-delivery evidence disagrees at {task_id}.{key}")
        crosscheck = {
            "source_path": source_control["final_report_path"],
            "source_sha256": source_expected,
            "source_cpu_report_path": source_control["final_report_source_path"],
            "source_cpu_report_sha256": saved_report["source_sha256"],
            "result_matches": True,
        }

    entry = manifest["files"][package_path]
    return {
        "status": certificate["status"],
        "wins": certificate["wins"],
        "world_count": certificate["world_count"],
        "optimal_rate": certificate["optimal_rate"],
        "nodes": certificate["nodes"],
        "node_budget": certificate["node_budget"],
        "reason": certificate.get("reason"),
        "provenance": {
            "package_artifact": package_path,
            "source_artifact": entry["source_path"],
            "source_artifact_sha256": entry["source_sha256"],
            "result_field": f"tasks.{task_id}.{field}",
            "reused_without_search": True,
            "final_control_crosscheck": crosscheck,
        },
    }


def _replay_task(manifest: dict[str, Any], task_id: str) -> dict[str, Any]:
    task, saved = _task_and_report(manifest, task_id)
    worlds = task["worlds"]
    if task_id.startswith("BTS"):
        from research.backend_task_synthesis.runtime import Runtime
        from research.backend_task_synthesis.validate import information_key, replay

        old_replays = saved["full"]["replays"]
        if len(old_replays) != len(worlds):
            raise ValueError(f"saved replay count differs from selected worlds: {task_id}")
        policy: dict[str, Any] = {}
        for world_index, old_replay in enumerate(old_replays):
            game = Runtime(task, worlds[world_index], mode="full")
            for expected in old_replay["decisions"]:
                if expected["role"] != game.active_role or expected["slot"] != game.slot:
                    raise ValueError(f"saved BTS schedule mismatch: {task_id}, world {world_index}")
                key = information_key(game)
                action = expected["action"]
                if key in policy and policy[key] != action:
                    raise ValueError(f"saved BTS policy conflicts at identical local histories: {task_id}")
                policy[key] = action
                if action not in game.legal_actions():
                    raise ValueError(f"saved BTS action is illegal: {task_id}, world {world_index}")
                game.step(action)
            if not game.done or not game.success():
                raise ValueError(f"saved BTS policy witness failed: {task_id}, world {world_index}")
        replays = [replay(Runtime(task, world, mode="full"), policy) for world in worlds]
        full = {
            "status": "FRESH_REPLAY",
            "wins": sum(row["success"] for row in replays),
            "world_count": len(replays),
            "policy_decisions": len(policy),
            "policy_source": "common local policy reconstructed from saved per-world decisions",
            "replays": replays,
        }
    else:
        from research.backend_task_synthesis_llm.runtime import Runtime
        from research.backend_task_synthesis_llm.validate import replay

        compiled = saved["compiled_spec"]
        raw_hash = hashlib.sha256(_canonical(task).encode("utf-8")).hexdigest()
        if compiled.get("compilation", {}).get("raw_spec_sha256") != raw_hash:
            raise ValueError(f"compiled policy source hash mismatch: {task_id}")
        if compiled.get("worlds") != worlds:
            raise ValueError(f"compiled policy world list differs from selected task: {task_id}")
        policy = _policy_from_serialized(saved["full"]["policy"])
        replays = [replay(Runtime(compiled, world, mode="full"), policy) for world in worlds]
        full = {
            "status": "FRESH_REPLAY",
            "wins": sum(row["success"] for row in replays),
            "world_count": len(replays),
            "policy_decisions": len(policy),
            "policy_source": "saved common local compiled policy",
            "replays": replays,
        }
    if full["world_count"] != WORLD_COUNTS[task_id] or full["wins"] != WORLD_COUNTS[task_id]:
        raise ValueError(f"fresh full replay did not solve every selected world: {task_id}")
    _assert_local_imports()
    return {
        "task_id": task_id,
        "provenance": _provenance(manifest, task_id),
        "full": full,
        "no_delivery": _saved_control(manifest, task_id),
    }


def replay_task(task_id: str) -> dict[str, Any]:
    """Replay one task from its saved common local policy and return controller records."""
    if not isinstance(task_id, str) or task_id not in TASK_IDS:
        raise ValueError(f"unknown packaged BFCL task: {task_id!r}")
    manifest, _ = _pin_runtime()
    return _replay_task(manifest, task_id)


def verify_all(record_dir: str | Path | None = None) -> dict[str, Any]:
    """Freshly replay all selected full worlds; reuse saved exact controls unchanged.

    If ``record_dir`` is given, per-world native events and decisions are written
    as controller-only JSON files. They are not player observations.
    """
    manifest, runtime_provenance = _pin_runtime()
    destination = Path(record_dir) if record_dir is not None else None
    if destination is not None:
        destination.mkdir(parents=True, exist_ok=True)
        existing = [f"{task_id}.json" for task_id in TASK_IDS
                    if (destination / f"{task_id}.json").exists()]
        if existing:
            raise FileExistsError(f"refusing to overwrite replay records: {', '.join(existing)}")
    tasks: dict[str, Any] = {}
    full_successes = 0
    full_worlds = 0
    records_written: dict[str, str] = {}
    for task_id in TASK_IDS:
        replay = _replay_task(manifest, task_id)
        full = replay["full"]
        tasks[task_id] = {
            "full": {key: value for key, value in full.items() if key != "replays"},
            "no_delivery": replay["no_delivery"],
            "provenance": replay["provenance"],
        }
        full_successes += full["wins"]
        full_worlds += full["world_count"]
        if destination is not None:
            filename = f"{task_id}.json"
            record = {
                "task_id": task_id,
                "visibility": "controller_only; contains internal actions, world state and backend events",
                "provenance": replay["provenance"],
                "full": full,
            }
            with (destination / filename).open("x", encoding="utf-8") as stream:
                stream.write(json.dumps(record, ensure_ascii=False, indent=2, allow_nan=False) + "\n")
            records_written[task_id] = filename
    if full_successes != 32 or full_worlds != 32:
        raise ValueError(f"selected BFCL full replay aggregate mismatch: {full_successes}/{full_worlds}")
    result = {
        "phase": "fresh_full_replays_and_saved_controls",
        "task_ids": list(TASK_IDS),
        "full_successes": full_successes,
        "full_worlds": full_worlds,
        "tasks": tasks,
        "runtime": runtime_provenance,
        "record_visibility": "controller-only when record_dir is provided",
    }
    if destination is not None:
        result["records_written"] = records_written
    return result
