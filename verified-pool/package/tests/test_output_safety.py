import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import verify
from graph.runner import verify_graphs

ROOT = Path(__file__).resolve().parents[1]


class OutputSafetyTests(unittest.TestCase):
    def test_run_preserves_existing_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "saved.json"
            path.write_text("sentinel")
            result = subprocess.run([sys.executable, "-I", str(ROOT / "run.py"),
                                     "--task", "GRAPH_STAR", "--mode", "relay", "--out", str(path)],
                                    capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(path.read_text(), "sentinel")

    def test_graph_records_check_last_collision_before_any_write(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "GRAPH_PATH_relay.json"
            path.write_text("sentinel")
            with self.assertRaises(FileExistsError):
                verify_graphs(tmp)
            self.assertEqual(path.read_text(), "sentinel")
            self.assertEqual(list(Path(tmp).iterdir()), [path])

    def test_verify_refuses_existing_report_before_running_checks(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "saved.json"
            path.write_text("sentinel")
            with patch.object(sys, "argv", ["verify.py", "--out", str(path)]), \
                 patch.object(verify.unittest.defaultTestLoader, "discover", side_effect=AssertionError("checks started")):
                with self.assertRaises(FileExistsError):
                    verify.main()
            self.assertEqual(path.read_text(), "sentinel")

    def test_verify_checks_all_record_collisions_before_any_write(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "GRAPH_PATH_relay.json"
            path.write_text("sentinel")
            with patch.object(sys, "argv", ["verify.py", "--record-dir", tmp]), \
                 patch.object(verify.unittest.defaultTestLoader, "discover", side_effect=AssertionError("checks started")):
                with self.assertRaises(FileExistsError):
                    verify.main()
            self.assertEqual(list(Path(tmp).iterdir()), [path])
            self.assertEqual(path.read_text(), "sentinel")
