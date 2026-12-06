import hashlib
import json
import os
import re
import unittest
from pathlib import Path


SITE = Path(__file__).resolve().parents[1]
DATA = SITE / "generation" / "data"
GENERATION = SITE / "generation"
RESEARCH_ROOT = os.environ.get("PIPELINE_RESEARCH_ROOT")


class GenerationDataIntegrityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pipeline = json.loads((DATA / "pipeline.json").read_bytes())

    def artifacts(self):
        for node in self.pipeline["nodes"]:
            for section in (node["prompt"], node["example"]):
                yield node, section, section["artifacts"]

    def test_nodes_edges_and_examples_have_complete_contract(self):
        self.assertTrue(self.pipeline["title"])
        self.assertTrue(self.pipeline["version"])
        self.assertTrue(self.pipeline["observedAt"])
        self.assertTrue(self.pipeline["intro"])
        self.assertTrue(self.pipeline["scopeNote"])
        role_ids = {role["id"] for role in self.pipeline["roles"]}
        self.assertTrue({"generator", "critic", "cpu"} <= role_ids)

        node_ids = set()
        required = {
            "id", "title", "role", "summary", "description", "inputs",
            "outputs", "transitions", "prompt", "example",
        }
        for node in self.pipeline["nodes"]:
            self.assertTrue(required <= node.keys(), node.get("id"))
            self.assertNotIn(node["id"], node_ids)
            node_ids.add(node["id"])
            self.assertIn(node["role"], role_ids)
            self.assertTrue(node["summary"])
            for key in ("description", "inputs", "outputs", "transitions"):
                self.assertTrue(node[key], f"{node['id']} needs {key}")
                self.assertTrue(all(isinstance(value, str) and value.strip() for value in node[key]))
            self.assertTrue(node["prompt"]["note"])
            self.assertTrue(node["example"]["title"])
            self.assertTrue(node["example"]["note"])
            self.assertTrue(node["example"]["steps"])

        for edge in self.pipeline["edges"]:
            self.assertIn(edge["from"], node_ids)
            self.assertIn(edge["to"], node_ids)
            self.assertIn(edge["kind"], {"normal", "repair", "waiting"})
        self.assertTrue(any(node.get("lane") == "side" for node in self.pipeline["nodes"]))
        edge_pairs = {(edge["from"], edge["to"]) for edge in self.pipeline["edges"]}
        self.assertTrue({
            ("generator", "repair"), ("generator", "critic"), ("team", "repair"),
            ("no-text", "repair"), ("source-behavior", "timeout-review"),
            ("source-behavior", "critic"),
        } <= edge_pairs)
        snapshots = self.pipeline["sourceSnapshots"]
        self.assertEqual(len(snapshots), 5)
        for snapshot in snapshots:
            self.assertFalse(Path(snapshot["relativePath"]).is_absolute())
            self.assertRegex(snapshot["sha256"], r"^[0-9a-f]{64}$")
            if RESEARCH_ROOT:
                source = Path(RESEARCH_ROOT) / snapshot["relativePath"]
                self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(), snapshot["sha256"])

    def test_every_artifact_exists_and_matches_published_hash(self):
        for node, section, artifacts in self.artifacts():
            self.assertIsInstance(artifacts, list)
            for artifact in artifacts:
                relative = Path(artifact["path"])
                self.assertFalse(relative.is_absolute())
                path = (GENERATION / relative).resolve()
                self.assertTrue(path.is_relative_to(DATA.resolve()))
                self.assertTrue(path.is_file(), f"missing {artifact['path']}")
                payload = path.read_bytes()
                self.assertEqual(hashlib.sha256(payload).hexdigest(), artifact["sha256"])
                self.assertRegex(artifact["sourceSha256"], r"^[0-9a-f]{64}$")
                self.assertTrue(artifact["provenance"])
                self.assertFalse(Path(artifact["provenance"]).is_absolute())
                if artifact["provenance"].startswith("site:"):
                    source = (SITE / artifact["provenance"][5:]).resolve()
                    self.assertTrue(source.is_file(), f"missing site snapshot {artifact['provenance']}")
                    self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(), artifact["sourceSha256"])
                elif RESEARCH_ROOT:
                    source = (Path(RESEARCH_ROOT) / artifact["provenance"]).resolve()
                    self.assertTrue(source.is_file(), f"missing source {artifact['provenance']}")
                    self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(), artifact["sourceSha256"])
                self.assertIn(artifact["status"], {"sent", "current-unsent", "response", "cpu", "source"})
                if artifact["status"] in {"sent", "response"}:
                    self.assertEqual(artifact["sourceSha256"], artifact["sha256"], artifact["path"])

    def test_cpu_nodes_are_not_presented_as_model_calls(self):
        for node in (item for item in self.pipeline["nodes"] if item["role"] == "cpu"):
            self.assertIn("модельный вызов не выполняется", node["prompt"]["note"].lower())
            for artifact in node["prompt"]["artifacts"]:
                self.assertEqual(artifact["status"], "cpu")

    def test_model_colors_are_bound_to_actual_example_models(self):
        models = {item["id"]: item for item in self.pipeline.get("models", [])}
        self.assertEqual(models.get("sol", {}).get("providerId"), "gpt-6.2-sol")
        self.assertEqual(models.get("astra", {}).get("providerId"), "gpt-6.2-astra")
        self.assertNotEqual(models["sol"]["color"], models["astra"]["color"])
        nodes = {node["id"]: node for node in self.pipeline["nodes"]}
        for node_id in ("generator", "repair"):
            self.assertEqual(nodes[node_id]["model"], "sol")
        for node_id in ("critic", "timeout-review"):
            self.assertEqual(nodes[node_id]["model"], "astra")
        for node in nodes.values():
            self.assertTrue(node["shortTitle"])
            self.assertIn(node["model"], models)

    def test_source_conflict_has_terminal_branch_separate_from_waiting(self):
        nodes = {node["id"]: node for node in self.pipeline["nodes"]}
        self.assertIn("stopped", nodes)
        edges = {(edge["from"], edge["to"]) for edge in self.pipeline["edges"]}
        self.assertIn(("critic", "stopped"), edges)
        self.assertIn(("repair", "stopped"), edges)
        self.assertIn("STOP_SOURCE_CONFLICT", str(nodes["stopped"]["outputs"]))
        self.assertIn("CPU", nodes["stopped"]["example"]["note"])

    def test_latest_behavior_gate_discloses_no_fresh_model_run(self):
        node = next(item for item in self.pipeline["nodes"] if item["id"] == "source-behavior")
        note = node["example"]["note"].lower()
        self.assertIn("нет нового полного модельного прогона", note)
        self.assertIn("производная проверка", note)

    def test_public_artifacts_exclude_transport_receipts_and_secrets(self):
        prohibited = re.compile(r"(?i)\b(response_id|producer_id|session_id|dispatch_intent|api[_-]?key)\b")
        credential = re.compile(r"(?i)\b(sk-[a-z0-9]{20,}|bearer\s+[a-z0-9._-]{16,})")
        for _, _, artifacts in self.artifacts():
            for artifact in artifacts:
                payload = (GENERATION / artifact["path"]).read_bytes().decode("utf-8", errors="replace")
                self.assertIsNone(prohibited.search(payload), artifact["path"])
                self.assertIsNone(credential.search(payload), artifact["path"])


if __name__ == "__main__":
    unittest.main()
