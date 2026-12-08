# Barton/Gibson courtroom replay

A deterministic 1280 × 900 SVG animation of a saved **author-scripted** legal worked example. Four cooperative roles share one dossier score: prosecutor A, legal researcher B, accounts witness C, and trust-records witness D. The courtroom is a visual setting. No judge model, opposing team, historical trial recording, or model gameplay is implied.

The adapter accepts saved `AUTHOR_SCRIPTED_NOT_MODEL_EPISODE` traces for the fixed `BARTON_GIBSON_V1` packet. It calls that packet's trusted `verify_example.py` and carries its result into the replay; the browser does not invent a legal score. Use a trusted source bundle because its Python verifier is executed during preparation. This is a replay utility, not a model-game runner or sandbox for untrusted Python.

## Prepare a replay

Python 3.10+ is required. From this renderer directory, with the supplied example unpacked into the sibling `example/` directory:

```bash
python3 prepare.py \
  --source-dir ../example \
  --input ../example/evaluator/walkthrough.en.json \
  --output-dir ../run-main/player
python3 -m http.server 8000 --directory ../run-main/player
```

Open `http://localhost:8000/`. In the project checkout, use `../../output/legal_criminal_concept_20261208/barton_gibson_example_v1` as the source directory instead. Output must be outside this renderer package. `--overwrite` permits replacing generated files with matching names in the chosen output directory.

The prepared page embeds its normalized record and uses local JavaScript/CSS only. It also retains the original trace, source hashes and the exact CPU verification result. Animation times and short Russian captions are presentation annotations; original English messages remain available in the expandable details. Messages deliver their referenced records when the corresponding serialized action completes.

A second saved trace can be prepared without editing the renderer:

```bash
python3 prepare.py \
  --source-dir ../example \
  --input ../example/evaluator/initial_dump_trace.en.json \
  --output-dir ../run-initial-dump/player
```

The main trace contains 14 actions; the full-initial-disclosure trace contains five. Both concern the same packet. They are reuse checks, not independent research cases or model runs. Unsupported source IDs, statuses and malformed or rejected traces are not compatible inputs.

## Export GIF

Install the browser/encoder dependencies once:

```bash
python3 -m pip install -r requirements.txt
python3 -m playwright install chromium
python3 export_episode.py \
  --html ../run-main/player/index.html \
  --output ../run-main/episode.gif \
  --fps 20 --width 1280 --height 900 --hold-final 1
```

`export_episode.py` is an unchanged copy of the project's shared exporter. Optional `--browser-executable` and `--ffmpeg` select existing binaries; see `--help`. Export mode hides controls. The browser contract is `window.episodeReplay`: `durationMs`, deterministic `seek(timeMs)`, `ready`, and `loadEpisode(data)` for normalized replay records produced by this adapter. Forward, backward, repeated and final-time seeks use the same scene logic as export.

## Interpretation

The allegation of deliberate inflation and the owner's competing account remain distinct. Demand, earlier claim, and settlement amounts are not presented as the true debt or proved loss. Missing originals and unquantified debt are limitations of the reduced exercise packet, not assertions about what existed in the full proceedings.

The CPU label refers to nine finite authored dossier checks, not guilt, legal sufficiency, or semantic assessment of arbitrary prose. Full initial disclosure also passes; the benefit of repeated questioning has not been measured. No policy inference occurs during preparation, playback or export.

## Contents

- `environment-card.md`: source mechanics, roles and limitations.
- `prepare.py`: explicit source/trace adapter and canonical CPU verification.
- `player.template.html`, `player.js`, `player.css`: portable browser player.
- `export_episode.py`, `requirements.txt`: shared exporter and dependencies.

Generated records, media, test scripts and review evidence are kept outside the clean renderer package.
