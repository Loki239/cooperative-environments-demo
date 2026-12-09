# Packaged BFCL tasks

This folder vendors the native runtime closure for `BTS001`, `BTS003`,
`LBG003`, `LBG104` and `LBG107`. It uses Python 3.12+ and the standard
library. `evidence/bfcl_source_manifest.json` lists the exact copied files,
their source paths and SHA-256 hashes. The six-task historical full-check
artifact is referenced by hash; only the selected five task rows are packaged.

```python
from bfcl import make_runtime, replay_task, verify_all

game = make_runtime("LBG104", world_index=0, mode="full")
while not game.done:
    role = game.active_role
    observation = game.observe(role)
    legal_actions = game.legal_actions()
    game.step(legal_actions[0])  # replace with the agent's selected legal action
won = game.success()
```

`make_runtime` returns the bundled native `Runtime`, without a new wrapper.
It accepts modes `full`, `no_delivery` and `initial_only`. In `no_delivery`,
the runtime disables structured sends; native backend calls such as
`MessageAPI.send_message` remain available in the legal action menu.

`replay_task(task_id)` returns controller-side native replay records for one
task. `verify_all(record_dir=...)` freshly replays the saved common local full
policy across all 32 listed worlds and reports per-task results. It reuses the
saved exact no-delivery certificates; it does not rerun their searches. If a
record directory is supplied, the per-task JSON files contain internal world,
decision and backend-event details and are controller-only, not player packets.

The saved full-policy results are scoped to these finite world sets and native
menus. The no-delivery results are the exact finite-search certificates named
in their provenance; they do not establish unrestricted API-planning results
or model-gameplay success.
