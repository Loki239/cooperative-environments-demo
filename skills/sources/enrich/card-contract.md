# Card input and output

The `fast_generate.py prepare --card` loader selects exactly:

```json
{
  "source_id": "CARD_EXAMPLE",
  "title": "Example task",
  "source_pdf_pages": [],
  "source_idea": "The complete enriched scenario goes here."
}
```

Extra top-level fields are discarded. Keep all goal, role, observation, communication, assumption and material caveat details **inside `source_idea`**. Preserve its string or object container type. Do not recursively wrap an already enriched card in another full copy.

## Russian input, English output

The original card and explicit constraints may be Russian. Preserve the original verbatim in separate source artifacts. The enriched card must be entirely English in its human-readable content: translate its title, scenario, descriptive object keys, constraints and any source quotations instead of embedding untranslated Russian passages. Keep identifiers, tool names and other exact literals unchanged where translating them would alter the task. Label translated quotations as translations when used as quotations.

Copy canonical `source_id` and `source_pdf_pages` unchanged, preserving their JSON types and values. The title is translated faithfully rather than compared byte for byte. Preserve every explicit requirement, prohibition, number and timing condition during translation. Distinguish firm commitments from tentative brainstorming alternatives: the editor may select one compatible interpretation and complete its missing core choices, labelling those choices as added assumptions. Relevant source facts outside the four keys must be incorporated into `source_idea` rather than dropped. The critic's report and the editor's change log are also entirely English.

For prose or noncanonical JSON, build the wrapper first. Use a user-provided ASCII ID, or a short filesystem-safe ASCII slug derived from the topic. Use `source_pdf_pages: []` without genuine PDF provenance; never invent pages. Record the user-supplied origin. Keep the raw source during normalization; the editor, not the coordinator's wrapper, concretizes the task and produces the full English output.

One possible clarification for a repair card is: “After the technician opens the housing, the diagnostic operator observes the reading and tells the technician which part it identifies.” Use this only when compatible with the source. It clarifies who learns what and whose choice changes without specifying a state machine, horizon or success certificate.

The output is a generator input, not a subject contract. Resolve the main objective, final deliverable, objects, role functions, available information, meaningful actions and success criterion inside `source_idea`. Leave routine numerical tuning and executable rules to the generator. Preserve material limitations in the card itself, not only in `changes.md` or the critique. Use `--card` for the later handoff; `--source-id` reloads the original and loses these edits. Determine the runtime from the current `generate-environment` skill. This workflow does not launch it.
