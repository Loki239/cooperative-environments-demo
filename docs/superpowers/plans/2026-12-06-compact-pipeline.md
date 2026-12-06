# Compact pipeline implementation plan

Goal: the entire pipeline fits a desktop viewport with an independent right detail panel and model colors.
Spec: ../specs/2026-12-06-compact-pipeline.md.

- [x] Root: verify actual model metadata, add models/modelScope plus per-node model/modelLabel/shortTitle to exporter/data; RED→GREEN data mapping test (7 tests PASS).
- [x] UI worker: replace list with compact DOM-button/SVG graph, small toolbar/visible legend and independent right scrolling; preserve existing interaction functions. Add viewport/model-color assertions before implementation.
- [x] Root: inspect desktop/mobile screenshots, verify all 21 source-defined edges and node visibility, run affected tests and independent review. Screens checked at 1280×720, 1366×768 and 1440×900. All 63 tests pass: 42 JS, 3 catalog, 7 data and 11 UI. The 520px desktop minimum height safely allows page scrolling in unusually short windows.
- [ ] Root: publish to existing GitHub Pages; verify public files/interactions and update research state.

Ownership: UI worker owns generation/index.html/styles.css/app.js and verification/generation-ui.test.py. Root owns exporter/data, provenance checks, docs and publication. Source artifacts remain immutable; raw prompt whitespace is intentional.
