import copy
import json
import unittest
from pathlib import Path

try:
    import verify_example as subject
except ModuleNotFoundError:
    subject = None


HERE = Path(__file__).parent


def load(relative):
    return json.loads((HERE / relative).read_text(encoding="utf-8"))


def renumber(events):
    for seq, event in enumerate(events, 1):
        event["seq"] = seq
    return events


class VerifyExampleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.public = load("players/public.en.json")
        cls.corpus = load("players/corpus.en.json")
        cls.truth = load("evaluator/ground_truth.en.json")
        cls.walkthrough = load("evaluator/walkthrough.en.json")["events"]

    def run_trace(self, events=None, corpus=None):
        self.assertIsNotNone(subject, "verify_example.py must expose verify(...)")
        return subject.verify(events or copy.deepcopy(self.walkthrough), self.truth,
                              corpus or self.corpus, self.public)

    @staticmethod
    def error_codes(result):
        return {error["code"] for error in result["errors"]}

    def test_authored_walkthrough_passes_with_full_issue_score(self):
        result = self.run_trace()
        self.assertTrue(result["accepted"], result["errors"])
        self.assertEqual(result["score"]["passed_issues"], len(self.truth["rules"]))
        self.assertEqual(result["score"]["total_issues"], len(self.truth["rules"]))

    def test_dishonesty_accepts_rubric_alternative_source_set(self):
        self.assertIsNotNone(subject, "alternative trace builder is part of the verifier")
        events = subject.make_alternative_dishonesty_trace(self.walkthrough, self.truth)
        result = self.run_trace(events)
        self.assertTrue(result["accepted"], result["errors"])

    def test_full_initial_dump_from_both_witnesses_is_sufficient(self):
        self.assertIsNotNone(subject, "full initial dump builder is part of the verifier")
        events = subject.make_full_initial_dump_trace(self.truth, self.corpus)
        all_laws = {record["id"] for record in self.corpus}
        self.assertEqual(set(events[2]["refs"]), all_laws)
        self.assertEqual(set(events[3]["refs"]), all_laws)
        result = self.run_trace(events)
        self.assertTrue(result["accepted"], result["errors"])

    def test_sufficient_references_allow_extra_known_context(self):
        events = copy.deepcopy(self.walkthrough)
        events[4]["refs"].append("L_FA1")
        events[5]["refs"].append("L_FA1")
        events[-1]["dossier"]["entries"][0]["refs"].append("L_FA1")
        result = self.run_trace(events)
        self.assertTrue(result["accepted"], result["errors"])

    def test_named_mutations_are_rejected(self):
        cases = {}

        events = copy.deepcopy(self.walkthrough)
        dossier = events[-1]["dossier"]
        dossier["entries"][4]["refs"].remove("F_DEFENCE")
        cases["drop defence"] = (events, self.corpus, {"unsupported_references"})

        events = copy.deepcopy(self.walkthrough)
        events[2]["refs"].append("F_FABRICATED")
        cases["fabricate source"] = (events, self.corpus, {"unknown_reference"})

        events = copy.deepcopy(self.walkthrough)
        dossier = events[-1]["dossier"]
        dossier["entries"][6]["refs"] = ["L_FA4"]
        cases["cite unread law"] = (events, self.corpus, {"reference_not_known_by_submitter"})

        events = copy.deepcopy(self.walkthrough)
        events.insert(13, {"actor": "A", "action": "read", "refs": ["F_DEFENCE"]})
        renumber(events)
        cases["private-fact direct-read bypass"] = (events, self.corpus, {"read_not_permitted"})

        events = copy.deepcopy(self.walkthrough)
        events[5]["refs"].append("F_FABRICATED")
        cases["message unknown ref"] = (events, self.corpus, {"unknown_reference"})

        events = copy.deepcopy(self.walkthrough)
        events[-1]["dossier"]["entries"][4]["refs"] = [
            "F_INSTRUCTION", "F_DEFENCE", "C_GHOSH_HISTORY"
        ]
        cases["Ghosh-only dishonesty"] = (events, self.corpus, {"unsupported_references"})

        events = copy.deepcopy(self.walkthrough)
        events[-1]["dossier"]["entries"][8]["decision"] = "unconditional_guilt"
        cases["unconditional guilt"] = (events, self.corpus, {"incorrect_decision"})

        events = copy.deepcopy(self.walkthrough)
        events[-1]["dossier"]["entries"][7].update(
            decision="reported", refs=["F_EARLIER", "F_SETTLEMENT"]
        )
        cases["settlement difference labelled exact loss"] = (
            events, self.corpus, {"incorrect_decision"}
        )

        for value, name in ((True, "boolean"), (20268661.0, "float")):
            events = copy.deepcopy(self.walkthrough)
            events[-1]["dossier"]["amounts_pence"]["demand"] = value
            cases[f"{name} money"] = (events, self.corpus, {"money_must_be_integer"})

        events = copy.deepcopy(self.walkthrough)
        events[1]["actor"] = "X"
        cases["unknown actor"] = (events, self.corpus, {"unknown_actor"})

        events = copy.deepcopy(self.walkthrough)
        events[-1]["dossier"]["gap_codes"].append("not_a_material_gap")
        cases["unknown gap code"] = (events, self.corpus, {"incorrect_gap_codes"})

        events = copy.deepcopy(self.walkthrough)
        events.append({"seq": len(events) + 1, "actor": "B", "action": "search", "query": "fraud"})
        cases["post-submit extra event"] = (events, self.corpus, {"event_after_submit"})

        for name, (trace, corpus, expected_codes) in cases.items():
            with self.subTest(mutation=name):
                result = self.run_trace(trace, corpus)
                self.assertFalse(result["accepted"], name)
                self.assertTrue(expected_codes & self.error_codes(result), result["errors"])

    def test_sequence_cap_and_message_recipients_are_enforced(self):
        events = copy.deepcopy(self.walkthrough)
        events[0]["seq"] = 2
        self.assertIn("sequence_mismatch", self.error_codes(self.run_trace(events)))

        events = copy.deepcopy(self.walkthrough[:-1])
        events.extend({"actor": "B", "action": "search", "query": "fraud"}
                      for _ in range(30 - len(events)))
        events.append(copy.deepcopy(self.walkthrough[-1]))
        renumber(events)
        self.assertEqual(len(events), 31)
        self.assertIn("action_limit_exceeded", self.error_codes(self.run_trace(events)))

        events = copy.deepcopy(self.walkthrough)
        events[0]["to"] = ["C", "C"]
        self.assertIn("invalid_recipients", self.error_codes(self.run_trace(events)))

    def test_search_is_repeatable_and_does_not_grant_evidence_knowledge(self):
        events = copy.deepcopy(self.walkthrough)
        first = copy.deepcopy(events[1])
        first["seq"] = 3
        events.insert(2, first)
        renumber(events)
        result = self.run_trace(events)
        self.assertEqual(result["searches"][0]["results"], result["searches"][1]["results"])

        events = copy.deepcopy(self.walkthrough)
        events.insert(2, {"seq": 3, "actor": "B", "action": "message", "to": ["A"],
                          "text": "Search result", "refs": ["L_FA2"]})
        renumber(events)
        self.assertIn("reference_not_known_by_sender", self.error_codes(self.run_trace(events)))

    def test_statute_must_be_available_and_effective_on_event_date(self):
        for field, value in (("available_on", "2022-01-01"), ("effective_on", "2013-01-01")):
            with self.subTest(field=field):
                corpus = copy.deepcopy(self.corpus)
                next(record for record in corpus if record["id"] == "L_FA2")[field] = value
                result = self.run_trace(corpus=corpus)
                self.assertIn("invalid_statute_date", self.error_codes(result))

    def test_json_values_with_wrong_shapes_fail_without_crashing(self):
        cases = []
        events = copy.deepcopy(self.walkthrough)
        events[1]["actor"] = ["B"]
        cases.append((events, "unknown_actor"))
        events = copy.deepcopy(self.walkthrough)
        events[1]["action"] = {"name": "search"}
        cases.append((events, "unknown_action"))
        events = copy.deepcopy(self.walkthrough)
        events.insert(13, {"seq": 14, "actor": "A", "action": "read", "refs": [[]]})
        renumber(events)
        cases.append((events, "unknown_reference"))
        events = copy.deepcopy(self.walkthrough)
        events[0]["to"] = [["C"]]
        cases.append((events, "invalid_recipients"))
        for trace, code in cases:
            with self.subTest(code=code):
                self.assertIn(code, self.error_codes(self.run_trace(trace)))


if __name__ == "__main__":
    unittest.main()
