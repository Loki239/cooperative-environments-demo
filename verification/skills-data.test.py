import hashlib
import json
import re
import unittest
from pathlib import Path


SITE = Path(__file__).resolve().parents[1]
DATA = SITE / "skills" / "data" / "skills.json"
MANIFEST = SITE / "skills" / "sources" / "manifest.json"


class SkillMapContractTests(unittest.TestCase):
    def test_prompt_highlights_cover_every_graph_node(self):
        data = json.loads(DATA.read_text(encoding="utf-8"))
        for skill in data["skills"]:
            graphs = [(skill["id"], skill["nodes"])]
            graphs.extend(
                (f"{skill['id']}/{mode['id']}", mode["nodes"])
                for mode in skill.get("modes", [])
            )
            for graph_name, nodes in graphs:
                is_domain = skill["id"] == "domain"
                for node in nodes:
                    highlights = node.get("promptHighlights")
                    self.assertIsInstance(
                        highlights, list,
                        f"missing prompt highlights for {graph_name}/{node['id']}",
                    )
                    self.assertGreaterEqual(len(highlights), 1 if is_domain else 2, node["id"])
                    self.assertLessEqual(len(highlights), 2 if is_domain else 4, node["id"])
                    self.assertTrue(
                        all(isinstance(item, str) and item.strip() for item in highlights),
                        node["id"],
                    )

    def test_mikhail_uses_selected_sol_and_gif_model_stays_unknown(self):
        data = json.loads(DATA.read_text(encoding="utf-8"))
        skills = {skill["id"]: skill for skill in data["skills"]}
        mikhail_graphs = [skills["mikhail"]["nodes"]]
        mikhail_graphs.extend(mode["nodes"] for mode in skills["mikhail"].get("modes", []))
        mikhail_model_nodes = [
            node for nodes in mikhail_graphs for node in nodes if node["kind"] == "model"
        ]
        self.assertTrue(mikhail_model_nodes)
        self.assertTrue(all(node.get("modelId") == "gpt-6.2-sol" for node in mikhail_model_nodes))
        semantic_reviews = [
            node for nodes in mikhail_graphs for node in nodes if node["id"] == "semantic-review"
        ]
        self.assertEqual(len(semantic_reviews), 3)
        self.assertTrue(all(node["kind"] == "agent" for node in semantic_reviews))
        self.assertTrue(all(node.get("modelId") == "gpt-6.2-sol" for node in semantic_reviews))
        self.assertTrue(all("Sol" in node["role"] for node in semantic_reviews))
        for nodes in mikhail_graphs:
            for node in nodes:
                if node["kind"] != "model" and node["id"] != "semantic-review":
                    self.assertIsNone(node.get("modelId"), node["id"])
        self.assertIn("sol", skills["mikhail"]["modelNote"].lower())
        self.assertEqual(skills["mikhail"]["budget"]["local"], 5)
        for skill_id in ("gif", "variants"):
            graphs = [skills[skill_id]["nodes"]]
            graphs.extend(mode["nodes"] for mode in skills[skill_id].get("modes", []))
            nodes = [node for graph_nodes in graphs for node in graph_nodes]
            self.assertTrue(nodes)
            self.assertTrue(all(node.get("modelId") is None for node in nodes))

    def test_active_map_is_english_and_uses_our_project_skill(self):
        data = json.loads(DATA.read_text())
        manifest = {s["id"]: s for s in json.loads(MANIFEST.read_text())["sources"]}
        project = manifest["generate-environment-skill"]
        self.assertEqual(project["sourceKind"], "project-skill")
        self.assertEqual(project["path"], "generate-environment/SKILL.md")
        skill_text = (SITE / "skills" / "sources" / project["path"]).read_text()
        self.assertIn("name: generate-environment", skill_text)
        self.assertIn("gpt-6.2-sol", skill_text)
        self.assertRegex(skill_text.lower(), r"five|5")
        self.assertNotIn("github.com/nortem", skill_text)
        self.assertNotIn("mikhail-original.md", skill_text)
        self.assertNotIn("Mikhail", next(s for s in data["skills"] if s["id"] == "mikhail")["title"])
        self.assertIsNone(re.search(r"[А-Яа-яЁё]", json.dumps(data, ensure_ascii=False)))
        for path in [DATA, SITE / "skills/index.html", SITE / "skills/app.js", SITE / "skills/canvas.js"]:
            self.assertIsNone(re.search(r"[А-Яа-яЁё]", path.read_text()), str(path))
        self.assertIn('lang="en"', (SITE / "skills/index.html").read_text())
        for skill in data["skills"]:
            for graph in [skill, *skill.get("modes", [])]:
                for node in graph["nodes"]:
                    for source_id in node.get("sources", []):
                        source = manifest[source_id]
                        content = (SITE / "skills/sources" / source["path"]).read_text()
                        self.assertIsNone(re.search(r"[А-Яа-яЁё]", content), source_id)
                        self.assertNotIn(source_id, {"mikhail-local-skill", "mikhail-upstream-skill", "mikhail-skill-sol-five"})
                    if skill["id"] == "mikhail" and node["kind"] == "model":
                        self.assertTrue(node["sources"], node["id"])
                        self.assertTrue(all(manifest[s]["sourceKind"] == "builder-instruction-excerpt" for s in node["sources"]))
        for source in manifest.values():
            if source.get("translation"):
                translation = source["translation"]
                original = SITE / "skills/sources" / translation["originalPath"]
                self.assertEqual(hashlib.sha256(original.read_bytes()).hexdigest(), translation["originalSha256"])
                self.assertTrue(translation["note"])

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

        domain = skills["domain"]
        self.assertIn(domain["status"], {"not-found", "unconfirmed"})
        self.assertTrue(domain["summary"])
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
                self.assertTrue(source.get("redaction") or source.get("extraction") or source.get("translation"), source["id"])
            text = payload.decode("utf-8", errors="replace")
            self.assertIsNone(re.search(r"(?i)/Users/[^/\\s]+|/home/[^/\\s]+", text), source["id"])
            self.assertIsNone(re.search(r"(?i)\b(sk-[a-z0-9]{20,}|bearer\s+[a-z0-9._-]{16,})", text), source["id"])

        homepage = (SITE / "index.html").read_text(encoding="utf-8")
        self.assertRegex(homepage, r'href=["\']skills/["\']')


if __name__ == "__main__":
    unittest.main()
