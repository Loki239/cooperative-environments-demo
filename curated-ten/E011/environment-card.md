# E011 — Surveillance Feed Transfer (V3)

| Aspect | Summary |
| --- | --- |
| Task | Send the camera identified by the observer to the control room. |
| Agents | An observer identifies the camera; an operator controls feed transfer. |
| Observations | Only the observer sees the target camera; only the operator sees transfer outcome flags. |
| Actions | The operator transfers a feed; either participant can message or wait. |
| Communication | A named two-person chat delivers messages before the next decision. |
| Dynamics | The first transfer is final; there is no correction attempt. |
| Turns | V3 provides two simultaneous rounds and sixteen camera choices. |
| Reward | Shared reward is one for transferring the observed camera to the control room; otherwise zero. |

**Configurable:** camera-menu variant, target-camera instance, delivery switch; selected V3 has sixteen cameras and a two-round limit.

**Identity and evidence.** Verified 2026-12-08 in `nortem/multi-agent-communication-envs`, checkout `a58f65fa77ae700ca8d4a28a02b16186d652c64a`. Entry `environment_sets/curated_ten_20261208/api.py:44` selects `E011/variants/V3/` beneath that bundle. Campaign selector `E011_V3` in `data/curated_twenty_20261208/plan.json` has byte-identical world, communication, ensemble and instructions. Bundle manifest hashes pin the inspected files. Existing JSON cards are preserved.

**World and roles.** The finite world contains camera identifiers `camera_01` through `camera_16` and destination `control_room`; it does not simulate video pixels or camera motion. The immutable `observed_camera` is visible to `observer` immediately. That actor has no physical transfer tool. `operator` sees only its initially false `transfer_finished` and `transfer_correct` flags. No physical state field is shared between them. The instance selects exactly one target; there are no later stochastic events.

| Role | Owned tools and exact argument domains |
| --- | --- |
| `observer` | `wait()`; `send_message(chat_id="chat_0", content=<string>)` |
| `operator` | `transfer_surveillance(camera=<camera_01…camera_16>, destination="control_room")`; `wait()`; the same chat tool |

Calls are exactly `{"id": <tool>, "args": {...}}`. The transfer is legal while unfinished and sets both terminal flags. A syntactically valid wrong camera executes and loses; an invalid camera/destination, schema, role or communication-budget violation also ends play unsuccessfully. Tool menus are static, so they do not reveal the correct choice.

**Delivery and timing.** Both agents decide from the same pre-tick state. One physical tool, message or wait is allowed per agent per tick. Sends use arbitrary text up to 1,600 characters, with at most three messages and three recipient copies per actor. Posts reach the nonanonymous shared chat after the physical tick; delay one makes them visible before the following decisions. A transfer made concurrently with a newly sent message cannot use that message. With `delivery=False`, the send still consumes the action and budget but no post enters chat history. The runner retains local histories; the environment supplies cumulative chat history and current private state.

**Outcome.** The first transfer ends the episode immediately after that joint transition. Shared reward is `1[transfer_finished and transfer_correct]`, with correctness requiring the selected camera to equal `observed_camera` and destination to equal `control_room`. Exhausting two rounds without a transfer scores zero. A completed correct transfer has no extra latency bonus or graded score. Other family variants have four cameras/four rounds (V1) or twelve cameras/three rounds (V2); this card's replay scope is V3.

**Replay boundary.** `api.run_reference(..., trace=True)` runs a CPU local-history witness. Observations precede their recorded calls; result feedback follows the transition. A reusable adapter must require the exact V3 ensemble index and compatible hashes, preserve delivered chat history, and show camera identity as observer-private information. A camera wall and routing line are schematic objects, not a claim that visual footage was recorded. Do not equate an uttered camera number with hidden belief or delivery before its history entry. CPU-policy animations must say CPU demonstration; rendering/export validation belongs in run evidence.

**Source anchors.** `E011/variants/V3/world.json:16,65,126,153`; `instructions.json`; `communication.json`; bundle `runtime/kernel.py:241,284`, `runtime/communication_runtime.py:61,77,113`, `runtime/rewards.py:14`; `api.py:70`. Unprefixed paths are relative to the bundle.
