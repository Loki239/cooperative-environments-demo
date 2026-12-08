# Barton/Gibson: shared legal dossier (BARTON_GIBSON_V1)

| Aspect | Summary |
|---|---|
| Task | Prepare a conditional dossier on fraud by false representation, preserving the competing account and material gaps. |
| Agents | Four cooperative roles (A–D) share one dossier score; the displayed 14-action sequence is author-scripted. |
| Observations | A has the public brief; B also has the legal catalogue; C and D initially know all records in their own packets. |
| Actions | Search, read, send a directed message with known record IDs, or A's one terminal dossier submission. |
| Communication | Messages go to named teammates; text and referenced records reach them when the serialized action completes. |
| Dynamics | No physical state changes; actions update the verifier's knowledge map and the final dossier. |
| Turns | Actions are serialized; the selected authored walkthrough has 14 actions under the example's 30-action cap. |
| Reward | One common score: rubric issues passed / 9; strict CPU acceptance also requires a valid, error-free trace. |

**Configurable:** This bundle is a fixed worked example with no runtime configuration API. The example cap is 30 actions; the selected trace has 14.

## Identity, objective, and evidence

The source identifier is `BARTON_GIBSON_V1`, set in England and Wales: historical event date 2012-08-31; legal-research cutoff 2021-02-01. The selected input is [`evaluator/walkthrough.en.json`](../example/evaluator/walkthrough.en.json), explicitly marked `AUTHOR_SCRIPTED_NOT_MODEL_EPISODE`. Inspected 2026-12-08. The bundle records file hashes but no Git revision.

The exercise uses the reported Rita Gibson episode in *Barton and Booth v R* [2020] EWCA Crim 575, count 15, as a compact case-analysis prompt. The reported demand was £202,686.61 on 31 August 2012; about two months earlier the owner had claimed £49,705.51; the trust later settled for £65,000. The prosecution's instruction-to-inflate account is an allegation. The competing account is that solicitors misunderstood instructions to use a reduced fee. The packet does not establish the exact true debt or exact loss; the arithmetic difference between claimed amounts is not proof of loss. These are source-summary facts and author-created packet records, not a trial transcript.

The task is to support, contest, or leave unresolved the listed issues using received records and the frozen legal-card corpus. It is not to return a guilty/not-guilty verdict. The source note says the original judgment records an outcome, but the exercise withholds it because this packet omits much of the trial evidence. Do not reveal or animate that outcome.

Evidence basis: [`EXAMPLE.ru.md`](../example/EXAMPLE.ru.md) sections on episode limits, task, roles, walkthrough, and CPU checker (lines 7–23, 25–49, 69–121); [`players/public.en.json`](../example/players/public.en.json) fields `brief`, `common_objective`, `protocol`, `output_schema`; role packets [`A.en.json`](../example/players/A.en.json), [`B.en.json`](../example/players/B.en.json), [`C.en.json`](../example/players/C.en.json), [`D.en.json`](../example/players/D.en.json).

## Roles and initial information

| Agent | Initial packet | Team function |
|---|---|---|
| A — prosecutor/coordinator | Public brief and roster; no witness facts or legal-card contents. | Ask either witness, read law/cases, integrate the evidence, submit once. |
| B — legal researcher | Public brief and searchable legal catalogue; no witness facts or answer key. | Search/read legal cards, identify relevant facts, advise A. |
| C — accounts witness | `F_INSTRUCTION`, `F_DEFENCE`, `F_GAP_INSTRUCTIONS`. | Preserve the allegation/defence distinction and state what the accounts packet lacks. |
| D — trust-records witness | `F_DEMAND`, `F_EARLIER`, `F_SETTLEMENT`, `F_GAP_DEBT`. | Report amounts and dates; distinguish claimed balances from a proven debt or loss. |

