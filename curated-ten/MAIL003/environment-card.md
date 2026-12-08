# MAIL003 — Corrupted-Address Email Relay (L256)

| Aspect | Summary |
| --- | --- |
| Task | Relay the exact assignment through the prescribed chain and obtain the final recipient's exact acknowledgment. |
| Agents | A sender, two intermediaries, and a final recipient each control a private mailbox. |
| Observations | Each agent sees its contacts and mail headers; reading delivered mail reveals its body and next-hop hint. |
| Actions | List contacts or mail, read delivered mail, send an email, acknowledge, or sleep. |
| Communication | Only addressed emails communicate; delivery wakes recipients, including for background mail. |
| Dynamics | Address hints contain bounded bit flips; an incorrect next recipient immediately fails the episode. |
| Turns | Only awake agents act, in actor order; empty ticks advance delivery. The selected horizon is twenty-four ticks. |
| Reward | Everyone receives one only for an exact final acknowledgment after the complete valid route; otherwise zero. |

**Configurable:** agent count, seed, address length/separation/noise, contacts, delays, background traffic, horizon and send/body limits; selected L256 uses four agents.

**Identity and evidence.** Verified 2026-12-08 in `nortem/multi-agent-communication-envs`, checkout `a58f65fa77ae700ca8d4a28a02b16186d652c64a`. Entry `environment_sets/curated_ten_20261208/api.py:44` constructs `MAIL003/environment.py`, snapshot format `python-mail-event-v2`. Selector `MAIL003_L256` in `data/curated_twenty_20261208/plan.json` pins that environment SHA256 to `63d730da032213e1bb976003b95e46204c8ba2da91ec11651c68853445a63df5`. The required `MAIL003/protocol_amendment.md` supersedes older full-participation/error-tolerant descriptions. Original `card.json` and `source_card.json` remain preserved.

**World, roles and information.** Reset deterministically generates virtual `@relay.test` addresses, contacts, noisy address hints, assignment text, intermediary order and background arrival times from the seed. `actor_0` is sender; `actor_3` is recipient; actors 1 and 2 have a seed-selected order. Background contacts are automatic mailboxes, not extra model agents. Only the sender starts awake and sees the complete initial assignment. Every observation exposes that actor's exact contacts and delivered headers; `read_mail` exposes a selected delivered message's body and service fields. Chain mail contains `task_id`, `route_complete`, and, until the end, `next_address_hint`. Other agents do not initially know the assignment or complete route. Hidden `route`, `chain`, `intact`, original body, queue and correctness state are evaluator truth. The environment returns the latest tool result; the runner supplies persistent local history.

**Selected parameters.** L256 sets 256 address bits, minimum contact distance 128, at most 63 flipped hint bits, and 16 contacts per actor. Defaults supply four agents, horizon 24, delivery delay one, background-reply delay two, one ambient email per actor, eight sends per actor, and body cap 512 characters. Generic generation permits 3–5 agents and validates ranges plus `2 * max_bit_flips < d_min`; not every valid numeric combination is constructible. This card's replay scope is the selected four-agent L256 configuration. Only the address hint is corrupted; transport never repairs an address or modifies a body. Nearest-contact decoding is a policy operation, not a tool effect.

| Tool | Required string arguments |
| --- | --- |
| `list_contacts`, `list_mail`, `wait` | None |
| `read_mail` | `mail_id` |
| `send_email` | `to`, `subject`, `body`, `parent_id` |
| `acknowledge` | `mail_id`, `body` |

Calls are exactly `{"name": <tool>, "arguments": {...}}`, with no additional keys. String caps in L256 are address 267, subject 256, body 512 and IDs 64 characters. A send must name an exact contact and a parent already delivered to its sender. The well-formed destination check runs first: any address other than that actor's required next recipient immediately terminates the whole episode with zero, including unknown addresses and any send by the final recipient. Other invalid calls consume a tick and keep the actor awake. A correct address with the wrong parent/body does not automatically repair the chain. Successful acknowledgment of route-complete mail can still score zero if the body was altered.

**Event scheduler and delivery.** This is not the finite `joint_tool_tick` dispatcher. Only currently awake agents participate; they all observe the start-of-tick state, then accepted calls execute in `actor_0…actor_3` order. The production runner collects only the prefix through a terminal send/acknowledgment, so later agents are neither queried nor executed. Read/list operations and ordinary errors leave an actor awake. Wait, successful send, or accepted acknowledgment puts it to sleep until a delivery wakes it. Missing active calls mean wait; sleeping actors make no calls. Even a tick with no active actor advances CPU time and queued delivery.

After calls, the tick increments; delivery then runs unless a wrong address or successful completion already ended play. Due messages are ordered by due tick and mail ID. `created_at` is the pre-increment creation tick; `delivered_at` is the actual post-action delivery tick, with the initial assignment delivered at zero. A queued send is not yet a delivered mail. Background arrivals also wake agents and do not establish task success. Generic automatic-reply code exists, but sends to background addresses are fatal under this protocol. `delivery=False` leaves queued mail undelivered.

**Outcome.** All agents receive one only when the final actor acknowledges a delivered, intact, route-complete message using the exact original body. Success, wrong recipient, or horizon 24 ends play. A wrong body is not immediately terminal merely because it was acknowledged. No per-hop credit is awarded. Local decoding certificates establish a unique destination from visible contacts/hint; they do not prove a global optimal policy or model success.

**Replay boundary.** Reuse the exact seed, full config, delivery flag and environment hash, or a validated native snapshot. `Environment.from_snapshot` reconstructs and checks the recorded history. Production records store per-tick `decisions`, observations, executed calls, result hashes, pending decisions and final snapshot hash; `complete=False` is unfinished. `started`/`finished` are wall-clock times, `seconds` is model-call duration, and native `tick` drives delivery. Derive sent/queued/delivered/read/sleep/awake events from native state; never fill sleeping slots with fictional decisions. Preserve full bodies and addresses outside a compact scene; short address labels are display aliases, not actual tool arguments. CPU reference demonstrations require an explicit CPU marker.

**Source anchors.** Bundle `MAIL003/environment.py:6,12,19,138,229,249,271,293,360,384,390,420`; `MAIL003/reference.py:4`; `MAIL003/decoding.py:4`; `MAIL003/protocol_amendment.md`; production `data/mail003_event_complete300_20261207/frozen/run.py:170,182,192,263`. No network mail is sent.
