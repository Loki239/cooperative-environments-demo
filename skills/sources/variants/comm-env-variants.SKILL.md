---
name: comm-env-variants
description: "Procedural families of multi-agent environments: coordinated changes to parameters and objects, reuse of CPU certificates for equivalent labeled graphs, and new checks when the task changes. Default target: 20 variants; supports increasing team size. Does not run model experiments."
---

# Families of Procedural Environment Variants

Work in a checkout containing `research/procedural_variants` and
`research/world_synthesis_prototype`. First read its AGENTS.md and current
RESEARCH_STATE.md. This skill uses existing rules, does not run inference, and
does not change the experiment queue.

## Inputs and Scope of Guarantees

The input is a folder containing `world.json`, `contract.json`, and
`ensemble.json`; when available, also include an existing **local** policy table
or a valid CPU certificate. Record the source, runtime version, number of agents,
horizon, actions/rewards, observations, delivery protocol, and all allowed start
worlds. Do not reconstruct a default protocol if the actual runner uses another.

The current CPU adapter supports finite WorldSpec and
`tool-chat-v1/joint_tool_tick`. Another runtime first requires an adapter and a
conformance check; do not replace an asynchronous protocol with joint rounds just
to pass validation.

The full rule graph and the fragment reachable from one start are different
objects. Changing the initial vertex does not change the graph's rules, but it
can change the reachable fragment and difficulty. Equal vertex/edge counts do
not establish equivalence.

## Consistency and Reusing Checks

Keep the user's priority order: starts/equivalent transformations → object and
graph changes → increasing the number of agents. Do not freeze every literal
card condition: the number of agents, objects, horizon, and other parameters may
change according to the selected recipe. Consistency means that the current
variant's description, tools, observations, execution, reward, and CPU check all
account for **the same declared change**. Check that compilation matches the
request and the adapter's domain rules; UNKNOWN on this check is not PASS. Do not
add a story about past or possible generations to prompts or reveal a hidden
parameter. Agents receive only information allowed by the current task.

Before an expensive search, check the certificate cache:
- If the executable description matches or a bijective renaming is proven,
  reuse the verified result; graph enumeration and SMT do not need to be rerun.
- If the description differs but the **full labeled graph** matches, along with
the protocol, engine version, verified set of start worlds, and reward semantics,
use the old certificate without searching for strategies again. Building the
candidate graph may be necessary to establish equivalence; do not call it free.
- If observations, transitions, tool menus, rewards, horizon, delivery, or the
scope of the proof changes, rerun the corresponding checks.

The graph key includes all vertices with time, observations and rewards, legal
joint transitions, tool menus, and start worlds. A zero heuristic distance,
equal sizes, an incomplete graph, or similar behavior does not allow transfer.
Preserve the original certificate and record transfer separately; do not change
its world hash and present that as new evidence. A negative result also transfers
as negative; UNKNOWN is not cached as a proven result.

Implementation, commands, and validation on Hanoi/distance/CODE006:
[references/certificate-reuse.md](references/certificate-reuse.md).

## Candidate Selection Order

1. Run `inventory`. Consider **all** declared `instance_parameters`. First use
   values from the already verified ensemble. `run` automatically creates one
   recipe for each represented non-default value on each axis. These are new
   start selections, not new mechanics. Outside the previous ensemble, even a
   value in the allowed domain needs new admission; do not assign it the old PASS.
2. If needed, propose consistent representation renamings. The CPU compiler can
   rename state fields and update all references while preserving
   observations/roles/delivery. For other transformations (such as numeric
   scaling), specify an explicit mapping and a separate check; do not replace
   literals with string search. Do not present cosmetic variants as new tasks.
3. **By default, target 20 substantively distinct variants from one source; 100
   on request.** Choose up to five axes and several values for each: object
   set/count, properties of individual objects, resources, action-argument
   space, and temporal slack. Combine 2–5 axes; the old limit of “five single
   candidates, choose two” applies only to the old diagnostic command `cli run`,
   not to the family. Limit the combinations actually checked, for example 100
   candidates for a target of 20; do not enumerate a huge grid.
4. **Expand object catalogs using a common template for an existing mechanic.**
   Products → catalog/prices/availability; files → additional documents and
   dependencies; routes → segments/costs; math problems → elements/constraints.
   For each new object, update its state, tool arguments, branches in existing
   guards/effects/goal, observations, and reference policy consistently. Preserve
   the meaning of the selected family and a consistent distribution of roles. A
   new standalone mechanic requires full generator admission; do not disguise it
   as an enum expansion.
5. Create a declarative template and semantic-check adapter using
   [references/families.md](references/families.md). Check the original object set
   for regressions through this template. Then recheck every combination for
   change consistency and domain properties; next, reuse a proven certificate or
   check dynamics, object utility, TEAM replay, and the absence of a guaranteed
   win without messages. Do not infer PASS for a combination from separate PASS
   results for its axes. The traversal must cover different values instead of
   exhausting twenty nearly identical variants on one axis. Prefer graph
   similarity when diversity is comparable; distance does not replace
   communication checks.
6. Do not reach the target by permuting seeds, changing product names, or
   changing prices when that does not affect availability or decision conditions.
   Use a domain-specific behavioral signature to filter duplicates; this is a
   conservative diversity filter, not an isomorphism certificate or permission
   to transfer PSRL.