All four roles have the same objective and common score. C and D are cooperative model roles, not external NPC calls or identified real witnesses. Their complete private packets are available to them from the start; questions do not unlock facts. The artifact separates player files, but explicitly says this is not a runtime access sandbox: a future model runner must enforce those packet boundaries.

## Action, knowledge, and scoring path

There is no source `reset`/observation builder/model policy/step engine. The executable evidence path is the finite CPU checker in [`verify_example.py`](../example/verify_example.py): `verify()` reads serialized actions; `_ranked_ids()` token-overlap ranks search results; `read` grants eligible canonical records; accepted `message` actions transfer only references already known by the sender to valid named recipients; `grade_dossier()` scores A's terminal submission; `run_audit()` applies it to the saved authored traces. Relevant implementation: `verify_example.py` lines 13–25, 28–81, 83–155, 157–243, 255–294.

- Actions are exact, ordered sequence numbers. `search` returns IDs/titles, not legal-card contents; search is not a required unlock. `read` accepts a nonempty list of public legal cards or the caller's own private records. Statutes must match the event date; legal cards must be available by the research cutoff.
- Any role may send a message to any other role. Recipients are unique and cannot include the sender. The text and attached, already-known references become available **after that action completes**; the trace has no separate delivery step. A text string is not semantically certified by the checker.
- Each search/read/message/submit costs one action. Actions are serialized, not simultaneous; the selected 14-action trace is below the 30-action cap. Only A may submit, once, and submit is terminal.
- The checker counts nine fixed rubric issues and returns `passed_issues / 9`. Strict `accepted=true` additionally requires submission, no journal/rubric errors, and all nine issues passed. The result is a CPU rubric score, not individual model rewards, legal sufficiency, or a real-world verdict. The free-text reasoning is not evaluated.

## Selected authored walkthrough: 14 serialized actions

Knowledge below means evidence/legal reference IDs available to a role; message text is also delivered but is not a verified fact. Initially A and B have no private evidence or legal-content refs; C knows its three listed records; D knows its four. No legal card has been read. Each row gives the knowledge change after the action.

| # | Action, recipients, and exact refs/query | Knowledge change after completion |
|---:|---|---|
| 1 | A `message` → C,D; refs `[]`; asks for records and permits full disclosure. | None; C,D receive the question. |
| 2 | B `search`; query `fraud false representation knowledge gain loss`; results `L_FA2,L_FA1,L_FA5,L_FA4,C_IVEY74,G_CRIMINAL`. | No full-content refs added; B has search metadata only. |
| 3 | C `message` → A,B; refs `[F_INSTRUCTION]`; marks inflation-for-leverage as an allegation. | A,B gain `F_INSTRUCTION`. |
| 4 | D `message` → A,B; refs `[F_DEMAND,F_EARLIER]`; reports both claimed balances. | A,B gain `F_DEMAND,F_EARLIER`. |
| 5 | B `read`; refs `[L_FA1,L_FA2,L_FA5]`. | B gains those three legal refs. |
| 6 | B `message` → A; refs `[L_FA1,L_FA2,L_FA5]`; says mismatch alone does not establish knowledge/dishonesty and asks for the alternative. | A gains those three refs. |
| 7 | A `message` → C; refs `[L_FA2]`; asks about the competing account and missing originals. | C gains `L_FA2`; no new private facts. |
| 8 | A `message` → D; refs `[]`; asks about settlement and exact debt. | None; D receives the question. |
| 9 | B `search`; query `dishonesty knowledge belief Ivey Ghosh criminal`; results `C_IVEY74,C_GHOSH_HISTORY,G_CRIMINAL,L_FA2,L_FA5`. | No full-content refs added; B has search metadata only. |
| 10 | C `message` → A,B; refs `[F_DEFENCE,F_GAP_INSTRUCTIONS]`; reports the mistake account and packet limits. | A,B gain `F_DEFENCE,F_GAP_INSTRUCTIONS`. |
| 11 | D `message` → A,B; refs `[F_SETTLEMENT,F_GAP_DEBT]`; reports £65,000 settlement and unknown exact debt. | A,B gain `F_SETTLEMENT,F_GAP_DEBT`. |
| 12 | B `read`; refs `[C_IVEY74,C_GHOSH_HISTORY,G_CRIMINAL]`. | B gains those three legal refs. |
| 13 | B `message` → A; refs `[C_IVEY74,G_CRIMINAL]`; explains the selected dishonesty approach and preserves the rival account. | A gains `C_IVEY74,G_CRIMINAL`; B keeps `C_GHOSH_HISTORY` private. |
| 14 | A `submit`; nine issue entries, amounts in integer pence, and three gap codes. | Terminal; no new knowledge. The canonical trace scores 9/9, with no checker errors. |

