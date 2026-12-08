# CODE006 — Polynomial Components (base)

| Aspect | Summary |
| --- | --- |
| Task | Assemble polynomial multiplication and serialization components that pass the private release specification. |
| Agents | One developer owns convolution; the other owns serialization and the release check. |
| Observations | The convolution owner reads output order; the serialization owner reads the arithmetic modulus. |
| Actions | Read specifications, commit components, run optional smoke tests, check the release, message, or wait. |
| Communication | A named chat can carry either private specification; messages arrive before the following decision. |
| Dynamics | Each component can be committed once; the release check computes three outputs. |
| Turns | The selected base configuration allows six simultaneous rounds; the first release check ends play. |
| Reward | Shared reward is one exactly when all three release outputs match the private specification. |

**Configurable:** modulus/order instance and delivery switch; selected `base` has four instances and a six-round limit.

**Identity and evidence.** Verified 2026-12-08 in `nortem/multi-agent-communication-envs`, checkout `a58f65fa77ae700ca8d4a28a02b16186d652c64a`. Entry: `environment_sets/curated_ten_20261208/api.py:44`; rules: `CODE006/variants/base/` beneath that bundle. Campaign selector `CODE006_base` in `data/curated_twenty_20261208/plan.json` uses byte-identical world, communication, ensemble and instructions. The bundle manifest supplies exact file hashes. Existing source cards remain unchanged.

**World and private information.** The private specification combines modulus five or seven with ascending or descending coefficient order. Access is deliberately crossed: `format_owner` reads `modulus_spec`, while `convolution_owner` reads `order_spec`. Each role owns only its corresponding component and local smoke result. Both see component-ready flags, the three serialized release outputs, and release status. The actual committed modulus/order and immutable target values are not observation fields; a policy can remember its own chosen arguments. This is selection from finite implementations, not arbitrary programming.

| Role | Owned tools and exact argument domains |
| --- | --- |
| `convolution_owner` | `read_order_spec()`; `commit_convolution(modulus)` ∈ `mod5`, `mod7`; `smoke_convolution()` |
| `format_owner` | `read_modulus_spec()`; `commit_serializer(order)` ∈ `ascending`, `descending`; `smoke_serializer()`; `check_release()` |
| Both | `wait()`; `send_message(chat_id="chat_0", content=<string>)` |

Each call is exactly `{"id": <tool>, "args": {...}}`. Reads and commits are each one-shot. Smoke tests require their component to be committed and cannot be repeated after passing; they merely set a local pass flag. `check_release` requires both ready flags from the start of the tick, so it cannot accompany the last missing commit. Smoke tests are optional. No action can repair a committed component.

**Communication and time.** Both roles choose from their pre-tick observations. Physical effects commit together, then chat posts are delivered; the next decision sees them. A message consumes one action, is nonanonymous, and permits arbitrary text up to 1,600 characters. Each role has six messages/six recipient copies. `delivery=False` suppresses posts but still consumes budget. Chat history accumulates; own-action memory is supplied by the runner. Invalid calls, failed guards or conflicting writes cause unsuccessful termination. Six ticks are available, or fewer if the release is checked.

**Scoring.** `check_release` computes three fixtures: `[1,2] × [3,2]`, `[5,10] × [1]`, and `[7,14] × [1]`, reducing coefficients modulo the committed modulus and serializing in the committed order. Trailing zero coefficients are removed before serialization. Reward is `1[release_checked and release_passed]`; release passes only if all three strings match the private target outputs. Any release check ends play, even if it fails. Timeout without checking scores zero. The optional smoke flags do not affect reward. The reference runner independently checks these finite outputs against `component_execution.py`.

**Replay boundary and limitations.** `api.run_reference(..., trace=True)` supplies CPU witness observations/calls/results. Replay requires the exact base instance index and frozen implementation; preserve pre/post state and chat delivery, and label target/commit values outside local observations as evaluator truth. Show component commits as chosen values, not inferred beliefs. Shared readiness timing and absence of chat posts can also distinguish local histories; do not assume every successful episode exchanges text. Historical source-card role descriptions disagree with actual crossed access; the corrected `card.json` and this card follow execution. Historical no-delivery bounds are not new model results or a universal communication theorem. CPU demonstrations need a persistent CPU marker; renderer acceptance belongs in run evidence.

**Source anchors.** `CODE006/variants/base/world.json:16,190,252,386,711,723`; `communication.json`; `CODE006/component_execution.py:4`; bundle `runtime/kernel.py:241,284`, `runtime/communication_runtime.py:61,77,113`, `runtime/rewards.py:14`; `api.py:70`. Unprefixed paths are relative to the bundle.
