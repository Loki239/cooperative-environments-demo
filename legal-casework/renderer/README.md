# Legal casework renderer

This package renders a 36-second, 1280×900 **author-scripted illustration** of the courier holiday-pay example. The source packet contains no executable environment, game transcript or model run. Interview groupings, messages, retrievals and the assembled dossier are authored for this scene. The player runs no policy inference or environment simulation.

The browser contract is window.episodeReplay: finite durationMs, deterministic seek(timeMs), ready, and loadEpisode(data). The accepted JSON format is legal-casework-authored-walkthrough/v1. It has three lawyer roles, six complete one-shot witness reports, explicit actor assignments for source retrieval, LAW and CASE cards with source IDs/pinpoints, authored events, and an unresolved final note. prepare.py and the browser loader both validate the schema.

## Build the supplied example

From this directory in the project checkout:

```bash
python3 build_example.py --source-dir ../../output/legal_casework_20261207/courier_example_v1 --output ../../artifacts/legal-casework/runs/courier-demo/authored_walkthrough.input.json
python3 prepare.py --input ../../artifacts/legal-casework/runs/courier-demo/authored_walkthrough.input.json --output-dir ../../artifacts/legal-casework/runs/courier-demo/player
```

In the publication package, build the snapshot from the sibling example directory instead:

```bash
python3 build_example.py --source-dir ../example --output ../authored_walkthrough.input.json
python3 prepare.py --input ../authored_walkthrough.input.json --output-dir ../player
```

build_example.py preserves full statements and selected legal text, records source-file SHA-256 values, and keeps the authored timeline distinct from source evidence. It does not write into the source packet.

## Prepare and export another compatible input

From this package directory, with walkthrough.en.json in a sibling player/ directory:

```bash
python3 prepare.py --input ../player/walkthrough.en.json --output-dir ../run-02/player
python3 export_episode.py --html ../run-02/player/index.html --output ../run-02/episode.gif --fps 20 --width 1280 --height 900 --hold-final 1
```

This renderer accepts the authored legal-casework format only: one fixed 36,000 ms timeline, three lawyers, six one-shot reports, and the documented LAW/CASE sources. It rejects game logs and incompatible schemas. --overwrite replaces only generated files with matching names in the chosen output directory.

## Dependencies

Install the declared dependencies and a browser once:

```bash
python3 -m pip install -r requirements.txt
python3 -m playwright install chromium
```

The bundled export_episode.py is an unchanged copy of the shared project exporter. Export the supplied demonstration from this directory with:

```bash
python3 export_episode.py --html ../../artifacts/legal-casework/runs/courier-demo/player/index.html --output ../../artifacts/legal-casework/runs/courier-demo/courier-example.gif --fps 20 --width 1280 --height 900 --hold-final 1
```

## Presentation and evidence limits

- The on-frame Russian marker is **«Сценарный пример»**; the persistent footer is **«По подготовленному примеру; не запись игры»**.
- Each complete report becomes available in expandable source details only after its scripted interview event. The SVG reveals only short fact summaries.
- A→C and B→C are explicit authored sharing events. They are not sourced from a message log or evidence of actual delivery.
- A retrieves Pimlico and the IWGB/Deliveroo comparison; B retrieves Uber; C retrieves LAW_WTR2, LAW_WTR13, LAW_WTR13A and LAW_WTR16. The IWGB/Deliveroo file is marked as a different legal question.
- The final dossier is conditional. Worker status, payment amount and any court result remain unresolved.
- The source packet contains no second compatible real trajectory. A second authored-input fixture can check loader reuse, but does not establish a second real episode.

## Package contents

- environment-card.md — verified source limits and domain contract.
- build_example.py — source-packet to authored-snapshot builder.
- prepare.py, player.html, player.css, player.js — validation and deterministic browser renderer.
- export_episode.py — unchanged canonical shared exporter.
- requirements.txt — browser and encoder dependencies.


To view a prepared page interactively, serve its directory with `python3 -m http.server 8000 --directory ../player` and open `http://localhost:8000/`. On the published site, the complete source packet is also available in `../example/`.
