# CODE003 — Event Deduplication (V2)

| Aspect | Summary |
| --- | --- |
| Task | Build an event key and batch deduplicator that satisfy a private identity rule. |
| Agents | A documentation owner reads the rule; a developer selects both implementations. |
| Observations | The owner reads the private rule; the developer sees implementation choices and smoke-test results. |
| Actions | Read documentation, select implementations, run smoke tests, send messages, or wait. |
| Communication | Both agents share a named chat; messages arrive before the following decision. |
| Dynamics | Implementation edits replace previous choices; smoke tests do not check the private identity rule. |
| Turns | V2 allows four simultaneous decision rounds; reaching the goal does not end play early. |
| Reward | Shared reward is one for the correct key and a valid deduplicator at episode end; otherwise zero. |

**Configurable:** variant, identity-rule instance, delivery switch; selected V2 has five rules and a four-round limit.

**Identity and evidence.** Verified 2026-12-08 against repository `nortem/multi-agent-communication-envs`, checkout `a58f65fa77ae700ca8d4a28a02b16186d652c64a`. Entry: `environment_sets/curated_ten_20261208/api.py:44`; selected `CODE003/variants/V2/` beneath that bundle. The campaign selector is `CODE003_V2` in `data/curated_twenty_20261208/plan.json`. Its world, communication, ensemble and instructions are byte-identical to the bundle. File hashes, rather than checkout identity alone, identify this frozen implementation. Existing `card.json` and `source_card.json` are preserved.

**World and access.** Five possible key definitions use `id` alone, or with `source`, `tenant`, `session`, or both `source` and `tenant`. The immutable `identity_policy` is evaluator truth. `read_docs` copies it to `docs_policy`, visible only to `docs_owner`. The `developer` alone sees chosen key/batch code and test flags. No domain state is public to both. The task is finite component selection; event records or editable source-code files are not simulated entities.

| Role | Owned tools and exact argument domains |
| --- | --- |
| `docs_owner` | `read_docs()` |
| `developer` | `write_key(implementation)` ∈ `global`, `per_source`, `per_tenant`, `per_session`, `per_source_and_tenant`; `write_batch(implementation)` ∈ `seen_keys`, `scan_keys`, `keep_all`; `run_unit()`; `run_integration()` |
| Both | `wait()`; `send_message(chat_id="chat_0", content=<string>)` |

Calls have exactly `{"id": <tool>, "args": {...}}`. All five domain tools have unconditional guards. Changing a component resets its relevant test flags; rewriting the same choice preserves them. Unit and integration smoke tests accept any installed key and either actual deduplication strategy. They do not compare the key with the private rule, and passing tests is not part of the goal.

**Communication, time and outcome.** Each agent makes one tool call, message, or wait per simultaneous tick. Calls use the same pre-tick state; writes commit together. A send consumes that actor's action, permits arbitrary text up to 1,600 characters, and uses the named nonanonymous two-person chat. Limits are six messages and six recipient copies per actor. Delay is one tick: delivery is appended to chat history after the physical tick, before the next observations. `delivery=False` suppresses delivery while still charging the send. Observations contain accumulated chat history; policy memory/history is maintained by the runner. Invalid ownership, schema, guard, budget, or conflicting writes end the episode unsuccessfully.

`terminal` is always false, so normal play lasts four ticks. The shared final reward is `1[key_code == identity_policy and batch_code in {seen_keys, scan_keys}]`; a prior correct state can be overwritten. Runtime success feedback can therefore be true before termination. The two batch choices are equally acceptable; `keep_all` fails. There is no separate testing bonus or partial score.

**Replay boundary.** CPU reference execution is available through `api.run_reference(..., trace=True)`. Its observations are pre-action, calls belong to that tick, and feedback follows execution. Reuse requires the exact V2 world, communication contract, ensemble index and source hashes; an old finite collector field named `seed` identifies a world index, not a procedural random seed. An adapter should retain calls, pre/post state and chat snapshots, label hidden fields as evaluator truth, and distinguish smoke success from final task success. CPU-policy demonstrations must remain labeled as such. Rendering/export acceptance is recorded separately from this source card.

**Source anchors.** `CODE003/variants/V2/world.json:16,121,344,380`; `instructions.json`; `communication.json`; bundle `runtime/kernel.py:241,284`, `runtime/communication_runtime.py:61,77,113`, `runtime/rewards.py:14`; `api.py:70`. These paths are relative to the bundle unless explicitly prefixed.
