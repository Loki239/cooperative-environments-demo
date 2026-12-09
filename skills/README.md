# Карта скиллов

Интерфейс карты, названия этапов и пояснения — на русском. Тексты скиллов, промпты и инструкции — на английском.

Open `index.html` through a local HTTP server or GitHub Pages. The page uses HTML, CSS, JavaScript, JSON, and SVG; no external libraries are required.

## Data and sources

`data/skills.json` defines five skill routes, modes, stages, and transitions. `sources/manifest.json` lists the public text assets and their provenance. The manifest records source and displayed-file SHA-256 hashes. When a local absolute path is replaced with a label, `redaction` explains it; `extraction` describes excerpts taken from larger sources. English display translations include their original path and hash in the manifest.

Distinguish current skill instructions, templates, fixed prompt-builder excerpts, and saved sent requests. The saved pump requests are historical examples; the three GIF starter instructions were not sent. The card for a domain-to-new-environment procedure shows its unconfirmed status and contains no invented prompt.

Every stage has `promptHighlights` with concise notes about its request or programmatic requirements. The current Environment generator project skill uses `gpt-6.2-sol` for every model stage and semantic review, with up to five repairs shared across the full generation chain. Semantic review happens in the current context without an additional generation response. The Prompt tab shows English request-builder excerpts without run-specific data. The Skill tab provides the current project-maintained skill instructions, including the full procedure, subject checks, and runtime setup. English source displays are translations, not unchanged upstream copies.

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

The data checks cover the five skill IDs, ASCII stage and edge IDs, source-asset references, public-copy hashes, stage highlight coverage, the Sol selection, and the link from the home page. Geometry checks cover fitting, zoom anchors and limits, compact layout, and routing all 56 edges clear of unrelated cards. Additional checks cover edge identity and direction, separated ports, missing shared segments, spacing between parallel routes, canvas bounds, and rendered path points.
