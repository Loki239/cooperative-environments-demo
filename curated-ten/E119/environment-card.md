# E119 — Read, sum, archive, and publish

| Aspect | Summary |
| --- | --- |
| Task | Find a file, calculate its two-number sum, archive the file, and publish the exact result. |
| Agents | Preparer manages the file and calculation; Publisher alone can publish. |
| Observations | Preparer sees file contents and sum; Publisher sees readiness and its own posted value. |
| Actions | Search, read, calculate, archive, and publish one number. |
| Communication | One named pair chat can carry the calculated sum to Publisher. |
| Dynamics | Readiness becomes shared after calculation; the first publication irreversibly ends play. |
| Turns | Selected V3: at most seven simultaneous decision ticks. |
| Reward | One point requires the exact published sum and archived source file. |

**Configurable:** Ensemble index and delivery; selected V3 has 50 starts: two initial directories and two amounts from 1–5, seven ticks.

**World and access.** The source starts in `inbox` or `drafts`; each hidden amount is 1–5. Preparer privately receives the found path, read values, read flag, calculated sum and archived flag. Publisher cannot read the file or directly observe its sum or archival status. `sum_prepared` and `posted` are shared; `posted_sum` belongs to Publisher's view. The initial directory and underlying amounts remain observer-only until the respective tools expose their results. The fixed symbolic tools do not access a real filesystem or social account.

**Tools.** Preparer owns `search_files()`, `read_file()`, `calculate_sum()`, and `move_file()`. Search reveals the initial directory, or `archive` after moving; reading needs a known path, calculation needs a completed read, and moving needs a known path and an unarchived file. These tools require `posted=False`. Moving need not wait for calculation. Publisher owns `post_tweet(value=2..14)`, legal only after `sum_prepared=True` and before any post. The attainable correct sums are 2–10; 11–14 remain legal wrong choices. Publication need not wait for archival in its guard: moving and posting may succeed in the same joint tick because their writes are disjoint, provided the sum was already prepared. Publishing earlier without archival loses.

**Channels and outcome.** Both roles share named `chat_0`; each has eight messages/eight recipient copies, further limited by seven decision ticks. The first post ends play. Shared reward is 1 iff posted, archived, and posted value equals the underlying two amounts' sum, with no runtime failure; otherwise 0. A message's number is a declaration, not a verified calculation. Shared readiness timing is itself observable, so this card does not assert that text messages are necessary in every instance. One inspected real success posted 10 without sending a message; that does not establish an informed general policy.

**Calls, timing and delivery.** Every actor submits one `{"id":"tool_name","args":{...}}` call per tick: an owned tool, `wait`, or `send_message(chat_id, content)`. Exact schema keys/domains apply; menus show ownership, not satisfied guards. All actions read the pre-tick state and commit together. Invalid calls, false guards, conflicting writes or invariant violations terminate with reward 0 and no commit. Accepted ticks increment `round`; waiting and sending consume a tick.

Messages are named free text (at most 1,600 characters), not verified domain facts. Channel members share delivered history. Delay 1 means a send at round *r* appears after commit at chat `tick=r+1`, usable next decision. Simultaneous messages form one batch; stored order is not causal order. A failed joint tick delivers none of its proposed sends. `delivery=False` suppresses delivery but charges accepted sends. Each role's policy retains only its own observations/calls and accessible chats, not observer snapshots or others' private histories.

**Configuration evidence.** `environment_sets/curated_ten_20261208/E119/variants/V3/{world,communication,ensemble,instructions}.json`; version and signaling limitations in `E119/README.md`. The equivalent selected frozen case is `data/curated_twenty_20261208/frozen/repo/data/curated_twenty_20261208/cases/E119_V3`. The real success replay reproduced the simultaneous archive/post boundary exactly.

**Replay boundary.** Preserve exact rules, contract, ensemble index and input hash. Native records contain pre-action `observations`/`calls`, post-action `feedback`/observer-only `controller_state_after`; `trace.tick` is the pre-action round and `seed` is the ensemble index. A rejected action does not advance the round. `api.run_reference(trace=True)` instead returns observations/calls/result without hidden snapshots or an explicit step tick. Its CPU policy is not a model score. An adapter must verify deterministic replay, distinguish attempted sends from delivered batches, and keep hidden truth separate from agent knowledge. Missing data stays unknown; incompatible rules must be rejected. Records/audits belong outside this card package. Browser playback/export is not certified by this analysis.

**Evidence.** Repository `nortem/multi-agent-communication-envs`, inspected 2026-12-08, checkout `a58f65fa77ae700ca8d4a28a02b16186d652c64a`. Paths are repository-relative. Bundle implementation: `environment_sets/curated_ten_20261208/api.py:41–112`; its `runtime/kernel.py:209–304`, `runtime/communication_runtime.py:12–158`, `runtime/rewards.py:123–127`, and `runtime/public_rules.py:5–17`. Native producer: `data/curated_twenty_20261208/frozen/repo/data/psrl_mc_ready_20261130/cases.py:46–77`; derived loader: `research/new_procedural_assistance/cases.py:60–74` within that frozen repository. Source hashes, exact real-record replay checks and visual event meanings: `artifacts/curated-ten-20261208/work/source-audit-group-b.json`. No model/API/GPU execution was performed.
