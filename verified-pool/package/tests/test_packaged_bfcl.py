import json
import sys
import tempfile
import unittest
from pathlib import Path

PACKAGE_ROOT = Path(__file__).resolve().parents[1]
if str(PACKAGE_ROOT) not in sys.path:
    sys.path.insert(0, str(PACKAGE_ROOT))

from bfcl.adapter import TASK_IDS, make_runtime, replay_task, verify_all


EXPECTED = {
    "BTS001": (8, 1),
    "BTS003": (8, 1),
    "LBG003": (4, 1),
    "LBG104": (8, 2),
    "LBG107": (4, 1),
}


class PackagedBFCLTests(unittest.TestCase):
    def test_runtime_factory_returns_a_native_runtime_with_live_actions(self):
        runtime = make_runtime("BTS001")
        self.assertEqual(runtime.__class__.__module__, "research.backend_task_synthesis.runtime")
        self.assertIsInstance(runtime.observe(runtime.active_role), dict)
        action = runtime.legal_actions()[0]
        self.assertIsInstance(action, dict)
        self.assertFalse(runtime.done)
        slot = runtime.slot
        runtime.step(action)
        self.assertEqual(runtime.slot, slot + 1)

        with self.assertRaises(ValueError):
            make_runtime("BTS001", world_index=8)
        with self.assertRaises(ValueError):
            make_runtime("BTS001", mode="invalid")

    def test_selected_task_can_be_replayed_locally(self):
        result = replay_task("LBG104")
        self.assertEqual(result["full"]["wins"], 8)
        self.assertEqual(result["full"]["world_count"], 8)
        self.assertEqual(result["no_delivery"]["status"], "EXACT")
        self.assertEqual(result["no_delivery"]["wins"], 2)

    def test_verify_all_replays_32_worlds_and_reuses_exact_controls(self):
        self.assertEqual(TASK_IDS, tuple(EXPECTED))
        with tempfile.TemporaryDirectory() as tmp:
            summary = verify_all(record_dir=tmp)
            json.dumps(summary, ensure_ascii=False, allow_nan=False)
            self.assertEqual(summary["full_successes"], 32)
            self.assertEqual(summary["full_worlds"], 32)
            self.assertEqual(tuple(summary["tasks"]), TASK_IDS)
            rows = 0
            for task_id, (worlds, control_wins) in EXPECTED.items():
                result = summary["tasks"][task_id]
                self.assertEqual(result["full"]["wins"], worlds)
                self.assertEqual(result["full"]["world_count"], worlds)
                self.assertEqual(result["no_delivery"]["status"], "EXACT")
                self.assertEqual(result["no_delivery"]["wins"], control_wins)
                self.assertEqual(result["no_delivery"]["world_count"], worlds)

            files = sorted(Path(tmp).glob("*.json"))
            self.assertEqual(len(files), len(TASK_IDS))
            saved_rows = sum(len(json.loads(path.read_text())["full"]["replays"]) for path in files)
            self.assertEqual(saved_rows, 32)

    def test_verify_all_refuses_to_overwrite_a_controller_record(self):
        with tempfile.TemporaryDirectory() as tmp:
            record = Path(tmp) / "BTS001.json"
            record.write_text("keep this record", encoding="utf-8")
            with self.assertRaises(FileExistsError):
                verify_all(record_dir=tmp)
            self.assertEqual(record.read_text(encoding="utf-8"), "keep this record")


if __name__ == "__main__":
    unittest.main()
