# Pipeline explorer implementation plan

> For agentic workers: implement the bounded tasks below using the approved design and verification-before-completion.

Goal: publish current source-grounded generation flow at the existing `/generation/`, with clickable description/prompt/real example.
Architecture: buildless HTML/CSS/JS reading `generation/data/pipeline.json`; lazy text artifact loads. No new dependency or experiment.
Spec: `docs/superpowers/specs/2026-12-06-pipeline-explorer.md`; shared schema: `docs/superpowers/specs/pipeline-data-contract.json`.

## Global constraints

- Preserve existing site audience, URLs and other sections. Archive prior B2 v6 at generation/archive/b2-v6/.
- Russian descriptions; exact historical prompt/output bytes remain unchanged. Current unsent requests, historical sent requests and CPU outputs carry distinct labels.
- No model generation/inference/CPU search; only export and bounded verification of existing files.
- No credentials, transport identities or internal reasoning in public artifacts.
- Keyboard, mobile at 390px, long prompts and direct `#stage=ID&tab=prompt` links supported.

## Review focus

Current code vs older executed examples; exactness of model input including wrappers/schema; missing latest-stage model run; branches for timeout vs repair; malformed hashes/failed fetch/racing artifact loads.

## Task 1 — Evidence and export

Owner data worker: `generation/data/`, `scripts/export_generation_data.py`, `verification/generation-data.test.py`.
Consumes current minimal pipeline sources and saved Sol A chain(s), read-only. Produces schema-defined `pipeline.json`, byte-exact task artifacts and source provenance.
- [x] Add failing integrity test: all nodes have descriptions/inputs/outputs, prompt/example representations; referenced assets exist and match SHA-256; latest behavioral stage explicitly has no fresh model run.
- [x] Implement export and node copy from verified sources. Tests exclude known transport metadata and secret patterns. CPU nodes clearly have no LLM prompt.
- [x] Run data integrity test and compare exported exact text with original source bytes.

## Task 2 — Interactive page

Owner UI worker: `generation/index.html`, `generation/styles.css`, `generation/app.js`, `generation/archive/`, homepage generation teaser only (`index.html`, `generation-preview.css`), `verification/generation-ui.test.py`.
Consumes shared JSON schema; root/data worker provide data independently. Produces accessible diagram+detail panel and historical link.
- [x] Add failing browser checks of node selection, tabs, reload/deep links, copy/download and long content/no horizontal overflow.
- [x] Archive old page/styles with repaired relative navigation. Implement static shell, node map and detail tabs. Use textContent for artifacts; no raw HTML rendering.
- [x] Update homepage teaser to current version without changing other sections.
- [x] Run tests with completed exported data on desktop/mobile and inspect screenshots.

## Task 3 — Integrate, review, publish

Owner root; independent reviewer reads final diff and data provenance.
- [x] Run existing verification plus new tests, inspect browser screenshots and link checks.
- [x] Resolve material review findings and re-run affected tests.
- [ ] Check remote main hasn't changed, commit and publish via existing GitHub Pages main. Verify public asset SHA-256 and live interactions.
- [ ] Record outcome, observed time and source report in research RESEARCH_STATE.md without touching experiments.

## Verification and decisions

- 42 existing JS tests, 3 catalogue tests, 6 data/provenance tests and 8 browser tests pass; 47 local HTML links resolve.
- Independent review found artifact base-path errors, ambiguous protocol-version wording and omitted error transitions. Corrected and checked in the final suite.
- Root additionally separated terminal source conflict from budget waiting; the regression test failed before the new terminal branch and passed afterward. Its real example is the saved author-volleyball source-conflict adjudication, explicitly without an independent CPU certificate.
- Current prepared inputs persist in repository fixtures; exact model prompt/output/schema bytes stayed unchanged during prose editing.
- Native worktree creation did not return; execution uses a separate shared clone on a dedicated branch. Publication remains the existing GitHub Pages main branch.
