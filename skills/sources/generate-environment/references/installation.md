# Local Runtime Setup

The project-owned skill uses a configured local runtime checkout named by `GEN_REPO`. Treat that checkout as the operational source. Do not select a similarly named script from the research project or substitute a moving branch.

## Configured runtime

For this installation, set:

```bash
export GEN_REPO="/path/to/installed/runtime"
export GEN_PYTHON="$GEN_REPO/.venv/bin/python"
export GEN_SCRIPT="$GEN_REPO/data/skills/comm-env-fast/scripts/fast_generate.py"
```

The runtime uses Python 3.12.14 and `z3-solver==5.3.3.0` in its own virtual environment. Do not copy `.venv` between machines. The local runtime contains the English prompt policy, five-global-repair policy, and approved actor-capacity update. It is separate from the main research checkout.

The runtime package includes `research/world_synthesis_prototype`, `research/environment_catalogue`, `research/communication_profiles`, `research/procedural_generation`, `data/environment_catalogue`, and `data/skills/comm-env-fast`, plus the root `requirements-cpu.txt` and package initializers. The full `world_synthesis_prototype` package is needed because the CLI hashes its non-test modules. The generator does not require PyYAML. Importing the local JSON-schema helper does not itself call a network service or model.

## Preflight

Run these checks before preparing a chain. They inspect versions and CLI options only; they do not call a model or generate a world.

```bash
"$GEN_PYTHON" -c 'import sys,z3; print(sys.version); print(z3.get_version_string())'
"$GEN_PYTHON" "$GEN_SCRIPT" --repo "$GEN_REPO" prepare --help
"$GEN_PYTHON" "$GEN_SCRIPT" --repo "$GEN_REPO" prepare-review --help
"$GEN_PYTHON" "$GEN_SCRIPT" --repo "$GEN_REPO" apply-review --help
```

Confirm that the reported Python and Z3 versions match the installed runtime record. If the Python executable, dependency, or runtime checkout is missing, stop and restore the project-configured runtime before continuing. Do not send an installation failure to the generator as a mechanics error.

The CLI prepares requests and runs CPU checks. It does not execute external model calls. Generation, repairs and ordinary semantic review use `gpt-6.2-sol`. The user-approved timeout reviewer uses `gpt-6.2-astra` in a fresh context; see [timeout review](timeout-review.md). Generator stages use fresh contexts; semantic review stays at its existing point in the current review context. New requests and answers are authored in English.

## Timeout-review runtime extension

The operational extension is distributed with this skill as [an additive runtime patch](timeout-review-runtime.patch), with exact before/after file hashes in [its manifest](timeout-review-runtime.json). It adds prepared review requests, immutable decision receipts, and continuation through the remaining CPU gates. Editing this skill alone does not grant those capabilities to an older CLI.

Before applying the patch to another installation, compare its files with the manifest. Apply it only to the recorded baseline; if the after hashes already match, the extension is already installed. An incompatible checkout requires reconciliation and testing, not a forced patch. Preserve existing English-language, five-repair and actor-capacity changes.

```bash
git -C "$GEN_REPO" apply --check "$GEN_SKILL/references/timeout-review-runtime.patch"
git -C "$GEN_REPO" apply "$GEN_SKILL/references/timeout-review-runtime.patch"
```

Set `GEN_SKILL` to this installed skill directory before using these commands. Run the extension's included tests and the CLI preflight after installation. Keep old completed chains unchanged; this extension is for the explicitly selected workflow, not for relabelling historical results.

```bash
"$GEN_PYTHON" -m unittest discover \
  -s "$GEN_REPO/research/world_synthesis_prototype" -t "$GEN_REPO" \
  -p 'test_*timeout*.py'
```

## Runtime provenance

The exact archived source, pin, and local-change records are kept in the project provenance files. They are retained for auditability and are not an operational dependency. Keep the configured runtime at its pinned, locally verified revision. Do not replace it with an unreviewed download or rewrite frozen runs to match a changed runtime.
