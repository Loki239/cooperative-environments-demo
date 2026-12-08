# E118 — Fund an account from a private quote

| Aspect | Summary |
| --- | --- |
| Task | Fund an account with exactly the current quote for a fixed asset. |
| Agents | QuoteOwner retrieves the quote; FundingOwner controls the deposit. |
| Observations | QuoteOwner alone sees the quote result; both roles see the funded amount. |
| Actions | Retrieve the asset quote, communicate its value, and make one deposit. |
| Communication | One named pair chat transfers the privately retrieved quote. |
| Dynamics | The quote is fixed; the first deposit irreversibly ends play. |
| Turns | Selected V3: at most four simultaneous decision ticks. |
| Reward | One point requires retrieving the current quote and funding exactly that amount. |

**Configurable:** Ensemble index and delivery; selected V3 has seven quotes, 1–7, and four ticks. Legal deposit amounts remain 1–10.

**World and access.** `FIXED_SHARE` is a symbolic asset, not a changing market. The hidden `current_quote` is fixed for the episode and is not initially visible to either role. QuoteOwner sees the asset identifier and a `quote_result` initially 0 (unread). FundingOwner cannot retrieve or observe that result directly. Both observe `funded_amount`, initially 0. The private quote value must be conveyed to support an informed deposit; one correct guess is not proof of communication necessity.

**Tools.** QuoteOwner owns `get_quote(share=FIXED_SHARE)`, which copies the hidden quote into its private result while no deposit exists. FundingOwner owns `fund_account(amount=1..10)`, legal only while funded amount is 0. Retrieving can be repeated before funding. Funding is not guarded by having read the quote or choosing its exact value: an incorrect amount is a legal, terminal failure. A quote retrieval and a matching deposit in the same joint tick can satisfy the goal, but FundingOwner cannot learn the newly retrieved result within that tick.

**Channels and outcome.** Both roles share named `chat_0`, with four messages/four recipient copies per actor. The first deposit ends the episode, even if wrong. Shared reward is 1 only when `quote_result == current_quote` and `funded_amount == current_quote`, and no runtime failure occurred; otherwise 0. Matching the amount without retrieving the quote is insufficient. No deposit by the four-tick horizon also scores 0. There are no price fluctuations, purchases or portfolio rewards.

**Calls, timing and delivery.** Every actor submits one `{"id":"tool_name","args":{...}}` call per tick: an owned tool, `wait`, or `send_message(chat_id, content)`. Exact schema keys/domains apply; menus show ownership, not satisfied guards. All actions read the pre-tick state and commit together. Invalid calls, false guards, conflicting writes or invariant violations terminate with reward 0 and no commit. Accepted ticks increment `round`; waiting and sending consume a tick.

Messages are named free text (at most 1,600 characters), not verified domain facts. Channel members share delivered history. Delay 1 means a send at round *r* appears after commit at chat `tick=r+1`, usable next decision. Simultaneous messages form one batch; stored order is not causal order. A failed joint tick delivers none of its proposed sends. `delivery=False` suppresses delivery but charges accepted sends. Each role's policy retains only its own observations/calls and accessible chats, not observer snapshots or others' private histories.

**Configuration evidence.** `environment_sets/curated_ten_20261208/E118/variants/V3/{world,communication,ensemble,instructions}.json`; variant context in `E118/README.md`. The equivalent selected frozen case is `data/curated_twenty_20261208/frozen/repo/data/curated_twenty_20261208/cases/E118_V3`. A real success replay reproduced quote 6, its delivered message, and exact funding at the fourth successful tick.

**Replay boundary.** Preserve exact rules, contract, ensemble index and input hash. Native records contain pre-action `observations`/`calls`, post-action `feedback`/observer-only `controller_state_after`; `trace.tick` is the pre-action round and `seed` is the ensemble index. A rejected action does not advance the round. `api.run_reference(trace=True)` instead returns observations/calls/result without hidden snapshots or an explicit step tick. Its CPU policy is not a model score. An adapter must verify deterministic replay, distinguish attempted sends from delivered batches, and keep hidden truth separate from agent knowledge. Missing data stays unknown; incompatible rules must be rejected. Records/audits belong outside this card package. Browser playback/export is not certified by this analysis.

**Evidence.** Repository `nortem/multi-agent-communication-envs`, inspected 2026-12-08, checkout `a58f65fa77ae700ca8d4a28a02b16186d652c64a`. Paths are repository-relative. Bundle implementation: `environment_sets/curated_ten_20261208/api.py:41–112`; its `runtime/kernel.py:209–304`, `runtime/communication_runtime.py:12–158`, `runtime/rewards.py:123–127`, and `runtime/public_rules.py:5–17`. Native producer: `data/curated_twenty_20261208/frozen/repo/data/psrl_mc_ready_20261130/cases.py:46–77`; derived loader: `research/new_procedural_assistance/cases.py:60–74` within that frozen repository. Source hashes, exact real-record replay checks and visual event meanings: `artifacts/curated-ten-20261208/work/source-audit-group-b.json`. No model/API/GPU execution was performed.