7. If there are **fewer than the target** after combining parameters and objects,
   move to a separate family with **+1 agent** and a natural role. This changes
   the task. First describe the role and how existing work/information is
   redistributed; do not add a decorative participant. For a new allocation or
   mechanic, use the existing project
   `data/skills/generate-environment/SKILL.md` and admission in
   `docs/task-construction-plan.md`. For a `kind=agents` proposal, CPU also
   requires demonstrated utility of the new role; UNKNOWN on this test prevents
   automatic selection. Do not fill the shortfall by cloning agents.
8. If the verified agent-addition stage also fails to reach the target, mark the
   source `LIMITED_PROCEDURAL_VARIETY` and state the verified count and reasons.
   If that stage has not been run, use `NEEDS_AGENT_EXPANSION`; if only the
   CPU/candidate budget was exhausted, use `BUDGET_EXHAUSTED`. This does not
   prove that other generations are impossible. Do not lower criteria or call
   unchecked variants ready.

## CPU Tool

From the project root (requires Python with `z3-solver`):

Use the project's CPU environment with dependencies from `requirements-cpu.txt`.

```bash
python3 -m research.procedural_variants.cli inventory --source <frozen-folder>
python3 -m research.procedural_variants.family --source <frozen-folder> \
  --design <family-design.json> --out <new-folder> \
  --target 20 --max-candidates 100 --graph-seconds 15 --chat-seconds 10
# Previous narrow diagnostic for individual changes:
python3 -m research.procedural_variants.cli run --source <frozen-folder> \
  --candidates <recipes.json> --reference <local-policy.json> \
  --out <new-folder> --graph-seconds 10 --chat-seconds 20 --select 3
```

`--candidates` and `--reference` are optional. Instead of `reference`, you can
pass `--baseline-certificate`, which is checked against hashes of the world,
protocol, ensemble, weights, and verifier code. `--payloads` sets only the CPU
search alphabet; it does not limit actual free-text messages. Graph limits:
`--max-nodes 20000 --max-edges 250000`. Each rerun must use a new directory.

From another working directory, use [scripts/variants.py](scripts/variants.py):
`python3 <skill>/scripts/variants.py --repo <checkout> inventory --source <folder>`.
The wrapper only locates the project; it does not install dependencies
automatically. For a family: `python3 <skill>/scripts/variants.py --repo
<checkout> family ...`.

If a legacy table uses `hash([history, view])`, explicitly set
`--reference-key list`. The converter runs it in the actual ChatWorld and builds
a new table in `hash({history, observation})` format. The format is not guessed;
a missing reachable key is an input error, not a reason to silently replace
actions with wait.

Recipe formats, distance, fallback, and examples:
[references/recipes.md](references/recipes.md). To reproduce the initial test,
use [references/pilots.md](references/pilots.md).
The current family with new objects and reproduction of 20 variants is described
in [references/families.md](references/families.md).
Additional ready adapters E118/AOPS003/AOPS019, their parameters, and the CPU
command are in [references/more-families.md](references/more-families.md).

## Checks and Feedback

- Check the source first: prior model success does not prove that messages are
  necessary. Preserve any discovered no-delivery strategy; do not hide it.
- An identical full description or a verified bijective renaming gives an
  equivalence certificate even if graph enumeration times out. For an exact match
  to an already verified object, TEAM replay need not be repeated. With a
  renaming, an existing policy can be cheaply transferred/replayed for new
  history keys; this is not a new strategy search or graph enumeration.
- The physical graph enumerates **all legal joint actions**, including wait,
  with separate time in each vertex. It is not the full graph of text histories.
  Its distance ranks variants; a separate tool-chat verifier checks solvability
  and advantage over **all** allowed no-delivery policies. Those policies keep
  physical signals and waiting.
- A `start` recipe does not tell agents which hidden parameter was selected. For
  comparison, use a full balanced ensemble cycle (`sample_starts`), not a series
  with only one hidden answer. The certificate applies to the full ensemble; a
  conditional subset may make communication unnecessary and requires its own
  check.
- UNKNOWN/timeout is not a graph change or task failure. A partial graph does
  not get zero distance and is not included in automatic ranking.
- Changes to delivery/channels/message limits belong to a separate design.
  Catalog expansion changes only consistent branches in existing domain rules;
  it does not add a new delivery mechanism. The horizon can be changed explicitly.
- For a bad result, first fix a reproducible technical cause: an incorrect
  substitution, inconsistent ranges, a lost horizon/observation, or a search
  limit. For a semantically bad candidate, propose a smaller step on the same
  axis. Preserve the prior report, make one explainable change, and rerun the
  check. After two consecutive failed fixes on one axis, move to another axis or
  leave the result UNKNOWN; do not weaken the criterion to reach the target.

## Output

Save materialized variants, recipes, source hashes, graph summaries, compressed
CPU certificates, and `report.json`. In the short response, state the environments,
the number of genuinely new variants separately from prior starts/renamings, the
selected axes, negative examples, timeouts, and exact scope of the guarantee.
For structural changes, also perform semantic review; `cpu_eligible` does not
mean `full_generation_admission` and does not replace strict V2 for a new
mechanic.

Graph equivalence alone does not prove equal model behavior. Do not transfer
anything to PSRL automatically: the same model/protocol and a verified mapping
of advisor keys are required. The current `transfer.py` checks full description
identity and does not automatically use this skill's certificates.
