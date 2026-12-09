# Card input and output

The current project `fast_generate.py prepare --card` loader selects exactly:

```json
{
  "source_id": "CARD_EXAMPLE",
  "title": "Example task",
  "source_pdf_pages": [],
  "source_idea": "The complete enriched scenario goes here."
}
```

Extra top-level fields are discarded. Keep all goal, role, observation, communication and assumption details **inside `source_idea`**. Preserve its existing string or object type: append concise clarification sections to a string, or refine/add descriptive entries in an object. Preserve explicit requirements; editing prose is allowed, changing their meaning is not. Keep source facts distinguishable from added assumptions. Do not recursively wrap an already enriched card in another full copy.

For a canonical card, copy `source_id`, `title` and `source_pdf_pages` unchanged, preserving their JSON types and values. Original non-English wording may remain as source material; newly authored additions are English. Retain the original file separately. If an input has relevant source facts outside these four keys, incorporate them into `source_idea` during normalization rather than dropping them.

For prose or noncanonical JSON, build the four-field wrapper first. Use a user-provided ASCII ID, or a short filesystem-safe ASCII slug derived from the topic. Use an English title. Set `source_pdf_pages` to `[]` when there is no actual PDF-page provenance; never invent pages. Place the supplied scenario in `source_idea`, preserving the source wording, and record its user-supplied origin there. The editor adds English clarification.

One useful addition for a repair card is: “After the technician opens the housing, the diagnostic operator observes the reading and tells the technician which part it identifies.” This is valid only when compatible with the source. It clarifies who learns what and whose choice changes without specifying a state machine, horizon or success certificate.

The output is a generator input, not a subject contract. No automatic generator call is needed. Use `--card` for the later handoff; `--source-id` loads the catalogue original and loses these edits. Determine the runtime from the current `generate-environment` skill, not a pinned checkout path in this reference.
