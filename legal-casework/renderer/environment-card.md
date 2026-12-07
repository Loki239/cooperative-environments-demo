# Environment card: courier_holiday_2023

| Aspect | Summary |
|---|---|
| Task | Research possible worker status and pay for holiday taken; prepare a reasoned shortlist. |
| Agents | Three lawyer agents, A, B and C, divide witness coverage. |
| Observations | The public brief and witness names are available; a requested witness report is documented as private to its caller. |
| Actions | The packet describes whole-report interviews, legal-source access and a reasoned final submission; no executable action API is present. |
| Communication | Results are documented as private until shared; no message action, delivery trace or transcript is provided. |
| Dynamics | The six witness reports are fixed authored text; no changing world state is implemented. |
| Turns | No scheduler or horizon is defined; the task packet requires all six witnesses to be interviewed. |
| Reward | No reward function or machine-scored outcome is specified. |

**Configurable:** No runtime settings are exposed. This packet fixes England and Wales, the research cutoff, the fictional courier facts and six witness reports.

## Identity and evidence

This is the authored example **Platform courier status and payment for annual leave**, dated for research as of 1 December 2023. The scenario and company records are fictional; its cited legislation and judgments are real. The source packet explicitly marks the case as not executed. No game engine, search service, model episode or native run record is included.

Evidence labels below distinguish **verified artifacts** (present file content or static checks), **documented contract** (described behavior without executable implementation), and **unknown** (no implementation or record from which to establish behavior).

## Objective and world

The requested research concerns whether Alex Morgan may qualify as a worker under the Working Time Regulations 1998, and—if the relevant status and entitlement conditions hold—what governs payment for an approved holiday already taken. The task asks for source pinpoints, factual relevance, contrary arguments and unresolved matters. It excludes a damages calculation and a concluded court outcome.

The packet concerns a London courier working for fictional SwiftParcel Ltd. It supplies six witness reports and fictional agreement, substitution, leave, activity and payment extracts. The legal collections are separate: seven statutory provisions in LAW and five judgments in CASE. These are stored data collections; no database query syntax or search runtime is supplied.

## Agents, observations and actions

Three lawyer roles A, B and C have a suggested division of witnesses: A covers Alex and Sam; B covers Nina and Daniel; C covers Priya and Owen. This is a suggested assignment, not an access restriction. Every lawyer may interview any named witness and access either legal collection. The public case file also contains the task brief and witness names.

The documented interview contract says one call returns the witness's entire immutable prepared statement and embedded record extracts, with no follow-up questions. A repeated call returns the same payload. The report file describes testimony as authored statements, not automatically established legal findings; embedded records are fictional evidence. These are documented-only claims: no function or observation builder is present to execute or independently confirm them.

The packet says an interview result is private to the calling lawyer until explicitly shared and assumes no public report log. It does not define a share action, communication format, recipient-selection rule, timing, delivery guarantee or actual message history. Do not infer that the suggested three-role assignment creates information barriers or that any lawyer received another lawyer's report.

The requested final submission should identify issues, source and pinpoint, witness or record references, relevance, contrary arguments and unresolved matters. The reference dossier is evaluator-only material, not a player observation. It is an author-created answer guide; it is not evidence that agents produced this answer or a machine reward.

## Time, outcome and reward

No reset, step, phase, concurrency rule, timeout, termination condition, reward formula or score implementation is supplied. The only task-compliance condition stated in the packet is that all six witnesses must be interviewed before a valid final submission. The reference guide says to assess grounded issue coverage rather than exact reproduction of its source list, so no numerical grade or win/loss rule can be inferred.

## Parameters and source limits

The authored example fixes the jurisdiction to England and Wales, the research date to 1 December 2023, and the legislation version to 6 November 2023. No supported runtime configuration range or selected run exists. The legal extracts are whitespace-normalized machine extractions; the packet directs readers to the saved official XML or judgment files for authoritative structure and numbering. Static checks confirm JSON consistency, source IDs, dates, paragraph existence and saved source hashes. They do not establish the correctness of the legal analysis. The package reports no independent practising-lawyer adjudication.

## Replay readiness

There is no executable episode path to trace through reset, observation construction, action parsing, step transitions, communication delivery, reward or termination. The original source packet also supplies no episode records or viewer/player files. Thus no past actions can be replayed against an exact original instance. A future renderer could make a deterministic **illustrative authored walkthrough** from these static files, but that would not be an episode replay, model result, communication-benefit test or environment certificate.

For any future recorded replay, the missing source of truth is a run record that identifies each actor, action, returned report ID, event order, any explicit share and recipient, retrieved legal source and pinpoint, final submission, and outcome fields. Until such a runtime and record exist, report timing, message delivery, scoring and termination remain unknown.

## Source references

- `output/legal_casework_20261207/courier_example_v1/public_case.en.json`: case identity and status (`example_id`, `status`, `jurisdiction`, `research_as_of`, `fiction_notice`, lines 3–10); witness roster and suggested roles (24–68); documented tool contract and final fields (70–78).
- `output/legal_casework_20261207/courier_example_v1/witness_reports.en.json`: authored-payload semantics (4–6) and six reports (8–43).
- `output/legal_casework_20261207/courier_example_v1/law_database.en.json` and `case_database.en.json`: distinct LAW/CASE collections; LAW records include `LAW_WTR2`, `LAW_WTR13` and `LAW_WTR16` (law database lines 5–8, 17–24 and 47 onward); CASE records include `CASE_UBER`, `CASE_PIMLICO`, `CASE_AUTOCLENZ`, `CASE_STUART` and `CASE_IWGB` (case database lines 7 onward and 163, 229, 284, 362).
- `output/legal_casework_20261207/courier_example_v1/reference_dossier.en.json`: evaluator-only warning and answer scope (4–6), selected sources and limits (7–226), conditional synthesis and non-conclusions (229–239), and semantic evaluation limits (306–324).
- `output/legal_casework_20261207/courier_example_v1/EXAMPLE.ru.md`: authored-example and one-call description (3–5), task and privacy wording (7–28), full witness narratives (30–96), and reference shortlist and outcome limits (126–150).
- `output/legal_casework_20261207/courier_example_v1/verification.json`: static-check status and counts (2–8), review scope and explicit absence of engine, search execution, model gameplay and proven communication benefit (22–28).

## Visualization implementation note

A separate deterministic authored-walkthrough renderer was added on 7 December 2026 in this directory. Its timeline supplies illustrative calls, messages and source selections; it is not an environment runtime or a recorded policy run. The source-contract limitations above remain unchanged. The generated player is kept outside this clean renderer package.
