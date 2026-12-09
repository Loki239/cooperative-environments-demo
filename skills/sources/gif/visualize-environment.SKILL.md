---
name: visualize-environment
description: Coordinate source-grounded environment visualizations from a supplied filesystem path, including episode replay and GIF or MP4 export. Use for the full workflow; honor requests limited to analysis or design.
---

# Visualize an environment

For this project's website GIF series, use the [accepted object-story standard](../../../docs/visual-style-object-stories.md) and the [ready wide-template workflow](references/wide-template-workflow.md). Reuse the existing wide shell, people, envelopes, mini graph and replay controls. The default is adaptation by one owner, key-frame inspection before encoding, and one combined review when the renderer changes. An unchanged compatible renderer still prepares the new input and checks its key frames before encoding; it needs no new reviewer handoff.

Follow the [portable publication rules](../../../docs/replay-contract.md#portable-publication): Linux/Bash examples, relative source references, and no personal absolute paths in deliverables or generated metadata.

Reuse a compatible renderer; adapt the working shell for an unsupported environment/configuration. Later compatible trajectories render through its standalone command without Codex or model calls. Keep reusable prompts and instructions in English; communicate with the user in their language.

Carry the selected series format through design, implementation and review: wide for object-story GIFs; preserve 720×720 for previously approved square series. See the [replay contract](../../../docs/replay-contract.md) for typography and bounded-preview requirements.

For a visualization about teamwork, use [Showing how a team communicates](../../../docs/replay-contract.md#showing-how-a-team-communicates) during episode selection, design and final review. Select a passage with a readable exchange and its subsequent decision. Verify that a viewer of the exported GIF can tell who proposed what to whom, what was known at that moment, and what the participants eventually did.

## Scene quality and style revisions

The user selected [A: connected outline people and moving messages](../../../docs/visual-style-team.md). For object-story GIFs, the later wide composition places the team and mini graph on the left and the physical world on the right. The earlier foreground-team composition at commit `47442c1` remains a reference for its own series. Show the acting person and affected object using the linked action-attribution conventions. [Style B](../../../docs/visual-style-b.md) is an optional equipment treatment. Preserve approved or already embedded media and their references.

For physical environments, make objects and consequential operations recognizable: an insert enters a seat, a head detaches, a tank fills, or an armature moves. A parameter table, changing status badge or highlighted node alone is not a mechanism animation. Retain tables as optional inspection outside the exported scene. Graph and lever tasks may naturally use abstract geometry.

For an authorized new GSAP renderer or preview, use the [deterministic replay reference](../episode-player/references/gsap-deterministic-replay.md) and consult the official [GSAP Core](../gsap-core/SKILL.md) or [GSAP Timeline](../gsap-timeline/SKILL.md) skill as needed. GSAP is optional; existing compatible renderers and exports must continue to work without it.

Use the current player as evidence of mechanics and information boundaries; honor explicitly recorded style approvals without treating every player detail as approved. Record acceptance separately for the app layout, scene composition, drawing style and motion. When the user requests alternatives, follow the [matched style comparison](../visualization-design/SKILL.md#matched-style-comparisons) workflow; keep candidates out of the current production renderer until a choice is made. This does not add an approval gate to ordinary authorized builds.

The selected aspect ratio applies to media and embedded replay cards, not to the entire surrounding application. Keep playback controls visible next to or above the scene.

## Resolve the request

- `environment_path`: required source directory or environment entry file. Resolve a relative path against the user's working directory internally; report only a repository identifier or relative path. Verify it exists; read applicable project instructions and current source.
- `scenario`: optional selector when a repository contains multiple environments. Infer only when unambiguous. If several candidates remain, ask the user to select one while completing independent repository inspection.
- `episode_path`: optional existing episode record. Prefer the supplied record, then relevant existing records. A source path alone does not supply a model, credentials, or a recorded episode.
- `renderer_dir`: the clean final package; default `envs_vis/<environment-or-config-slug>` under this project. It contains the reusable runtime and `environment-card.md`.
- `output_dir`: generated replay files; default a new `artifacts/<slug>/runs/<episode-id>` directory. This is distinct from the clean package.
- `work_dir`: design/review documents and verification evidence; default `artifacts/<slug>/work`.
- Honor explicit destinations according to their purpose; resolve relative paths against this project root unless the user supplies another base. Keep generated files out of the source environment and clean runtime package. Follow the [contract's layout](../../../docs/replay-contract.md#clean-package-and-output-layout).
- Requested scope: `card`, `design`, `build`, or `export`. Infer it from the user request. A planning request does not authorize implementation. A build request already authorizes routine implementation and design choices; do not insert a mandatory design-approval gate.

The project root is three parent directories above this skill's directory. Resolve development skills, shared scripts, and documentation from that root, not from `environment_path` or the shell's current directory. The finished renderer is independently copyable under the contract's packaging rules. Do not assume a particular environment framework, agent count, language, observation format, or communication topology.

## Coordinate the workflow

Run only the stages required by the request. First find an existing renderer supporting the input. For another compatible episode, reuse its preparation command, inspect this input's key frames, then encode and check the output through [episode-player](../episode-player/SKILL.md). The first artifact is a prepared player/key-frame preview, even for an unchanged renderer; source analysis and concept design do not restart. New/incompatible configurations may require adaptation below.

1. Assign one owner: the coordinator or one `replay-builder`. That owner reuses a current card, checks the relevant source/episode fields, adapts the closest working renderer and inspects the preview. Use [environment-card](../environment-card/SKILL.md) for missing source facts; an ordinary adaptation does not require a separate analyst handoff.
2. With the wide style already selected, record a compact event-to-object mapping and use the [ready template](references/wide-template-workflow.md). No separate concept/design approval or design-review stage is needed. A request for new visual alternatives uses [visualization-design](../visualization-design/SKILL.md); an unresolved source fact gets a targeted investigation.
3. Before encoding, inspect initial, busiest and final frames plus the relevant disclosure/motion boundaries. Fix clipping and false delivery before the first full export. For changed renderers, give one independent reviewer the source mapping, preview frames and player together for a combined fidelity/clarity check using [visualization-review](../visualization-review/SKILL.md). Reuse existing review evidence for an unchanged renderer.
4. The owner fixes concrete findings; recheck only the affected frames or invariants. Export the requested media after this gate passes, then the owner inspects decoded output. Do not start another full design/code/visual review cycle merely because encoding finished. An encoded-media defect gets a targeted fix and check.
5. If publication or environment packaging is requested, run that independent work alongside preview/rendering. Reuse checked packages and their hashes; do not make a GIF-only request rebuild the environment or publish anything.

Keep the same owner and reviewer for corrections. After two failed targeted corrections of the same blocker, diagnose that blocker and report its impact; do not keep circulating the whole task. An unresolved factual or visual blocker still prevents publication.

Custom role names are conveniences, not a prerequisite. If custom roles are unavailable, use ordinary subagents with the relevant skill and the same scoped assignment. If delegation itself is unavailable, do separate analysis and review passes yourself and disclose that the review was not independent.

## Recording and export

Use existing recorded episodes first. If a record is missing, identify the environment's runner and recording interface. Run model inference only when it is within the user's request and a concrete backend and bounded episode count are available; do not start training or a broad evaluation to obtain a demonstration. Continue useful design or adapter work while resolving missing input. Label synthetic fixtures and scripted demonstrations explicitly; never present them as model behavior.

Use the shared [replay contract](../../../docs/replay-contract.md). `scripts/export_episode.py` is the canonical encoder; package an unchanged copy with a new reusable runtime. Per-episode players and exports go to `output_dir`. Export only requested formats; for an unspecified website animation, default to one GIF. A second compatible record normally needs prepare/seek checks, not another full GIF. An export-only request reuses the compatible package without redesigning it.

## Deliverables

Deliver the clean `renderer_dir` with all runtime code/assets, `environment-card.md`, and concise usage/dependency files. Keep `visualization-design.md`, `review.md` and inspection evidence in `work_dir`; keep native records, generated players, media and exporter metadata in `output_dir`. Link the clean folder and separately link requested demonstrations. Give the exact command for a different trajectory with quoted paths, dependency requirements, supported configurations and verified limitations. Follow the replay contract's reuse and copied-package acceptance checks; distinguish tested compatibility from a single successful example. Distinguish prepared files, executed checks, and successful exports. Do not claim cross-environment support from a scenario-specific renderer.
