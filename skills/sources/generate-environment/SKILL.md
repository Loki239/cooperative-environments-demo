---
name: generate-environment
description: "Use when creating a new cooperative communication environment in this project with its default generation procedure, or when the user explicitly selects this procedure. Do not use for status checks, idea reviews, gameplay, or continuation of a run owned by another protocol."
---

# Generate an Environment

This is the project-owned default procedure for generating a new cooperative communication environment. It is maintained in this project and reflects its current approved defaults: five global repairs, English authored requests and answers, and actor capacity up to ten.

## Use this skill for

- A new environment when no other procedure has been selected.
- A new environment when the user explicitly asks for this project-owned procedure.

Route an explicitly selected B2, `generate-with-critic`, `staged-deep-v1`, or legacy `comm-env-fast` task to that procedure. A saved run belongs to its original manifest and runtime: inspect those before continuing it, and do not transfer its prompt, return counter, or frozen files into a new chain. Status checks, idea reviews, and gameplay do not start generation.

## Before preparing a run

Read the bundled [end-to-end procedure](references/procedure.md) and [subject-check specification](references/subject-checks.md). Use [runtime setup](references/installation.md) if the configured runtime is unavailable. These English references are the complete operational instructions; no external skill or website is needed.

Before the first model request, record the source requirements: the goal, termination conditions, actor functions, when information becomes available, and permitted adaptations. Keep user requirements distinct from card conditions and generator constraints. Direct user requirements are hard requirements. Do not change the main task on the user's behalf.

Prepare a nonempty `subject_contract.json` from the source card and user requirements before generating a base. The contract is frozen by hash, included in generation requests, and checked before base freeze and on final candidates. See the subject-check specification for the supported JSON format, the guarantees it can establish, and its limits.

## Run policy

- New authored requests, answers, titles, explanations, and feedback are in English. Use ASCII IDs. Preserve source cards, verbatim quotations, and frozen historical artifacts unchanged. The English requirement is checked as content policy; CPU validation does not certify grammar.
- Use **`gpt-6.2-sol` for generation, repairs and the ordinary semantic review**. Keep ordinary semantic review at its existing point. The sole additional reviewer is **`gpt-6.2-astra` after a genuine CPU timeout**, following [timeout review](references/timeout-review.md). For generator calls, explicitly select Sol in a fresh context (`fork_turns="none"`) and give the caller only the prepared request path.
- The runtime prepares requests and performs CPU checks; it does not call a model. Do not add a general timeout to model calls. CPU search budgets are separate and remain enforced.
- New chains allow at most **five additional generator responses across the entire chain**, including the base stage. A repair does not reset at a new stage or agent. The run manifest records `returns_max_global` and `returns_used`; preserve used repairs when a limit is explicitly updated. Historical runs keep their manifest limit unless the user authorizes a change.
- The default communication profile is `tool_chat` in both modes. `legacy_ideal` is an explicitly selected diagnostic only. Mode 2 always uses `tool_chat`.
- Keep CPU results, subject checks, communication checks, and semantic review as separate statuses. Preserve raw CPU `UNKNOWN`. After a genuine CPU timeout, Astra may give a scoped operational `PASS` or concrete `REPAIR_REQUIRED` feedback; a critic call does not consume a repair. Other incomplete or unsupported checks remain stopped. Astra approval does not become a CPU certificate and does not skip remaining gates.

## Next steps

Follow the [end-to-end procedure](references/procedure.md) for mode selection, runtime commands, model-call and repair handling, CPU gates, semantic review, and final reporting. Do not launch Qwen evaluations, server jobs, critics other than the timeout reviewer, new audits, demos, visualizations, or automatic graph generation without a separate request.
