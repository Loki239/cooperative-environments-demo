# Карта скиллов

Интерфейс карты, названия этапов и пояснения — на русском. Тексты скиллов, промпты и инструкции — на английском.

Open `index.html` through a local HTTP server or GitHub Pages. The page uses HTML, CSS, JavaScript, JSON, and SVG; no external libraries are required.

## Data and sources

`data/skills.json` defines five skill routes, modes, stages, and transitions. `sources/manifest.json` lists the public text assets and their provenance. The manifest records source and displayed-file SHA-256 hashes. When a local absolute path is replaced with a label, `redaction` explains it; `extraction` describes excerpts taken from larger sources. English display translations include their original path and hash in the manifest.

Distinguish current skill instructions, templates, fixed prompt-builder excerpts, and saved sent requests. The saved pump requests are historical examples; the three GIF starter instructions were not sent. The card for a domain-to-new-environment procedure shows its unconfirmed status and contains no invented prompt.

Для каждого этапа есть краткие `promptHighlights` с важными условиями запроса или проверки. Генерация, исправления и обычный смысловой разбор используют `gpt-6.2-sol`. Одобренный пользователем запасной путь запускает `gpt-6.2-astra` только при фактическом исчерпании времени CPU-проверки базы или финальных правил в режиме 1, источника или распределения в режиме 2. Модельный `PASS` записывается как ограниченный допуск `LLM_PASS_SCOPED`: зависший CPU-поиск повторять не нужно, но остальные проверки той же группы должны выполниться. Сырой статус и причина CPU сохраняются отдельно; допуск не означает `CPU_PASS`. Последующие проверки и обычный смысловой разбор Sol выполняются. Существенный дефект с точным указанием места возвращается в тот же общий лимит из пяти ремонтов Sol; `UNKNOWN` оставляет процесс в ожидании только при недостающих или противоречивых важных данных. Обычный CPU `UNKNOWN`, неверные входы, отсутствующие зависимости и известные ошибки этим путём не проходят. Вкладка «Промпт» показывает точные английские инструкции без данных конкретного запуска. Во вкладке «Скилл» доступны текущие инструкции проекта: полная процедура, проверки требований, разбор таймаута и настройка движка. Показанные английские тексты — проектные редакции, а не неизменённые копии внешних оригиналов.

## Canvas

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

Проверки данных сверяют пять ID навыков, ASCII-ID этапов и рёбер, ссылки на исходники и их публичные хеши, пояснения этапов, выбор Sol для всех модельных этапов вне таймаутов, четыре ограниченных маршрута Astra, общий лимит в пять ремонтов и ссылку с главной страницы. Геометрическая проверка проверяет масштабирование и компактную раскладку из пяти колонок и трёх строк для 14 этапов режима 1; все 68 рёбер, включая 12 соединителей таймаут-разбора, обходят чужие карточки. Дополнительные проверки сверяют направления рёбер, раздельные точки подключения, отсутствие общих отрезков, промежутки между параллельными линиями, границы полотна и координаты отрисованных путей.
