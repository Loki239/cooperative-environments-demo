# Project-Owned Generation Procedure

This reference contains the complete operating procedure for the installed project skill. The approved defaults are five global repairs, English authored requests and answers, and actor capacity up to ten. Use the configured local runtime and these project-owned instructions.

## 1. Select the workflow

Use this procedure for a new environment when no other procedure has been selected. Preserve this priority when choosing a mode: an explicit user mode, then a profile recommendation in the source card, then an existing mode field, then mode 1.

Mode 1 is the default extension workflow: base world → concept → interface contract → executable rules. It adds success conditions and may change the reward condition; preserving the source reward is not guaranteed. With a checked base, it needs three new generator stages. Without one, generate a base first, for one additional generator stage. New mandatory stages expand the task and require explicit scope.

Mode 2 (`--adaptation-mode 2`) preserves the source world and reward while planning actor roles and tool access, compiling candidate allocations deterministically, then checking real chat behavior and reward boundaries. With a prepared source world, only allocation is newly generated; without one, generate the source first. Do not invent three artificial branches, physical operations, or hidden causes. Every allocated actor must have a real function.

Do not confuse new rule generation with parameter selection in an existing domain engine. Importing or validating an existing world does not start a generator. Explicitly selected B2, `generate-with-critic`, `staged-deep-v1`, and legacy `comm-env-fast` workflows keep their own rules and saved runs.

### Actor and configuration limits

The installed project runtime supports:

- Mode 1: 3–10 actors; default 4. The configuration grid is 8 or 12; default 12 (`3 × 2 × 2`). The extension retains three sequential late causes, at least two mechanic types, and a branch with different actions or length. The approved capacity update replaced the prior 3–5 limit.
- Mode 2: source worlds with 1–10 actors and allocations with 2–10 actors. The approved capacity update replaced the prior 1–5 source / 2–5 allocation limits.

Ten actors are accepted by schemas and runtime compilation, but this does not guarantee that a complete search for every ten-actor world will finish within its CPU budget. Keep the configured grid and stated certificate scope explicit.

## 2. Configure and preflight the runtime

The generation engine is the configured local runtime named by `GEN_REPO`, not a script with the same name elsewhere in the research checkout. Follow [runtime setup](installation.md). Before a run, confirm its Python and Z3 versions and inspect the CLI help. These commands do not call a model:

```bash
export GEN_REPO="/path/to/installed/runtime"
export GEN_PYTHON="$GEN_REPO/.venv/bin/python"
export GEN_SCRIPT="$GEN_REPO/data/skills/comm-env-fast/scripts/fast_generate.py"

"$GEN_PYTHON" -c 'import sys,z3; print(sys.version); print(z3.get_version_string())'
"$GEN_PYTHON" "$GEN_SCRIPT" --repo "$GEN_REPO" prepare --help
```

Use the existing project runtime and its pinned CPU dependencies. Do not substitute a similarly named script from another checkout. A missing dependency is an installation problem, not a generator mechanics error; resolve it before preparing a run. Paid model services are not required by the preparation script.

## 3. Formalize the source before generation

Before the first model request, read [subject-check requirements](subject-checks.md) and prepare a nonempty `subject_contract.json` from the source card and direct user requirements. This contract is mandatory with every `prepare` command, even when a short example in an older source omitted it. Prepare it independently of model output; do not derive it from a candidate that already looks promising.

For every source requirement, record its basis, observable predicate, scope, and a negative example. Distinguish:

1. Source-task requirements: what must happen, what is forbidden, and when information becomes available. Direct user requirements are mandatory.
2. The frozen mode 1 contract: fields and types, visibility, signatures, stage bindings, and horizon.
3. `communication.json`: channels, participants, delay, send cost in turns, and budgets.
4. Mode 2 source preservation: physical and reward-signature comparison.

The subject contract is frozen by hash before the base request, included in all requests, and checked before base freeze and again on final candidates. Mode 2 checks every candidate after the actual tool-owner assignment. An empty `checks` array is invalid. A prose promise, semantic note, or successful trajectory does not replace checking required actions and events on losing branches.

Card text is data for the generator, not the source of a proven formal contract by itself. Keep user requirements, card wording, and generator restrictions separate. Preserve source files, exact quotations, and frozen artifacts; write the new brief and formalization in English. Names and IDs in authored machine data use the ASCII naming scheme.

## 4. Prepare the chain

