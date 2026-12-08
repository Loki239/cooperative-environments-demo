# Ten recorded cooperative environments

Reusable SVG renderer for `curated-ten-native-v1` recordings. It shows original
joint actions, delivered messages, private observations and recorded outcomes.
It does not run an environment, call a model or generate a strategy.

## Install and render

Linux/Bash, Python 3.10+, FFmpeg and Playwright Chromium:

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m playwright install chromium
.venv/bin/python render.py --input /path/to/record.json --output /path/to/new-output --formats gif
```

Use `--formats html`, `mp4`, or `gif,mp4` for other outputs. Output must be empty.
Serve its directory with `python3 -m http.server 8765` and open `index.html`.
All fonts and assets are local. The clean renderer can be copied elsewhere;
its input and output can be outside the repository. No episode captions need
to be written manually. `export_episode.py` is the unchanged canonical exporter
from the pinned `envs_vis` skill package; its optional dependency fallback is
not needed when system FFmpeg is installed.

## Supported scope

Two to four actors in the selected finite native versions: CODE003/V2,
CODE006/base, E011/V3 (16 cameras), E049/V3, E075/V3, E107/V2 with final-response
gate, E118/V3, E119/V3, NG012/checkpoint. MAIL003 supports four event-driven
actors; the published example uses 256 address bits, minimum distance128 and
at most63 bit flips. See the individual `cards/<ID>/environment-card.md` files.
Unrelated JSON schemas and incomplete snapshots are rejected. This package
is not a universal renderer for arbitrary WorldSpec or Qwen log formats.

Every input contains the full native `before`, `after`, `observations`,
`next_observations`, `calls`, `sent`, `delivered`, `outcome` and provenance.
The saved record is copied without modification; interpretation is restricted
to presentation. The build manifest includes the input hash and asset hashes.
One JSON object is one record, so there is no implicit multi-record selector.

## Replay and fidelity

720×720 composition, bounded at720px in the browser. The browser contract is
`window.episodeReplay`: `durationMs`, `seek(t)`, `loadEpisode(data)`, `ready`.
Arbitrary and backward seeks reconstruct immutable snapshots. Interactive
controls, full messages and native JSON are outside the exported square.

Timing: intro2.4s; each joint tick2.4s with a discrete state switch at55%;
an additional1.8s delivery phase when deliveries were recorded; final2.4s
plus the encoder's1s hold. Actions in the same native tick stay simultaneous.
Short labels are translations; original strings remain in the record/details.

Private values are labeled by their owner. A delivered chat assertion is not
a verified fact. In MAIL003, delivery shows a closed envelope and awakening;
body and routing service fields become available only through the sender's
initial assignment or a successful recorded `read_mail`. Read information
persists in local history even after `last_result` changes. Background mail is
grey and never treated as chain completion. No hidden full route is drawn.

The selected examples are **CPU replays of stored local-history policies**,
not model rollouts. CODE006's first saved example has zero text messages;
the gallery uses the alternative with three actual messages. Neither is
evidence that a model can solve the task or that text is always necessary.
Coding scenes show finite implementation selections, not arbitrary source
code generation. E107 renders the experiment's patched final-response gate;
the older published environment had a different success condition.

## Verification

Evidence, generated media and native records belong outside this clean package
under `artifacts/curated-ten-20261208/`. The source and final review reports
identify their tested records and limits. DejaVu font license is bundled.
