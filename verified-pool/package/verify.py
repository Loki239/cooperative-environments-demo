import argparse
import hashlib
import json
import sys
import unittest
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from output_files import RECORD_NAMES, ensure_new_files, write_text_new


def main():
    parser = argparse.ArgumentParser(description="Run the complete package checks without model calls or new policy searches.")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--record-dir", type=Path)
    args = parser.parse_args()
    outputs = [args.out] if args.out else []
    if args.record_dir:
        outputs.extend(args.record_dir / name for name in RECORD_NAMES)
    ensure_new_files(outputs)
    integrity = json.loads((ROOT / "integrity.json").read_text())
    for relative, expected in integrity["files"].items():
        path = (ROOT / relative).resolve()
        path.relative_to(ROOT)
        assert path.is_file(), f"missing packaged file: {relative}"
        assert hashlib.sha256(path.read_bytes()).hexdigest() == expected, f"changed packaged file: {relative}"
    manifest = json.loads((ROOT / "manifest.json").read_text())
    assert manifest["task_count"] == len(manifest["tasks"]) == 7
    assert len({task["id"] for task in manifest["tasks"]}) == 7
    suite = unittest.defaultTestLoader.discover(str(ROOT / "tests"))
    result = unittest.TextTestRunner(verbosity=1).run(suite)
    if not result.wasSuccessful():
        raise SystemExit(1)
    from bfcl.adapter import verify_all
    from graph.runner import verify_graphs
    bfcl = verify_all(record_dir=args.record_dir)
    graph = verify_graphs(record_dir=args.record_dir)
    assert bfcl["full_successes"] == bfcl["full_worlds"] == 32
    assert graph["full_successes"] == graph["full_episodes"] == 4
    summary = {
        "observed_at_moscow": datetime.now(ZoneInfo("Europe/Moscow")).isoformat(),
        "status": "PASS_SCOPED", "pool": manifest["id"], "tasks": 7,
        "unit_tests_passed": result.testsRun, "bfcl": bfcl, "graph": graph,
        "package_files_verified": len(integrity["files"]),
        "model_gameplay_calls": 0,
        "scope": "Fresh native/local CPU replay plus reused exact BFCL no-delivery certificates. Not a complete new Mikhail-generator admission or evidence of LLM success.",
    }
    text = json.dumps(summary, ensure_ascii=False, indent=2) + "\n"
    if args.out:
        write_text_new(args.out, text)
        print(args.out)
    else:
        print(text, end="")


if __name__ == "__main__":
    main()