At submit, the authored dossier reports the demand and amount discrepancy; treats false representation/gain intent as supported only if the allegation is true; leaves knowledge and dishonesty contested; says actual gain is not required; leaves exact loss unestablished; and states a conditional conclusion. It carries the competing explanation and missing original instructions, fee agreement/ledger, and solicitor account. Source: `walkthrough.en.json` lines 2–255; rubric: [`evaluator/ground_truth.en.json`](../example/evaluator/ground_truth.en.json); saved CPU result: [`verification.json`](../example/verification.json).

## Valid alternative and visualization limits

Two other authored traces for the same packet also score 9/9: `evaluator/alternative_sources_trace.en.json` (14 actions; accepts the sufficient `G_CRIMINAL` alternative for dishonesty) and `evaluator/initial_dump_trace.en.json` (5 actions; C and D send all seven private records first, B reads all seven legal cards and forwards them, then A submits). Thus a full initial disclosure is sufficient under this finite rubric; the artifact does not show that late questions help. `evaluator/research_status.json` records one case unit, three trace variants, zero gameplay-model calls, and late-communication advantage “NOT_MEASURED.” These are not three independent cases.

For the requested 1280×900 wide courtroom scene, keep the four outlined team roles and their messages on the left and the courtroom/evidence objects on the right. Do not add a fifth judge-agent; a small CPU/rubric plaque may identify the checker. Keep `F_INSTRUCTION` visibly labeled as an allegation and `F_DEFENCE` as the competing account; show the exact-loss field as unknown. Do not turn the £152,981.10 demand-minus-earlier arithmetic into proven damage or show a guilt verdict. Keep a visible “AUTHORED WORKED EXAMPLE” marker. The paper and courtroom setting is a visualization frame, not a reconstruction of actual witness testimony or a historical trial scene.

Suggested 45-second pacing: 0–3s title/marker; 3–10s actions 1–4 (request, search, allegation, amounts); 10–16s actions 5–6 (read and legal note); 16–22s actions 7–9 (targeted questions and second search); 22–29s actions 10–11 (defence, packet gaps, settlement); 29–36s actions 12–13 (legal test sent to A); 36–45s action 14 and a readable conditional dossier/CPU 9-of-9 hold. Preserve the serialized order within each group; no paired action is simultaneous.

## Source uncertainty and replay readiness

The card relies on the worked-example prose and its player/evaluator JSON, not the source PDFs or legal-history files. `evaluator/source_checks.json` reports 32 source-anchor/hash checks, but those checks do not establish legal interpretation; the artifact says there is no professional legal annotation. The exact indictment subsection, exact true debt/loss, and causal effect of the messages remain unknown. The source records allege versus defend; neither account is independently established by this packet.

The saved authored JSON can drive a deterministic illustration, but this source bundle provides no compatible real model rollout or general environment runner. The verifier's knowledge transitions are the replay boundary; do not claim a model observation, belief, or decision cause. The project already has renderer primitives in `envs_vis/legal-casework` for reuse. Keep episode-specific output outside this clean package and preserve the original trace as the input record.