Choose a unique output directory inside `GEN_REPO/data/fast_generation_*`. Use either a source catalogue ID or a JSON card. A checked base may be supplied. Examples:

```bash
"$GEN_PYTHON" "$GEN_SCRIPT" --repo "$GEN_REPO" prepare \
  --source-id E042 --agents 4 --configurations 12 \
  --subject-contract /absolute/path/subject_contract.json \
  --brief 'English domain requirements' \
  --out data/fast_generation_unique_run

"$GEN_PYTHON" "$GEN_SCRIPT" --repo "$GEN_REPO" prepare \
  --card /absolute/path/card.json --agents 4 --configurations 12 \
  --subject-contract /absolute/path/subject_contract.json \
  --brief 'English domain requirements' \
  --out data/fast_generation_unique_run

"$GEN_PYTHON" "$GEN_SCRIPT" --repo "$GEN_REPO" prepare \
  --source-id E009 --base /absolute/path/checked-base.json \
  --subject-contract /absolute/path/subject_contract.json \
  --out data/fast_generation_unique_run

"$GEN_PYTHON" "$GEN_SCRIPT" --repo "$GEN_REPO" prepare \
  --source-id E009 --adaptation-mode 2 --base /absolute/path/source.json \
  --subject-contract /absolute/path/subject_contract.json \
  --behavior-contract /absolute/path/behavior-contract.json \
  --candidate-seconds 60 --chat-seconds 120 \
  --out data/fast_generation_unique_run
```

Use the actual absolute paths for input files. Export a newer project card and pass it with `--card` when needed. The run folder must be new and inside `GEN_REPO/data/`. The prepared request contains what the model needs; do not add full PDFs, chat history, or earlier extensions to the request.

### Mode 2 search controls

Mode 2 first checks up to two natural allocations, then allowed access removals in increasing order of removal count. Defaults are up to 16 candidates and two removals. Fix `--max-candidates`, `--max-removals`, and `--target-bin` during `prepare`; do not increase them secretly after seeing an `UNKNOWN`. The two valid proof targets are:

- Bin 1: text does not improve the optimum in this model.
- Bin 2: attainable reward with delivered text exceeds the proven no-delivery upper bound.

These are claims about strategy and value, not binary success and not the number of messages. An `UNKNOWN` result is not repaired by weakening the world or quietly increasing the horizon. A genuine timeout can instead receive a scoped Astra decision under the timeout-review procedure. The plan is frozen against the source-world hash. Do not expose hidden controller-only information or remove the team's last access to a fact or tool. Preserve rewards and teams, guards and effects, fields, parameters, goal, terminal condition, and horizon. Source-physics validation alone does not establish fidelity to the original task card.

For full mode 2 admission, pass a frozen `--behavior-contract` describing readouts and order. Each candidate must pass it before numeric chat admission. Without it, the legacy `communication_only` result has `behavior_status=NOT_DECLARED` and `full_generation_admission=false`; that certificate does not establish readouts or late ordering. Never infer these requirements from a policy discovered after generation. The CLI's `--behavior-seconds` default is 60, but mode 2 checks share `--candidate-seconds` (default 10) and the shared chat budget. Set a sufficient CPU budget explicitly for a more expensive contract.

## 5. Communication model and graph options

Both modes default to real `tool_chat`. Mode 2 must use it; turning it off is invalid. `legacy_ideal` is available only as an explicitly requested diagnostic with `--communication-profile legacy_ideal`. After physical V2, real chat checks cover channels, sending as an action, delay, budgets, and numeric reward boundaries. If the run has a declared chat contract or query limit, freeze it at `prepare` with `--chat-contract PATH` and `--chat-max-queries N`; `--chat-seconds N` sets the chat CPU budget. `chat_certificate.json` and `quality_tool_chat/` are separate from the existing `quality/` role and private-information checks. A historical semantic pass does not automatically certify a new delivery protocol.

Graph verification is an optional acceleration only when a compatible, complete graph already exists. The `fast_generate.py` CLI uses `--chat-verification-mode graph --action-graph PATH`. A standalone mode 2 allocation adapter has its own `--verification-mode graph --action-graph PATH` options; do not pass standalone-adapter flags to `fast_generate.py`. Do not generate a graph automatically to save CPU: its construction may cost more than it saves. A graph that is unsupported falls back to the ordinary solver with an explicit reason. Numeric rewards/teams and a separate terminal condition use the baseline path where the legacy graph reduction is unsupported; numeric thresholds remain checked. Account for graph preparation and reuse separately when comparing runtime.

