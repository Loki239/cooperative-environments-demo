"""Finite CPU checker for the authored Barton/Gibson teaching example."""

import copy
import json
import re
from collections import Counter
from pathlib import Path

HERE = Path(__file__).parent
TOKEN = re.compile(r"[A-Za-z0-9]+")


def _tokens(text):
    return Counter(TOKEN.findall(text.lower()))


def _ranked_ids(query, corpus):
    query_tokens = _tokens(query)
    ranked = []
    for order, record in enumerate(corpus):
        document = _tokens(record.get("title", "") + " " + record.get("text", ""))
        score = sum(count * document[token] for token, count in query_tokens.items())
        if score:
            ranked.append((-score, order, record["id"]))
    return [record_id for _, _, record_id in sorted(ranked)]


def verify(trace, groundtruth, corpus, public):
    """Return errors, common issue score, search results, and acceptance."""
    errors, searches = [], []

    def error(code, message, seq=None):
        item = {"code": code, "message": message}
        if seq is not None:
            item["seq"] = seq
        errors.append(item)

    events = trace.get("events") if isinstance(trace, dict) else trace
    if not isinstance(events, list):
        events = []
        error("malformed_trace", "Trace must be a list of serialized actions.")

    actors = set(public.get("roles", {}))
    facts = {record["id"]: record for record in groundtruth.get("facts", [])}
    laws = {record["id"]: record for record in corpus}
    all_refs = facts | laws
    knowledge = {actor: set() for actor in actors}
    for ref, fact in facts.items():
        if fact.get("owner") in knowledge:
            knowledge[fact["owner"]].add(ref)
    rules = groundtruth.get("rules", {})
    passed_issues, submitted = set(), False
    protocol = public.get("protocol", {})
    cap = protocol.get("action_cap", 30)
    cutoff, event_date = public.get("research_cutoff", ""), public.get("event_date", "")

    def legal_source(ref):
        record = laws.get(ref)
        if record is None:
            return False
        available = record.get("available_on")
        if not isinstance(available, str) or available > cutoff:
            return False
        if record.get("kind") == "statute" and record.get("effective_on") != event_date:
            return False
        return True

    def check_refs(refs, actor, seq, purpose):
        if not isinstance(refs, list):
            error("malformed_references", f"{purpose} refs must be a list.", seq)
            return False
        ok = True
        for ref in refs:
            if not isinstance(ref, str) or ref not in all_refs:
                error("unknown_reference", f"Unknown reference {ref!r}.", seq)
                ok = False
            elif ref not in knowledge.get(actor, set()):
                code = "reference_not_known_by_submitter" if purpose == "dossier" else "reference_not_known_by_sender"
                error(code, f"{actor} does not know {ref} at this action.", seq)
                ok = False
        return ok

    def grade_dossier(dossier, seq):
        if not isinstance(dossier, dict):
            error("malformed_dossier", "Submit requires a dossier object.", seq)
            return set()
        if set(dossier) != {"entries", "amounts_pence", "gap_codes"}:
            error("malformed_dossier", "Dossier keys must be exactly entries, amounts_pence, and gap_codes.", seq)

        total, good = len(rules), set()
        entries = dossier.get("entries")
        seen = set()
        if not isinstance(entries, list):
            error("malformed_entries", "Dossier entries must be a list.", seq)
            entries = []
        for entry in entries:
            if not isinstance(entry, dict) or set(entry) != {"issue", "decision", "refs"}:
                error("malformed_issue_entry", "Each issue entry must contain exactly issue, decision, and refs.", seq)
                continue
            issue = entry["issue"]
            if not isinstance(issue, str) or issue not in rules:
                error("unexpected_issue", f"Unexpected issue {issue!r}.", seq)
                continue
            if issue in seen:
                error("duplicate_issue", f"Issue {issue} appears more than once.", seq)
                continue
            seen.add(issue)
            rule = rules[issue]
            decision_ok = entry["decision"] == rule["decision"]
            if not decision_ok:
                error("incorrect_decision", f"Issue {issue} needs decision {rule['decision']!r}.", seq)
            refs = entry["refs"]
            refs_ok = isinstance(refs, list) and all(isinstance(ref, str) for ref in refs)
            if not refs_ok:
                error("malformed_references", f"Issue {issue} refs must be a string list.", seq)
                refs = []
            if len(refs) != len(set(refs)):
                error("duplicate_reference", f"Issue {issue} repeats a reference.", seq)
                refs_ok = False
            known_ok = check_refs(refs, "A", seq, "dossier")
            cited = set(refs)
            allowed = [set(option) for option in rule.get("reference_options", [])]
            refs_match = any(option <= cited for option in allowed)
            if not refs_match:
                error("unsupported_references", f"Issue {issue} lacks a sufficient rubric reference set.", seq)
            if decision_ok and refs_ok and known_ok and refs_match:
                good.add(issue)

        for issue in rules.keys() - seen:
            error("missing_issue", f"Dossier is missing issue {issue}.", seq)

        amounts = dossier.get("amounts_pence")
        expected_amounts = groundtruth.get("amounts_pence", {})
        if not isinstance(amounts, dict):
            error("malformed_amounts", "amounts_pence must be an object.", seq)
            amounts = {}
        if set(amounts) != set(expected_amounts):
            error("incorrect_money_fields", "Money keys must exactly match the rubric.", seq)
        for key, expected in expected_amounts.items():
            value = amounts.get(key)
            if type(value) is not int:
                error("money_must_be_integer", f"Money field {key} must be an exact integer number of pence.", seq)
            elif value != expected:
                error("incorrect_money", f"Money field {key} does not match the cited packet arithmetic.", seq)

        gaps = dossier.get("gap_codes")
        required_gaps = groundtruth.get("required_gap_codes", [])
        if not isinstance(gaps, list) or not all(isinstance(gap, str) for gap in gaps):
            error("malformed_gap_codes", "gap_codes must be a string list.", seq)
        else:
            if len(gaps) != len(set(gaps)):
                error("duplicate_gap_code", "gap_codes contains a duplicate.", seq)
            if set(gaps) != set(required_gaps):
                error("incorrect_gap_codes", "gap_codes must exactly match the material rubric gaps.", seq)
        return good

    action_keys = {
        "search": {"seq", "actor", "action", "query"},
        "read": {"seq", "actor", "action", "refs"},
        "message": {"seq", "actor", "action", "to", "text", "refs"},
        "submit": {"seq", "actor", "action", "dossier"},
    }
    for index, event in enumerate(events):
        if index >= cap:
            error("action_limit_exceeded", f"Trace exceeds the {cap}-action cap.", index + 1)
            break
        if not isinstance(event, dict):
            error("malformed_action", "Each event must be an object.", index + 1)
            continue
        seq, actor, action = event.get("seq"), event.get("actor"), event.get("action")
        if type(seq) is not int or seq != index + 1:
            error("sequence_mismatch", f"Expected exact serial seq {index + 1}.", index + 1)
        if submitted:
            error("event_after_submit", "Submit is terminal; no later action is allowed.", index + 1)
            if action == "submit":
                error("multiple_submit", "A may submit only once.", index + 1)
            continue
        if not isinstance(actor, str) or actor not in actors:
            error("unknown_actor", f"Unknown actor {actor!r}.", index + 1)
            continue
        if not isinstance(action, str) or action not in action_keys:
            error("unknown_action", f"Unknown action {action!r}.", index + 1)
            continue
        if set(event) != action_keys[action]:
            error("malformed_action", f"{action} action has missing or unexpected fields.", index + 1)
            continue

        if action == "search":
            if not isinstance(event["query"], str):
                error("malformed_search", "Search query must be text.", index + 1)
            else:
                searches.append({"seq": index + 1, "actor": actor,
                                 "results": _ranked_ids(event["query"], corpus)})
        elif action == "read":
            refs = event["refs"]
            if not isinstance(refs, list) or not refs:
                error("malformed_read", "Read requires a nonempty refs list.", index + 1)
                continue
            ok = True
            for ref in refs:
                if isinstance(ref, str) and ref in facts:
                    if facts[ref].get("owner") != actor:
                        error("read_not_permitted", f"{actor} cannot directly read private record {ref}.", index + 1)
                        ok = False
                elif isinstance(ref, str) and ref in laws:
                    if not legal_source(ref):
                        code = "invalid_statute_date" if laws[ref].get("kind") == "statute" else "invalid_source_date"
                        error(code, f"Legal source {ref} is outside the frozen date boundary.", index + 1)
                        ok = False
                else:
                    error("unknown_reference", f"Unknown reference {ref!r}.", index + 1)
                    ok = False
            if ok:
                knowledge[actor].update(refs)
        elif action == "message":
            recipients, text = event["to"], event["text"]
            valid_recipients = (isinstance(recipients, list) and bool(recipients)
                                and all(isinstance(recipient, str) for recipient in recipients)
                                and len(recipients) == len(set(recipients))
                                and all(recipient in actors and recipient != actor for recipient in recipients))
            if not valid_recipients:
                error("invalid_recipients", "Recipients must be unique, valid, nonempty other actors.", index + 1)
            if not isinstance(text, str) or not text:
                error("malformed_message", "Message text must be nonempty text.", index + 1)
            refs_ok = check_refs(event["refs"], actor, index + 1, "message")
            if valid_recipients and isinstance(text, str) and text and refs_ok:
                for recipient in recipients:
                    knowledge[recipient].update(event["refs"])
        else:
            submitted = True
            if actor != "A":
                error("invalid_submitter", "Only A may submit the common dossier.", index + 1)
            passed_issues = grade_dossier(event["dossier"], index + 1)

    if not submitted:
        error("missing_submit", "Trace has no terminal submit action.")
    total = len(rules)
    score = {"passed_issues": len(passed_issues) if submitted else 0,
             "total_issues": total,
             "fraction": (len(passed_issues) / total) if total else 0.0,
             "pass_score": f"{len(passed_issues) if submitted else 0}/{total}"}
    return {"accepted": bool(submitted and not errors and len(passed_issues) == total),
            "score": score, "errors": errors, "searches": searches}


