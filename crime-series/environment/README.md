# A Series or a Coincidence?

This package models a cooperative archive task over six incident files from three criminal trials. Four incident files concern the Stephen Port trial; the other two are separate cases. The source corpus explains the records and their limits.

The roles share one team reward. A leads and submits a conclusion; B opens the archive index; C and D open separate fact packets. Team members can send messages in a shared chat. The environment models a historical source index, not a new verdict or a legal joinder decision.

## Run

Requires Python 3.12 or later and the standard library only. From the directory containing this `environment/` folder, run:

```bash
python3 -m environment.replay
```

Smoke-checked with Python 3.12.2 and 3.13.7.

The command replays the saved observation-history policy on C1-C6, then checks that early submission is legal and loses and that same-tick submission plus archive inspection is rejected. The supported runtime is the CPU `ChatWorld` API; the optional model adapter is outside this package. The CLI makes no model or network calls.

## Python API

```python
from environment import create_environment

env = create_environment("C1")  # accepted IDs: C1 through C6
view = env.observe("A")
schema = env.tool_schema("A")
result = env.step_joint({
    "A": {"id": "wait", "args": {}},
    "B": {"id": "wait", "args": {}},
    "C": {"id": "wait", "args": {}},
    "D": {"id": "wait", "args": {}},
})
team_reward = env.reward()
```

`create_environment(case_id)` returns the vendored native `ChatWorld`. Each joint step supplies exactly one action for each role; communication follows the included tool-chat contract.

The controller chooses `case_id` and calls the environment methods. Give an agent only its `observe(actor)` view, `tool_schema(actor)`, and its own interaction history. Keep `world.json`, `ensemble.json`, `local_policy.json`, and environment internals with the controller; they are not agent context.

## Evidence and scope

The historical CPU certificate and subject reports are copied under `evidence/`. They cover the six listed cases with uniform weights, a six-tick horizon, and the declared tool-chat protocol. The package replay reproduces the saved local policy; it is not LLM gameplay. The certificate does not establish that each role is individually necessary or that the result transfers to new cases.

The original generator chain remains `STOPPED_REPAIR_LIMIT` at 6/6 repairs. One separate, explicitly authorized manual revision was accepted after scoped CPU and subject checks. No generated answer is presented as a successful original generation. `public_provenance.json` is a derived public record; original report files with personal host paths remain unchanged in the source checkout and are identified there by relative path and SHA-256.

The four vendored runtime files are from `nortem/multi-agent-communication-envs` at the commit in `NOTICE`. The historical Z3 finite-string patch is included only as provenance; the portable replay does not import it.