## 6. Model-call and repair cycle

The `fast_generate.py` script prepares requests, executes CPU gates, and accounts for repairs. It does not make model calls. Use **`gpt-6.2-sol` for generation, repairs and the ordinary semantic review**. Keep ordinary semantic review at its existing point in the current context. A genuine CPU timeout activates the user-approved **`gpt-6.2-astra` reviewer** in a fresh context; follow [timeout review](timeout-review.md). No other extra reviewer is part of this procedure. For every generator stage and allowed repair, start a fresh model context explicitly pinned to Sol with `fork_turns="none"`. Give that context only the prepared request path and this instruction: read only that request, execute its `messages`, save the complete JSON to `output_path`, and return the output file path. Do not pass other files, history, examples, validators, or network access. Do not ask the generator to self-check or disclose a proposed implementation.

New requests, responses, titles, descriptions, rules, feedback, and explanations are in English. Use ASCII IDs. The source card, exact quotations, and frozen files stay unchanged and untranslated. Check the language of each new brief and contract before sending; check newly authored response content before accepting it. The project-local runtime already applies the language policy in its prompts and feedback. Do not run the older `english_requests.py` helper on this runtime. CPU checks do not validate English grammar. Report to the user in the project's established conversation language.

Use this cycle:

1. `prepare` or `advance` prints the `request` path and `output_path`.
2. Send only that request to a fresh `gpt-6.2-sol` call.
3. Run `check --run RUN_DIR` after the response. If accepted, run `advance --run RUN_DIR` to prepare the next stage. The final advance saves the result, accepted world if one exists, and a short description.
4. On `REPAIR_REQUIRED`, run `feedback --run RUN_DIR`, then send the new stage request to a fresh `gpt-6.2-sol` call. Feedback contains only the previous response and observed errors; do not suggest your own mechanics implementation.
5. On `UNKNOWN`, preserve the original CPU report and reason. A genuine CPU timeout follows [timeout review](timeout-review.md): Astra can approve only the timed-out gate for continuation or return a concrete material defect for Sol repair. Other UNKNOWN causes stop that path. The timeout and the critic call are not repairs; an additional corrected Sol response counts toward the same five repairs.

Use the same runtime and run directory for:

```bash
"$GEN_PYTHON" "$GEN_SCRIPT" --repo "$GEN_REPO" status --run /absolute/path/run
"$GEN_PYTHON" "$GEN_SCRIPT" --repo "$GEN_REPO" check --run /absolute/path/run
"$GEN_PYTHON" "$GEN_SCRIPT" --repo "$GEN_REPO" feedback --run /absolute/path/run
"$GEN_PYTHON" "$GEN_SCRIPT" --repo "$GEN_REPO" advance --run /absolute/path/run
```

### Global repair accounting

New chains allow no more than **five additional generator responses across the entire chain**, including the base stage. The global count is saved in `run.json` as `returns_max_global` and `returns_used`; it is not reset when a stage or model agent changes. Do not create hidden restarts, alternate candidates, or extra responses. Reissuing a pending request does not count as a new repair. If five repairs fail, keep the last feedback and status; do not label a rejected world as passed.

The project's explicit change from two to five repairs preserves already used repairs. For example, when a saved CRIME001 chain is explicitly updated from two to five, two used repairs remain used and only three remain. Other historical chains retain their saved limit unless the user explicitly authorizes a change. Never apply the new default retroactively to a frozen run.

After freeze, do not change the contract. An executable repair must preserve fields, types, initial values, visibility, signatures, stage bindings, and horizon. If the contract itself needs changing, report that a new chain is required and stop; do not manually edit a model response or restart the chain automatically. Fresh model contexts are constrained by their request; this is not an operating-system sandbox.

## 7. Mandatory CPU checks

Keep CPU findings separate from subject interpretation, model gameplay, and research claims. A `CPU_PASS` only certifies its recorded check, grid, horizon, runtime, and assumptions. It does not prove a realistic story, full fidelity to a card, communication necessity outside the checked scope, exactly three messages being necessary, or success of any language model. A semantic `PASS` is never inferred automatically from CPU output. Never send full controller plans in repair feedback.

### Mode 2

