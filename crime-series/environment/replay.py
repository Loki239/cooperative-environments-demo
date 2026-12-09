"""Replay the saved observation-history policy and check native game boundaries."""

from copy import deepcopy
import json
from pathlib import Path

from .api import CASE_IDS, create_environment
from .vendor.native_runtime.communication_runtime import WAIT, history_key


PACKAGE = Path(__file__).resolve().parent


def _load_policy():
    return json.loads((PACKAGE / "local_policy.json").read_text(encoding="utf-8"))


def replay_saved_policy():
    policy = _load_policy()
    results = []
    for case_id in CASE_IDS:
        env = create_environment(case_id)
        histories = {actor: [] for actor in env.actors}
        sent = 0
        while not env.done:
            observations = {actor: env.observe(actor) for actor in env.actors}
            actions = {}
            for actor in env.actors:
                key = history_key(histories[actor], observations[actor])
                try:
                    actions[actor] = deepcopy(policy[actor][key])
                except KeyError as exc:
                    raise ValueError(f"saved policy has no action for {actor} in {case_id}") from exc
            feedback = env.step_joint(actions)
            if not feedback["ok"]:
                raise RuntimeError(f"native replay rejected a saved action in {case_id}")
            sent += sum(action["id"] == "send_message" for action in actions.values())
            for actor in env.actors:
                histories[actor].append(dict(observation=observations[actor], call=actions[actor]))
        reward = env.reward()
        if not env.success() or reward != 1:
            raise RuntimeError(f"saved policy did not win {case_id}: reward={reward}")
        results.append(dict(case_id=case_id, success=True, reward=reward,
                            ticks=env.round, messages_sent=sent))
    return results


def check_boundaries():
    correct_group = {"C1": "G1", "C2": "G1", "C3": "G1", "C4": "G1",
                     "C5": "G2", "C6": "G3"}
    checks = []
    for case_id in CASE_IDS:
        early = create_environment(case_id)
        early_actions = {actor: deepcopy(WAIT) for actor in early.actors}
        early_actions["A"] = dict(id="submit_conclusion", args=dict(
            case_id=case_id, group_id=correct_group[case_id]))
        early_result = early.step_joint(early_actions)
        early_pass = (early_result["ok"] and early.done and not early.success() and
                      early.reward() == 0)
        checks.append(dict(case_id=case_id, mode="early_submission",
                           legal=early_result["ok"], terminal=early.done,
                           reward=early.reward(), passed=early_pass))

        concurrent = create_environment(case_id)
        concurrent_actions = {actor: deepcopy(WAIT) for actor in concurrent.actors}
        concurrent_actions["A"] = early_actions["A"]
        concurrent_actions["B"] = dict(id="inspect_archive", args={})
        concurrent_result = concurrent.step_joint(concurrent_actions)
        concurrent_pass = (not concurrent_result["ok"] and concurrent.done and
                           concurrent.reward() == 0)
        checks.append(dict(case_id=case_id, mode="concurrent_submission_and_inspection",
                           legal=concurrent_result["ok"], terminal=concurrent.done,
                           reward=concurrent.reward(), passed=concurrent_pass))
    return checks


def run_all():
    replays = replay_saved_policy()
    boundaries = check_boundaries()
    early = [item for item in boundaries if item["mode"] == "early_submission"]
    concurrent = [item for item in boundaries if item["mode"] == "concurrent_submission_and_inspection"]
    passed = (len(replays) == 6 and all(item["success"] and item["reward"] == 1 for item in replays)
              and len(boundaries) == 12 and all(item["passed"] for item in boundaries))
    return dict(status="PASS" if passed else "FAIL",
                replay=dict(cases=len(replays), wins=sum(item["success"] for item in replays),
                            ticks=[item["ticks"] for item in replays], results=replays),
                boundary_checks=dict(count=len(boundaries),
                                     early_legal_losses=sum(item["passed"] for item in early),
                                     concurrent_rejections=sum(item["passed"] for item in concurrent),
                                     results=boundaries))


def main():
    result = run_all()
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0 if result["status"] == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
