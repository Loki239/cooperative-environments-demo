# Subject Requirements and Equivalent Execution

Before `prepare`, create a `subject_contract.json` independently of any generated answer. Extract the material operations, events, and constraints from the source card and user requirements, then bind them to the future field and action names. This is part of formalizing the source; it is not proof that natural-language meaning was translated correctly. Do not select only the properties that happen to fit a generated world. Describe any card change separately. A direct user requirement cannot be weakened.

The contract is required for every new v6 chain and may not have an empty `checks` list. Freeze it by hash before base generation. Include it in every request, check it before `frozen_base.json`, and check it again on final candidates. In mode 2, check every candidate after the actual tool-owner assignment. A failure or unresolved `UNKNOWN` blocks admission to chat-policy search. For a genuine CPU timeout only, [Astra timeout review](timeout-review.md) may grant scoped operational continuation while preserving the original CPU UNKNOWN and its unverified properties. Historical chains remain historical; they do not inherit this guarantee automatically.

## Format

Expressions use native JSON WorldSpec syntax, not Python. The root has exactly `version="subject-requirements-v1"` and a nonempty `checks` array. Every check has `id`, `basis` (a quotation or other source), `phase` (`base`, `final`, or `both`), `kind`, and the fields for that kind:

| Kind | Fields | Meaning |
|---|---|---|
| `reachable` | `predicate` | The event or state is reachable in every instance in the declared scope. |
| `invariant` | `predicate` | The predicate holds in every reachable state, including terminal states. |
| `barrier` | `actions`, `requires` | Before each permitted action in `actions`, `requires` already holds. |
| `transition` | `actions`, `when`, `ensures` | Every permitted action in `actions`, when `when` holds, makes `ensures` hold in the next state. |
| `available` | `actions`, `when`, `ensures`; optional `actor` | When `when` holds, a permitted action in `actions` exists whose result satisfies `ensures`, while other actors wait. |

Without `actor`, `available` searches for any actual owner; with `actor`, it checks only that actor. It does not promise that the call succeeds when simultaneous actions conflict. Checks include guards, effect domains, and invariants, not just whether an action name appears in a menu. For `barrier`, `transition`, and `available`, the condition must be reachable in every declared instance. Otherwise the check reports an infeasible requirement. If conditions vary by configuration, declare separate scopes; never silently skip an unreachable required operation.

Example: the button holder can leave, and leaving closes the door.

```json
{
  "version": "subject-requirements-v1",
  "checks": [
    {
      "id": "holder_can_leave",
      "basis": "The button holder can leave the button; the door closes",
      "phase": "both",
      "kind": "available",
      "actor": "A",
      "actions": ["leave_button"],
      "when": {"eq": [{"var": "holder"}, "A"]},
      "ensures": {"eq": [{"var": "door"}, "closed"]}
    },
    {
      "id": "leaving_closes_door",
      "basis": "Leaving the button always closes the door",
      "phase": "both",
      "kind": "transition",
      "actions": ["leave_button"],
      "when": {"eq": [{"var": "holder"}, "A"]},
      "ensures": {"eq": [{"var": "door"}, "closed"]}
    }
  ]
}
```

For an event such as enemies returning, declare a `reachable` check for the event and a separate `barrier` that prevents use of a potion before it. If the event is absent from state, reject the formalization instead of silently simplifying the story. The reviewer must confirm that the selected field really represents the source event.

## Mode 1 readouts and stage order

Each new chain's frozen `decision_stages` entry must include `success_predicate`, describing a successful physical result, not an attempt or a phase number. For each stage, define the hidden parameter, private readout, observer, measurement action, decision actions, and prior stages. The SMT checker looks for a reachable pair of states that differ only in the tested cause but produce different readouts for the same measurement. This establishes that a discriminating measurement exists; it does not prove that the instrument is correct in every physical state or that a successful policy must use it.

The final checker verifies that every stage's successful result is reachable and that the next readout cannot occur before the prior stage succeeds. It checks every legal prefix, including losing prefixes. An attempt alone is not success; a simultaneous prior action does not count as having succeeded earlier. The checker compares each witness and counterexample against the runtime at every step, including state, reward, and observations. Any mismatch prevents a positive result.

Declare the scope explicitly:

- `readout_contexts="defaults"` retains the previous check with all other causes at their defaults.
- `readout_contexts="all_declared"` repeats it for every represented context of the other parameters.
- `ordering_scope="goal_reaching"` checks order on successful paths.
- `ordering_scope="all_legal_prefixes"` forbids an early readout on every legal prefix before termination or horizon.

For example, `e009_behavior_contract.requirements()` declares six readouts over a 16-instance grid with horizon 40, including an early scan by a batch scanner. This is an explicit contract, not an automatically generated action graph. An empty stage list in a legacy v1 contract means these requirements are absent; it does not replace the required subject checks for new chains.

The narrow existing E009 checker, `research/world_synthesis_prototype/e009_source_contract.py`, verifies six properties of the three-module hybrid/diamond-join E009 over 16 source instances and specified reachable contexts: initial privacy, functional scanner, late access, inspection, repair, and final activation. This is not a full state-space search or a general checker for every E009 card. Use it only within its declared scope. Otherwise preserve the requirements for a separate semantic review. Never edit a generator answer to make it pass.

## Execution and guarantee scope

- State, guards and effects, simultaneous writes, observations, reward, termination, and horizon come from the same WorldSpec given to the model.
- Replay every SMT witness and counterexample against each state of runtime `World` and the shared model dispatcher `ChatWorld`, including rewards and observations. A discrepancy means checker error or `UNKNOWN`, not evidence that the generator is wrong.
- Physical properties cover all legal physical calls. A send-message action is projected to `wait` only where `ChatWorld` itself does that. Channels, delay, message limits, and strategies are checked separately using real `tool_chat`. An ideal TEAM is a diagnostic upper-bound model only.
- Final admission uses the actual chat horizon. A certificate cannot be transferred to a different scheduler, dispatcher, or physical runtime without an adapter, equivalence tests, and a fresh check.
- For a base, check the full finite grid up to 64 instances. Mode 1 final checks use the new grid with prior defaults; mode 2 checks the declared source grid. This does not certify every future procedural variant. Time or grid limits produce CPU `UNKNOWN`, never CPU `PASS`; a separately recorded Astra decision does not change that result.
- Store hashes of the world, requirements, grid, horizon, and checker code. A code change requires a new check; never rewrite a frozen result.

To check a saved world independently, write to a new report file:

```bash
cd "$GEN_REPO"
"$GEN_PYTHON" -m research.world_synthesis_prototype.subject_validation \
  --world WORLD.json --requirements subject_contract.json --phase final \
  --seconds 60 --out NEW_REPORT.json
```

The complete sequence is: source description → subject requirements → base generation and subject CPU gate → freeze → selected adaptation → subject and successful-order gates → existing physical/information checks → real chats → separate semantic review. A predicate set cannot automatically prove the entire meaning of a card.