Run safe source compilation and schema/type checks, then `validate_plan`, `compile_allocation`, and `run_adaptation`. The unallocated base need not already be communicative; `BASE_CPU_PASS` means structural checks only. Each candidate gets an independent runtime and certificate. The full source grid supports up to 64 worlds; above that, use an explicit `--ensemble` and record exactly what the resulting certificate covers. On unresolved final `UNKNOWN`, preserve all candidates and their reasons; do not create a fictional accepted `world.json`. A scoped Astra approval selects only its exact reviewed candidate and retains a model-based admission label.

### Mode 1 with the existing binary goal

Do not remove checks to save time:

- Base: native schema → safe compilation → `admit_world` with a shared TEAM, late dependencies, and role contribution. CPU-certified base eligibility requires `eligible_for_model_eval=True`; the aggregate base status remains `needs_review`. An approved Astra timeout decision is a separate operational admission and must not set this CPU eligibility field to true.
- Concept and contract: `validate_stage_output` checks domains, ordering, and bindings.
- Executable: structural checks and **`strict_validation_v2.validate_proposal`**. Preserve types and visibility, verify base/contract immutability, check full physical graphs for all 8 or 12 new cases, functional readouts, late ordering, contextual TEAM/NO_TEXT, and a shared TEAM with independent replay over the new grid.

The standard final ceilings are up to 120 seconds for analysis, up to 20 seconds for each axis policy, and a separate 60 seconds for shared TEAM search. These are upper bounds, not required wait times. Old parameters remain fixed at defaults: this is not a full cross-product of old and new causes. Configurations are not the same as distinct mechanics.

### Mode 1 with numeric reward or a separate terminal condition

`strict_validation_v2.validate_proposal` is also mandatory. Before `STRUCTURE_PASS`, it checks functional readouts and late ordering from frozen `decision_stages`. Then `generation_validation.validate_generation` combines this result with numeric `tool_chat` admission. High reward cannot override a broken readout or early disclosure. An unresolved `UNKNOWN` physical gate blocks chat-policy search; a genuine timeout can be resolved operationally by a scoped Astra PASS before the remaining checks run, with the original CPU uncertainty retained. Mode 1 requirements come from the frozen contract and cannot be replaced with `--behavior-contract`.

Save `behavior_contract.json`, `behavior_report.json`, and `generation_admission.json`; save a separate `chat_certificate.json` when chat checks run. Reuse a physical report only when the world, grid, requirements, checker code, and actual chat horizon all match. An old binary TEAM is not a certificate for numeric reward. Do not relabel it `CPU_PASS` or treat old role/information checks as a numeric result.

The positive legacy status is `CPU_PASS_NEEDS_SEMANTIC_AND_DIVERSITY_REVIEW`. Real-chat results include `CERTIFIED_SCOPED`, `WITNESS_ONLY`, `UNKNOWN`, and separate bounds. Reward is a bounded integer expression over state; costs and accumulators use ordinary fields. Without rewards/teams, the default is `1[goal]` and one team. Multiple competing teams are not combined into one cooperative solver: without an opponent model, quantitative certification is `UNKNOWN`.

### Subject checks, limits, and `UNKNOWN`

Use the subject contract before and after generation as defined in [subject-check requirements](subject-checks.md). The limit is `--subject-seconds` (default 60). Incomplete validation remains `UNKNOWN`. For a mode 1 binary extension, source requirements are not automatically extracted from a natural-language card; the reviewer remains responsible for confirming that each predicate represents the actual source requirement.

`UNKNOWN` means the CPU check is incomplete or outside its proven scope. Preserve the candidate, raw status and reason. Genuine CPU timeouts may receive a separate scoped Astra decision under [timeout review](timeout-review.md). A model-based PASS permits continuation without claiming the missing CPU guarantee; other gates and known failures remain binding. Repair requires a concrete defect, not the timeout itself. Do not increase limits silently, weaken the task or count an unfinished check as a loss. If a budget change is explicitly approved, prepare a new check and record the changed scope.

## 8. Role usefulness and private information

After CPU V2 in a mode 1 binary chain, keep `quality/source_contract.json`, `source_fidelity.json`, `role_usefulness.json`, `quality.json`, and the separate `information_value.json` where produced.

Role usefulness replaces each actor with one sequence of commands shared across the full grid; the other actors may receive full state for an upper-bound check. Preserve all objects and tool permissions. The standard limit is 10 seconds per role plus up to 30 seconds for shared physical graphs. The compact search merges identical reachable-state sets and retains the fixed-replacement criterion. Incomplete search gives `UNKNOWN`; an equal upper bound gives `NOT_ESTABLISHED`, not proof that the actor is redundant. A sensor role may not be confirmed by this bound. Never delete a role or add a placeholder automatically.

