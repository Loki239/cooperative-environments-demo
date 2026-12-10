# Карта скиллов

Интерфейс карты, названия этапов и пояснения — на русском. Тексты скиллов, промпты и инструкции — на английском.

Open `index.html` through a local HTTP server or GitHub Pages. The page uses HTML, CSS, JavaScript, JSON, and SVG; no external libraries are required.

## Data and sources

`data/skills.json` defines five skill routes, modes, stages, and transitions. `sources/manifest.json` lists the public text assets and their provenance. The manifest records source and displayed-file SHA-256 hashes. When a local absolute path is replaced with a label, `redaction` explains it; `extraction` describes excerpts taken from larger sources. English display translations include their original path and hash in the manifest.

Distinguish current skill instructions, templates, fixed prompt-builder excerpts, and saved sent requests. The saved pump requests are historical examples; the three GIF starter instructions were not sent. The card for a domain-to-new-environment procedure shows its unconfirmed status and contains no invented prompt.

### Предобработка карточек

`enrich` has two independent preprocessing modes. Mode 1 turns a raw sketch into one concrete task; Mode 2 translates and clarifies an existing task while preserving its design. Both show the same six steps: prepare the source, edit, validate JSON and contract, run an independent final critic, verify seven binary scores and the scored artifact, then hand the card to a separate generator with `--card`. The preprocessing mode does not select a `generate-environment` mode.

Each mode has its own visible input, editor task, expected result and stage descriptions. The shared topology is intentional. The critic's `criteria` entries explain C1–C7 in Russian with the question, conditions for 1 and 0, and an illustrative example; C1, C2, C6 and C7 reflect the selected mode. These explanations are available in the main stage panel and under prompt highlights. They do not replace or modify the exact English prompt files.

The Mode 1 graph uses the exact selected installed refs `references/{editor-prompt.md,critic-prompt.md,card-contract.md}`. Mode 2 uses `references/mode-2/{editor-prompt.md,critic-prompt.md,card-contract.md}`. Both roles request `gpt-6.2-astra/max`; the editor runs first, the critic receives the final card without `changes.md`, and the editor never receives a critique. The score is a textual review on C1–C7, not a solvability or communication certificate. No acceptance threshold or automatic score repair is implied.

The linked real Mode 1 example is COURT_RAW_001 (подбор статьи к судебному делу), scored 7/7 on 2026-12-10; that card was not sent to environment generation. The linked Mode 2 pump example is a historical Astra run completed and observed on 2026-12-10 (the saved directory name is dated 2026-12-09); its selected prompt identity was verified against the current Mode 2 refs, and this update did not run Mode 2 again. The older Sol pump artifacts remain historical examples.

Для каждого этапа есть краткие `promptHighlights` с важными условиями запроса или проверки. Генерация, исправления и обычный смысловой разбор сред используют `gpt-6.2-sol`. Одобренный пользователем запасной путь запускает `gpt-6.2-astra` только при фактическом исчерпании времени CPU-проверки базы или финальных правил в режиме 1, источника или распределения в режиме 2. Модельный `PASS` записывается как ограниченный допуск `LLM_PASS_SCOPED`: зависший CPU-поиск повторять не нужно, но остальные проверки той же группы должны выполниться. Сырой статус и причина CPU сохраняются отдельно; допуск не означает `CPU_PASS`. Последующие проверки и обычный смысловой разбор Sol выполняются. Существенный дефект с точным указанием места возвращается в тот же общий лимит из пяти ремонтов Sol; `UNKNOWN` оставляет процесс в ожидании только при недостающих или противоречивых важных данных. Обычный CPU `UNKNOWN`, неверные входы, отсутствующие зависимости и известные ошибки этим путём не проходят. Вкладка «Промпт» показывает точные английские инструкции без данных конкретного запуска. Во вкладке «Скилл» доступны текущие инструкции проекта: полная процедура, проверки требований, разбор таймаута и настройка движка. Инструкции предобработки карточек на странице копируют выбранные refs из установленного навыка побайтно.

## Canvas

Stage colors represent execution contexts, independently of `modelId`. The model name remains text. Each graph's `contexts` registry records identity, lifecycle and evidence; nodes reference it through `contextId`. The two preprocessing agents and each generator stage have separate colors. Semantic review uses the existing Sol context, not a new reviewer. GIF ownership and reviewer identities remain stable across their respective corrections.

A repeated stage is not drawn as one persistent agent: repair aliases share a multicolor R1–R5 palette for the global repair sequence; each actual repair starts a fresh context. Timeout review has a separate T1.n/T2.n sequence per gate; the displayed swatches are examples, not a call limit. A saved decision for the same packet is reused. Context IDs describe the procedure, not real dispatched child IDs. Gray means code/file operations or an unassigned context; it never implies a shared agent. Exact prompts and call policies are unchanged.

Drag a diagram to pan. The `−`, `+`, `100%`, and `Fit` buttons change zoom. The mouse wheel pans; Ctrl/⌘ + wheel zooms around the pointer. When a canvas has focus, arrow keys pan, `+`/`−` zoom, `0` restores 100%, and `Home` fits the full diagram. Selecting a stage opens its details beside the diagram, or in a closable bottom panel on narrow screens. Panel text does not scale with the diagram.

Edges use separate ports and routing lanes. A bridge and gap in the lower path mark a crossing without a connection. Hover, keyboard focus, or stage selection highlights the stage's direct connections and dims unrelated edges. Arrowhead size and line width remain stable as the canvas zooms out.

## Verification

From the site root, run:

```sh
python3 -I -S verification/skills-data.test.py
node --check skills/app.js
node --check skills/canvas.js
node verification/skills-canvas.test.cjs
```

Проверки данных сверяют пять ID навыков, ASCII-ID этапов и рёбер, ссылки на исходники и их публичные хеши, пояснения этапов, оба Astra-маршрута предобработки с точными refs и критериями C1–C7, выбор Sol вне закреплённых Astra-этапов, четыре ограниченных маршрута таймаут-разбора, общий лимит в пять ремонтов и ссылку с главной страницы. Проверка canvas сверяет масштабирование и раскладку всех режимов, включая компактную схему из пяти колонок и трёх строк для 14 этапов режима 1 генератора. Проверены 74 маршрута всех отображаемых процессов, включая 12 соединителей таймаут-разбора: они обходят чужие карточки и не имеют общих отрезков. Дополнительные проверки сверяют направления рёбер, раздельные точки подключения, промежутки между параллельными линиями, границы полотна и координаты отрисованных путей.
