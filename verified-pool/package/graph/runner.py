import json
from pathlib import Path

from .graph_boards import GraphBoards, play_reference
from output_files import ensure_new_files, write_text_new


ROOT = Path(__file__).resolve().parents[1]
TASK_IDS = ("GRAPH_STAR", "GRAPH_PATH")


def load_case(task_id, mode="distance"):
    if task_id not in TASK_IDS or mode not in ("distance", "relay"):
        raise ValueError("unknown graph task or mode")
    task = json.loads((ROOT / "tasks" / f"{task_id}.json").read_text())
    return task["cases"][mode]


def run_case(task_id, mode="distance", delivery=True):
    """Return a controller-only episode; players receive observe(actor) only."""
    return play_reference(load_case(task_id, mode), delivery=delivery)


def _replay(episode):
    world = GraphBoards(episode["case"], delivery=episode["delivery"])
    for tick in episode["ticks"]:
        expected = {actor: world.observe(actor) for actor in episode["case"]["names"]}
        assert expected == tick["observations"], "saved player observations changed"
        assert world.step_joint(tick["calls"]) == tick["receipt"], "replay step changed"
    assert world.result() == episode["result"], "replay result changed"


def verify_graphs(record_dir=None):
    if record_dir is not None:
        ensure_new_files(Path(record_dir) / f"{task_id}_{mode}.json"
                         for task_id in TASK_IDS for mode in ("distance", "relay"))
    rows = []
    controls = []
    for task_id in TASK_IDS:
        for mode in ("distance", "relay"):
            episode = run_case(task_id, mode)
            _replay(episode)
            assert episode["result"]["success"], (task_id, mode, episode["result"])
            expected = (2 if task_id == "GRAPH_STAR" else 4) if mode == "distance" else episode["case"]["secret"]
            assert episode["result"]["submitted"] == expected
            rows.append({"task_id": task_id, "mode": mode, "success": True,
                         "ticks": len(episode["ticks"]), "replay_matches": True})
            if record_dir is not None:
                path = Path(record_dir)
                write_text_new(path / f"{task_id}_{mode}.json", json.dumps(episode, indent=2) + "\n")
            silent = run_case(task_id, mode, delivery=False)
            _replay(silent)
            controls.append({"task_id": task_id, "mode": mode,
                             "success": silent["result"]["success"], "reason": silent["result"]["reason"]})

    observed = {}
    guesses = []
    for task_id in TASK_IDS:
        distance = load_case(task_id, "distance")
        relay = load_case(task_id, "relay")
        world = GraphBoards(distance, delivery=False)
        observed[task_id] = {
            "source": world.observe(distance["source"]),
            "target": GraphBoards(relay, delivery=False).observe(relay["target"]),
        }
        world.step_joint({distance["source"]: {"id": "answer", "args": {"distance": 2}}})
        guesses.append(world.result()["success"])
    source_equal = observed["GRAPH_STAR"]["source"] == observed["GRAPH_PATH"]["source"]
    target_equal = observed["GRAPH_STAR"]["target"] == observed["GRAPH_PATH"]["target"]
    assert source_equal and target_equal
    assert load_case("GRAPH_STAR", "relay")["secret"] != load_case("GRAPH_PATH", "relay")["secret"]
    assert sum(guesses) == 1
    assert not any(row["success"] for row in controls)
    return {
        "status": "PASS_SCOPED", "tasks": 2, "engine_families": 1,
        "full_successes": len(rows), "full_episodes": len(rows), "rows": rows,
        "no_delivery_reference_successes": sum(row["success"] for row in controls),
        "no_delivery_reference_episodes": len(controls), "no_delivery_reference": controls,
        "constant_two_successes": sum(guesses), "constant_two_episodes": len(guesses),
        "source_distance_observations_identical": source_equal,
        "target_relay_observations_identical": target_equal,
        "model_gameplay_calls": 0,
        "scope": "Two fixed topologies, each tested in distance and relay modes using separate local reference policies. No-delivery reference failures are not an exhaustive optimal no-communication search. Never reveal task ID or controller data to players.",
    }
