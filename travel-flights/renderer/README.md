# Travel-flight CPU replay renderer

Standalone renderer for accepted r1 E039, E112 and E115 worlds from the `multi-agent-communication-envs` research repository, series `output/travel5_sol_a_20261206`. World hashes are explicitly checked in `render.py`; other world revisions are unsupported. This renderer visualizes observations and saved joint actions. It never imports the world engine, searches for policies or calls a model.

## Render another record

Python 3.10+ and Chromium are required. From this independently copied directory:

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m playwright install chromium
.venv/bin/python render.py \
  --input "../records/E112-r1-case01.json" \
  --output-dir "../renders/E112-available" \
  --formats gif
```

The output directory must be new and outside this package. `--formats html` prepares an offline player without encoding. `--formats gif,mp4` produces both formats. Multi-record JSON requires `--record EPISODE_ID`. `--browser-executable PATH` selects a compatible installed browser. The public catalogue provides primary and alternate normalized CPU records in `../records/`.

The generated directory contains `index.html`, a 1280×900 stage, all assets, source record, projected scene data, provenance manifest and requested media. Serve the directory with `python3 -m http.server 8765`; open `http://localhost:8765/`. Playback controls stay outside the exported scene. `window.episodeReplay` exposes `ready`, `durationMs`, `seek(ms)` and `loadEpisode(preparedData)`; it derives every frame from immutable observations. Repeated/backward seeks do not advance the environment.

## Evidence boundary

These are concrete CPU TEAM policy replays with ideal union of lawful observations before every ACT. No message exchange or model conversation was recorded. The unchanged original people/topology module receives an empty message list. Recorded private observations are shown as an owner-labelled observer view, not as evidence of selective delivery. Full hidden controller state is absent. E039's explicitly synthetic payment credential is omitted from scene data; this does not prove confidentiality of the underlying sharing protocol.

The native round order and simultaneous actions are retained. E112 refund settlement is automatic after authorization; reading the ledger does not trigger it. E115 saver places are distinct inventory; late-arrival losses affect the objective but are not charged to the payment balance. Units are EUR for E039/E112 and unspecified monetary units for E115. Interpolated object motion illustrates recorded transactions; it is not a new physics model.

`export_episode.py` is an unchanged copy of the project's canonical environment-independent encoder. `assets/communication-scene.js` is the unchanged approved outline-team renderer. Existing galleries and generated worlds are not modified. See [environment-card.md](environment-card.md) and [cards/](cards/) for the supported source configurations. Source identifiers there refer to the original research repository, not local runtime dependencies.