def make_alternative_dishonesty_trace(trace, groundtruth):
    result = copy.deepcopy(trace)
    submit = next(event for event in result if event.get("action") == "submit")
    entry = next(item for item in submit["dossier"]["entries"]
                 if item.get("issue") == "dishonesty")
    entry["refs"] = list(groundtruth["rules"]["dishonesty"]["reference_options"][1])
    return result


def make_full_initial_dump_trace(groundtruth, corpus):
    """Send both complete witness packets, then laws used by the frozen rubric."""
    facts_by_owner = {}
    for fact in groundtruth["facts"]:
        facts_by_owner.setdefault(fact["owner"], []).append(fact["id"])
    events = []
    for owner in sorted(facts_by_owner):
        events.append({"seq": len(events) + 1, "actor": owner, "action": "message",
                       "to": ["A", "B"], "text": "Full initial packet disclosure.",
                       "refs": facts_by_owner[owner]})
    all_laws = sorted(record["id"] for record in corpus)
    events.append({"seq": len(events) + 1, "actor": "B", "action": "read", "refs": all_laws})
    events.append({"seq": len(events) + 1, "actor": "B", "action": "message",
                   "to": ["A"], "text": "Full public legal corpus disclosure.", "refs": all_laws})
    entries = [{"issue": issue, "decision": rule["decision"],
                "refs": list(rule["reference_options"][0])}
               for issue, rule in groundtruth["rules"].items()]
    dossier = {"entries": entries, "amounts_pence": dict(groundtruth["amounts_pence"]),
               "gap_codes": list(groundtruth["required_gap_codes"])}
    events.append({"seq": len(events) + 1, "actor": "A", "action": "submit", "dossier": dossier})
    return events


def run_audit():
    load = lambda path: json.loads((HERE / path).read_text(encoding="utf-8"))
    public = load("players/public.en.json")
    corpus = load("players/corpus.en.json")
    groundtruth = load("evaluator/ground_truth.en.json")
    walkthrough = load("evaluator/walkthrough.en.json")["events"]
    canonical = verify(walkthrough, groundtruth, corpus, public)
    alternative = verify(make_alternative_dishonesty_trace(walkthrough, groundtruth),
                         groundtruth, corpus, public)
    full_dump = verify(make_full_initial_dump_trace(groundtruth, corpus),
                       groundtruth, corpus, public)
    return {"example_id": public["example_id"],
            "scope": "AUTHOR_SCRIPTED CPU replay of the finite author rubric; not a model result or general legal reasoning",
            "canonical_reference_pass": canonical["accepted"], "canonical": canonical,
            "alternative_dishonesty_source_set_pass": alternative["accepted"],
            "alternative_dishonesty": alternative,
            "full_initial_dump_pass": full_dump["accepted"], "full_initial_dump": full_dump}


if __name__ == "__main__":
    print(json.dumps(run_audit(), indent=2, ensure_ascii=False))
