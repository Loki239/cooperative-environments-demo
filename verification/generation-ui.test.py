#!/usr/bin/env python3
"""Browser checks for the current generation explorer."""

from __future__ import annotations

import threading
import unittest
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from functools import partial
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, _format, *_args):
        pass


class GenerationUiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        handler = partial(QuietHandler, directory=str(ROOT))
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        cls.server_thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.server_thread.start()
        cls.base_url = f"http://127.0.0.1:{cls.server.server_port}"
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        self.context = self.browser.new_context(viewport={"width": 1440, "height": 1000})
        self.context.grant_permissions(["clipboard-read", "clipboard-write"])
        self.page = self.context.new_page()
        self.page.goto(f"{self.base_url}/generation/", wait_until="networkidle")

    def tearDown(self):
        self.context.close()

    def pipeline(self):
        response = self.page.request.get(f"{self.base_url}/generation/data/pipeline.json")
        self.assertEqual(response.status, 200)
        return response.json()

    def test_map_selects_nodes_and_tabs_and_supports_history(self):
        self.assertEqual(self.page.locator("#pipeline-map").count(), 1)
        data = self.pipeline()
        nodes = data["nodes"]
        map_nodes = self.page.locator("[data-stage-id]")
        self.assertEqual(map_nodes.count(), len(nodes))

        first, second = nodes[:2]
        first_button = self.page.locator(f'[data-stage-id="{first["id"]}"]')
        second_button = self.page.locator(f'[data-stage-id="{second["id"]}"]')
        first_button.focus()
        first_button.press("Enter")
        self.assertEqual(self.page.evaluate("document.activeElement.dataset.stageId"), first["id"])
        self.page.get_by_role("tab", name="Промпт").click()
        self.assertEqual(self.page.get_by_role("tab", name="Промпт").get_attribute("aria-selected"), "true")
        self.assertIn(f"stage={first['id']}", self.page.url)
        self.assertIn("tab=prompt", self.page.url)
        prompt_tab = self.page.get_by_role("tab", name="Промпт")
        prompt_tab.focus()
        prompt_tab.press("ArrowRight")
        self.assertEqual(self.page.get_by_role("tab", name="Реальный пример").get_attribute("aria-selected"), "true")
        self.page.get_by_role("tab", name="Реальный пример").press("ArrowLeft")
        self.assertEqual(self.page.get_by_role("tab", name="Промпт").get_attribute("aria-selected"), "true")

        second_button.click()
        self.assertIn(f"stage={second['id']}", self.page.url)
        self.page.go_back()
        self.assertIn(f"stage={first['id']}", self.page.url)
        self.assertEqual(self.page.get_by_role("tab", name="Промпт").get_attribute("aria-selected"), "true")

        self.page.reload(wait_until="networkidle")
        self.assertEqual(self.page.locator('[aria-current="true"][data-stage-id]').get_attribute("data-stage-id"), first["id"])

    def test_prompt_artifact_can_be_copied_and_downloaded_exactly(self):
        data = self.pipeline()
        node = next(node for node in data["nodes"] if node["role"] == "generator" and node.get("prompt", {}).get("artifacts"))
        artifact = next(artifact for artifact in node["prompt"]["artifacts"] if artifact.get("status") == "sent" and "запрос" in artifact.get("label", "").lower())
        self.page.goto(f"{self.base_url}/generation/#stage={node['id']}&tab=prompt", wait_until="networkidle")
        card = self.page.locator(f'.artifact-card[data-artifact-path="{artifact["path"]}"]')
        copy_button = card.get_by_role("button", name="Копировать текст")
        copy_button.wait_for(state="visible")
        self.page.wait_for_function(
            """(path) => [...document.querySelectorAll('.artifact-card')].some((card) => card.dataset.artifactPath === path && !card.querySelector('[aria-label="Копировать текст"]').disabled)""",
            arg=artifact["path"],
        )
        self.assertTrue(copy_button.is_enabled())
        copy_button.click()
        copied = self.page.evaluate("navigator.clipboard.readText()")
        original_path = ROOT / "generation" / artifact["path"]
        self.assertEqual(copied, original_path.read_text(encoding="utf-8"))
        self.assertEqual(copied, card.locator("[data-artifact-text]").text_content())

        with self.page.expect_download() as download_info:
            card.get_by_role("button", name="Скачать текст").click()
        download = download_info.value
        with TemporaryDirectory() as temp_dir:
            target = Path(temp_dir) / download.suggested_filename
            download.save_as(target)
            original = original_path.read_bytes()
            self.assertEqual(target.read_bytes(), original)

    def test_mobile_long_text_does_not_overflow(self):
        data = self.pipeline()
        candidates = [
            (len((ROOT / "generation" / artifact["path"]).read_bytes()), node, artifact)
            for node in data["nodes"]
            for artifact in node.get("prompt", {}).get("artifacts", [])
        ]
        _, node, artifact = max(candidates, key=lambda candidate: candidate[0])
        self.page.set_viewport_size({"width": 390, "height": 844})
        self.page.goto(f"{self.base_url}/generation/#stage={node['id']}&tab=prompt", wait_until="networkidle")
        self.page.wait_for_function("""() => [...document.querySelectorAll('[data-artifact-text]')].some((el) => !el.hidden && el.textContent.length > 1000)""")
        dimensions = self.page.evaluate("({width: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth})")
        self.assertLessEqual(dimensions["width"], dimensions["viewport"])

    def test_mobile_deep_link_reveals_selected_details(self):
        data = self.pipeline()
        node = next(node for node in data["nodes"] if node["role"] == "critic" and node.get("prompt", {}).get("artifacts"))
        self.page.set_viewport_size({"width": 390, "height": 844})
        self.page.goto(f"{self.base_url}/generation/#stage={node['id']}&tab=prompt", wait_until="networkidle")
        self.assertEqual(self.page.locator("#detail-title").text_content(), node["title"])
        top = self.page.locator("#details-panel").bounding_box()["y"]
        self.assertLess(top, 60)

    def test_slow_stale_artifact_does_not_replace_new_selection(self):
        data = self.pipeline()
        with_prompt = [node for node in data["nodes"] if node.get("prompt", {}).get("artifacts")]
        first, second = with_prompt[:2]
        first_artifact = first["prompt"]["artifacts"][0]
        second_artifact = second["prompt"]["artifacts"][0]
        slow_path = json.dumps(first_artifact["path"])
        script = f"""(() => {{
          const nativeFetch = window.fetch.bind(window);
          window.fetch = async (input) => {{
            const response = await nativeFetch(input);
            const url = new URL(typeof input === 'string' ? input : input.url, location.href);
            if (url.pathname.endsWith('/' + {slow_path})) {{
              const bytes = await response.arrayBuffer();
              await new Promise((resolve) => setTimeout(resolve, 700));
              return new Response(bytes, {{status: response.status, headers: response.headers}});
            }}
            return response;
          }};
        }})()"""
        self.context.add_init_script(script)
        self.page.reload(wait_until="networkidle")
        self.page.locator(f'[data-stage-id="{first["id"]}"]').click()
        self.page.get_by_role("tab", name="Промпт").click()
        self.page.locator(f'[data-stage-id="{second["id"]}"]').click()
        self.page.get_by_role("tab", name="Промпт").click()
        expected = (ROOT / "generation" / second_artifact["path"]).read_text(encoding="utf-8")
        self.page.wait_for_function(
            """({id, text}) => document.querySelector('[aria-current="true"][data-stage-id]')?.dataset.stageId === id &&
            [...document.querySelectorAll('[data-artifact-text]')].some((el) => !el.hidden && el.textContent === text)""",
            arg={"id": second["id"], "text": expected},
        )
        self.page.wait_for_timeout(800)
        self.assertEqual(self.page.locator("#detail-title").text_content(), second["title"])
        self.assertEqual(self.page.locator('[aria-current="true"][data-stage-id]').get_attribute("data-stage-id"), second["id"])

    def test_failed_artifact_fetch_shows_recovery_message(self):
        data = self.pipeline()
        node = next(node for node in data["nodes"] if node.get("prompt", {}).get("artifacts"))
        artifact = node["prompt"]["artifacts"][0]
        self.page.route(f"**/generation/{artifact['path']}", lambda route: route.abort())
        self.page.goto(f"{self.base_url}/generation/#stage={node['id']}&tab=prompt", wait_until="networkidle")
        self.page.locator(".artifact-error").wait_for()
        self.assertIn("Не удалось загрузить или проверить файл", self.page.locator(".artifact-error").text_content())

    def test_pipeline_fetch_error_can_be_retried(self):
        fail_once = {"value": True}

        def interrupt_first_request(route):
            if fail_once["value"]:
                fail_once["value"] = False
                route.abort()
            else:
                route.continue_()

        self.page.route("**/generation/data/pipeline.json", interrupt_first_request)
        self.page.reload(wait_until="networkidle")
        self.assertTrue(self.page.locator("#pipeline-error").is_visible())
        self.page.get_by_role("button", name="Загрузить снова").click()
        self.page.locator("[data-stage-id]").first.wait_for()
        self.assertFalse(self.page.locator("#pipeline-error").is_visible())

    def test_archive_navigation_and_home_teaser(self):
        self.page.goto(f"{self.base_url}/generation/archive/b2-v6/", wait_until="networkidle")
        self.assertIn("B2 v6", self.page.title())
        nav = self.page.get_by_role("navigation", name="Навигация")
        targets = [nav.locator("a").nth(index).get_attribute("href") for index in range(2)]
        self.assertEqual([self.page.request.get(urljoin(self.page.url, target)).status for target in targets], [200, 200])
        self.assertEqual(self.page.locator('link[rel="stylesheet"]').get_attribute("href"), "styles.css?v=b2v6")

        self.page.goto(f"{self.base_url}/", wait_until="networkidle")
        teaser = self.page.locator(".generation-preview")
        self.assertEqual(teaser.get_by_role("heading", name="Как устроена генерация сред").count(), 1)
        self.assertTrue(teaser.get_by_role("link", name="Открыть карту процесса").get_attribute("href").endswith("generation/"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