The separate `information-value-ablation-v1` check hides the selected private fields only from the tested actor's observations while preserving actions, permissions, guards, effects, and physics. It rebuilds a policy from the truthful union of remaining legal observations; the team does not receive hidden full state. `VALUE_PROVEN` means the original TEAM replays over the full grid and no guaranteed-success policy exists without the tested observations for that grid and horizon. It is not a maximum success-rate estimate or proof that each field is individually necessary. `NOT_ESTABLISHED` means a bypass was found and independently replayed; `UNKNOWN` means incomplete; `NOT_APPLICABLE` means no private fields. Public fields and other actors' observations remain. Physical workarounds and safe repeated actions are allowed. The standard search limit is 10 seconds per role; graph preparation and graph checks have their own 30-second limits. Report action ablation and information ablation separately. This check does not change `eligible_for_strict_role_study` and does not prove text-message necessity.

To run an information-value check for an already saved world, use a new output directory:

```bash
cd "$GEN_REPO"
"$GEN_PYTHON" -m research.world_synthesis_prototype.information_value \
  --run /absolute/path/run --out /absolute/path/new-report \
  --actor ACTOR --seconds 30
```

## 9. Semantic fidelity review

The project uses **allowed adaptation** as its default: the card is a reference point, while literal fidelity to each card dependency is reviewed separately. Do not edit the source card to fit a generated world or conceal differences. For a new `source_contract`, use `source-fidelity-v2` with `mode="adaptation"`.

Put every direct user requirement in `hard_requirements` and in reviewed `requirements` with `source_basis="user_requirement"`. Such a requirement can only have status `preserved`; otherwise a positive conclusion is impossible. Adaptation does not authorize violating a direct restriction, such as a prohibition on hand passes in goalball. List changed card dependencies in `card_dependency_changes` with `change_id`, exact `source_quote`, and `description`; connect them to allowed and actual adaptations. `PASS_SCOPED` may coexist with `card_fidelity="DECLARED_DEVIATIONS"`. `strict_card` rejects these changes. Do not automatically reclassify historical v1 decisions.

After CPU resolution or an explicitly recorded Astra timeout admission, review the source card and code in the current Sol context without an additional generator response. Cover the goal, constraints, solution paths, actor functions, and late information. In `source_contract`, include source quotations and bases, permitted and actual changes, a conclusion and JSON pointers for each requirement, the reviewer, and the limits of the conclusion. Do not authorize a change to the main task on the user's behalf. Card/world hashes and adaptation text must match. Never rewrite a model answer to obtain a positive conclusion.

If the semantic review is incomplete, leave `REVIEW_PENDING` and say so explicitly. CPU readiness does not admit a world to a study of required roles. To validate a completed review, use a new output directory:

```bash
cd "$GEN_REPO"
"$GEN_PYTHON" -m research.world_synthesis_prototype.generation_quality \
  --run /absolute/path/run --out /absolute/path/new-report \
  --review /absolute/path/source-contract.json
```

The `qwen_eval --strategy-factorial` control for strategy-given × delivery is a separate optional model-game study: it uses one checked common strategy across four combinations, with matching seeds and TALK/ACT limits. Use it only when requested. It is not a generation check, and preparing a world or running CPU validation does not start a model experiment.

## 10. Finish and report

Keep the generated requests, model answers, and code feedback in the run folder. Return `result.json`, `summary_ru.txt`, and an accepted `world.json` only if one exists. If mode 2 selects no candidate, report `UNKNOWN` and the `access_search/` folder; do not present an unchecked candidate as the accepted world.

In the user-facing report, briefly describe the world, actor functions, late branches, and exact CPU-check scope. Include the run and result paths, mode, runtime/pin, English language variant, `gpt-6.2-sol`, `returns_used` and its limit, plus links to the result JSON and description. Report CPU, subject, communication, and semantic-review statuses separately. Include any Astra timeout verdict, its gate and input identity, and whether workflow admission used model judgment; never relabel the raw CPU result as proven. State any obvious discrepancy from the source card directly without launching an unrequested additional review.

The timeout reviewer is part of this approved procedure. Without a separate request, do not launch other audit/reviewer agents, additional old × new parameter searches, demos, archives, PDFs, diagrams, websites, Qwen suites or dry runs, H200 jobs, or OpenRouter calls.
