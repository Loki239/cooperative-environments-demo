import hashlib
import json
import re
import unittest
from pathlib import Path


SITE = Path(__file__).resolve().parents[1]
DATA = SITE / "skills" / "data" / "skills.json"
MANIFEST = SITE / "skills" / "sources" / "manifest.json"


class SkillMapContractTests(unittest.TestCase):
    def test_map_sources_routes_and_homepage_link_are_complete(self):
        self.assertTrue(DATA.is_file(), "missing five-skill map data")
        self.assertTrue(MANIFEST.is_file(), "missing source provenance manifest")
        data = json.loads(DATA.read_text(encoding="utf-8"))
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
        skill_ids = [item["id"] for item in data["skills"]]
        self.assertEqual(len(skill_ids), len(set(skill_ids)), "duplicate skill IDs")
        skills = {item["id"]: item for item in data["skills"]}
        self.assertEqual(set(skills), {"enrich", "mikhail", "variants", "domain", "gif"})

        models = {item["id"]: item for item in data["models"]}
        self.assertIn("gpt-6.2-sol", models)
        self.assertEqual(models["cpu"]["color"], "#687580")
        enrich = skills["enrich"]
        enrich_nodes = {item["id"]: item for item in enrich["nodes"]}
        self.assertEqual(enrich_nodes["critic"]["modelId"], "gpt-6.2-sol")
        self.assertEqual(enrich_nodes["editor"]["modelId"], "gpt-6.2-sol")
        self.assertEqual(enrich_nodes["critic"]["effort"], "max")
        self.assertEqual(enrich_nodes["editor"]["effort"], "max")
        for skill_id in ("mikhail", "gif"):
            self.assertTrue(all(node.get("modelId") is None for node in skills[skill_id]["nodes"]))

        domain = skills["domain"]
        self.assertIn(domain["status"], {"not-found", "unconfirmed"})
        self.assertIn("не подтвержд", domain["summary"].lower())
        self.assertTrue(all(not node.get("sources") for node in domain["nodes"]))

        source_id_list = [item["id"] for item in manifest["sources"]]
        self.assertEqual(len(source_id_list), len(set(source_id_list)), "duplicate source IDs")
        source_ids = set(source_id_list)
        self.assertTrue(source_ids)
        ascii_token = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]*$", re.ASCII)
        graphs = []
        for skill in skills.values():
            self.assertRegex(skill["id"], ascii_token)
            graphs.append((skill["id"], skill["nodes"], skill["edges"]))
            for mode in skill.get("modes", []):
                self.assertRegex(mode["id"], ascii_token)
                graphs.append((f"{skill['id']}/{mode['id']}", mode["nodes"], mode["edges"]))
        for graph_name, nodes, edges in graphs:
            node_id_list = [node["id"] for node in nodes]
            self.assertEqual(len(node_id_list), len(set(node_id_list)), f"duplicate node IDs in {graph_name}")
            node_ids = set(node_id_list)
            self.assertTrue(node_ids, graph_name)
            for node_id in node_ids:
                self.assertRegex(node_id, ascii_token)
            for edge in edges:
                self.assertIn(edge["from"], node_ids, graph_name)
                self.assertIn(edge["to"], node_ids, graph_name)
                self.assertRegex(edge["from"], ascii_token)
                self.assertRegex(edge["to"], ascii_token)
            for node in nodes:
                self.assertTrue(node["title"], node["id"])
                self.assertTrue(node["summary"], node["id"])
                for source_id in node.get("sources", []):
                    self.assertIn(source_id, source_ids, node["id"])
                    self.assertRegex(source_id, ascii_token)

        for source in manifest["sources"]:
            self.assertRegex(source["id"], ascii_token)
            self.assertRegex(source["path"], ascii_token)
            path = (SITE / "skills" / "sources" / source["path"]).resolve()
            self.assertTrue(path.is_relative_to((SITE / "skills" / "sources").resolve()))
            self.assertTrue(path.is_file(), source["id"])
            payload = path.read_bytes()
            self.assertEqual(hashlib.sha256(payload).hexdigest(), source["publishedSha256"])
            self.assertRegex(source["sourceSha256"], r"^[0-9a-f]{64}$")
            self.assertRegex(source["publishedSha256"], r"^[0-9a-f]{64}$")
            if source["sourceSha256"] != source["publishedSha256"]:
                self.assertTrue(source.get("redaction") or source.get("extraction"), source["id"])
            text = payload.decode("utf-8", errors="replace")
            self.assertIsNone(re.search(r"(?i)/Users/[^/\\s]+|/home/[^/\\s]+", text), source["id"])
            self.assertIsNone(re.search(r"(?i)\b(sk-[a-z0-9]{20,}|bearer\s+[a-z0-9._-]{16,})", text), source["id"])

        homepage = (SITE / "index.html").read_text(encoding="utf-8")
        self.assertRegex(homepage, r'href=["\']skills/["\']')


if __name__ == "__main__":
    unittest.main()
