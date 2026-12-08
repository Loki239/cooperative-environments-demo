# E075 — An Authorized Grocery Substitute (V3)

| Aspect | Summary |
| --- | --- |
| Task | Purchase the original product or an authorized suitable substitute within budget. |
| Agents | A buyer shops and checks out; a customer owns private requirements and substitution permission. |
| Observations | The customer sees the required category; the buyer learns stock and prices after visiting the shop. |
| Actions | Visit, authorize, select or remove a product, check out, message, or wait. |
| Communication | A named chat shares requirements, shop information, and authorization announcements after one round. |
| Dynamics | A shop visit reveals stock and a price condition; checkout makes the purchase final. |
| Turns | V3 allows eight simultaneous rounds and offers the original plus six substitutes. |
| Reward | Shared reward is one for an affordable original or a suitable, explicitly authorized substitute at checkout. |

**Configurable:** substitute-menu variant, category/stock/price instance, delivery switch; selected V3 has eight instances, budget four, and eight rounds.

**Identity and evidence.** Verified 2026-12-08 in `nortem/multi-agent-communication-envs`, checkout `a58f65fa77ae700ca8d4a28a02b16186d652c64a`. Bundle entry: `environment_sets/curated_ten_20261208/api.py:44`; selected rules: `E075/variants/V3/`. Campaign `E075_V3` in `data/curated_twenty_20261208/plan.json` retains byte-identical world, communication and ensemble; its `instructions.json` corrects the older original-first wording. Exact file hashes identify the source; existing JSON cards remain untouched.

**World and access.** The `customer` alone sees category `dairy_free` or `nut_free`, and the current `replacement_authorization`. The `buyer` alone sees budget, visit status, stock reading, quote condition, basket and spending. Both see `checked_out`. Actual shop stock and quote are initially evaluator-only constants. Before `visit_shop`, displayed stock/quote values are initialization placeholders, not actual shop findings. The visit reveals the fixed instance values; there is no restocking or later price change. Categories are finite task labels, not a general nutritional model.

| Product | Required category | Price under quote 3 / quote 4 |
| --- | --- | --- |
| Original | Accepted without substitute authorization | 2 / 2 |
| Rice / yogurt | `dairy_free` / `nut_free` | 3 / 4 each |
| Oat drink | `dairy_free` | 4 / 6 |
| Cottage cheese | `nut_free` | 6 / 4 |
| Coconut yogurt | `dairy_free` | 2 / 5 |
| Kefir | `nut_free` | 5 / 2 |

**Tools.** Calls are exactly `{"id": <tool>, "args": {...}}`. Customer owns `authorize_replacement(item)` with `none` or any of the six substitute IDs. Buyer owns `visit_shop()`, `select_pack(item)` with `original`, `rice`, `yogurt`, `oat_drink`, `cottage_cheese`, `coconut_yogurt`, `kefir`, plus `remove_pack()` and `checkout()`. Both own `wait()` and `send_message(chat_id="chat_0", content=<string>)`. Visiting is one-shot. Selection requires a prior visit, affordable price and, for the original, available stock; it replaces the basket. Authorization can be revised before checkout and is a state-changing tool, not merely a chat statement. Selection does not require the private category or authorization to match: these determine final reward. Checkout requires a visited shop and nonempty affordable basket.

**Communication and clock.** Each actor chooses one call per joint tick from pre-tick observations. Effects commit together; messages arrive afterward, before the next decisions. Each actor may send eight nonanonymous messages/eight recipient copies, up to 1,600 characters each. Text is unrestricted. A send consumes a turn; `delivery=False` still charges it but suppresses its delivery. Chat histories accumulate; own-action memory is runner-managed. Invalid calls, failed guards or conflicting writes terminate unsuccessfully. Authorization and checkout can occur together because they write different fields and reward sees the resulting state.

**Outcome and documented disagreement.** Checkout ends play. Shared reward is one exactly when checkout occurred, spending is within four, and either the basket holds the available original or it holds a category-matching substitute equal to the customer's authorization. A substitute remains acceptable when the original is available: original preference in the older bundle instructions is not enforced or separately penalized. Timeout, invalid action, wrong category or missing/mismatched authorization scores zero; there is no savings bonus.

**Replay boundary.** CPU witness traces are available from `api.run_reference(..., trace=True)`. Reuse requires the exact V3 instance index and implementation hashes. Preserve pre/post state, messages and permission changes; distinguish permission in private state from the customer's announcement. Do not show actual stock before the visit as buyer knowledge. A basket, shelf and permission token suffice for a schematic scene; render unsupported nutritional or inventory detail as absent. CPU demonstrations and renderer acceptance remain separate from model performance claims.

**Source anchors.** Bundle `E075/variants/V3/world.json:16,151,185,214,616,661,976`; `communication.json`; campaign `data/curated_twenty_20261208/cases/E075_V3/instructions.json`; bundle `runtime/kernel.py:241,284`, `runtime/communication_runtime.py:61,77,113`, `runtime/rewards.py:14`.
