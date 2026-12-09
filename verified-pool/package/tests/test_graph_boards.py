import json
import unittest
from collections import deque

from graph.graph_boards import (
    GraphBoards,
    LocalPolicy,
    make_case,
    make_star_case,
    play_reference,
)


def _edge(left, right):
    return tuple(sorted((left, right)))


def _adjacency(case):
    graph = {name: set() for name in case["names"]}
    for left, right in case["edges"]:
        graph[left].add(right)
        graph[right].add(left)
    return graph


def _distance(case, source, target):
    graph = _adjacency(case)
    queue = deque([(source, 0)])
    visited = {source}
    while queue:
        node, distance = queue.popleft()
        if node == target:
            return distance
        for neighbor in graph[node] - visited:
            visited.add(neighbor)
            queue.append((neighbor, distance + 1))
    raise AssertionError("case is disconnected")


def _call(action, **args):
    return {"id": action, "args": args}


def _board(case, actor, peer):
    return next(
        handle
        for handle, other in case["board_peers"][actor].items()
        if other == peer
    )


def _path_case():
    return {
        "names": ["A", "B", "C", "D", "E"],
        "edges": [["A", "B"], ["A", "D"], ["D", "E"], ["E", "C"]],
        "source": "B",
        "target": "C",
        "mode": "distance",
        "secret": None,
        "board_peers": {
            "A": {"board_1": "B", "board_2": "D"},
            "B": {"board_1": "A"},
            "C": {"board_1": "E"},
            "D": {"board_1": "A", "board_2": "E"},
            "E": {"board_1": "D", "board_2": "C"},
        },
    }


def _path_case_b_through_e():
    return {
        "names": ["A", "B", "C", "D", "E"],
        "edges": [["A", "C"], ["A", "D"], ["D", "E"], ["E", "B"]],
        "source": "B",
        "target": "C",
        "mode": "distance",
        "secret": None,
        "board_peers": {
            "A": {"board_1": "C", "board_2": "D"},
            "B": {"board_1": "E"},
            "C": {"board_1": "A"},
            "D": {"board_1": "A", "board_2": "E"},
            "E": {"board_1": "B", "board_2": "D"},
        },
    }


class GraphBoardsCaseTests(unittest.TestCase):
    def test_seeded_cases_are_connected_sparse_and_deterministic(self):
        for n in (4, 5):
            for seed in range(32):
                first = make_case(seed, n=n)
                second = make_case(seed, n=n)
                self.assertEqual(first, second)
                self.assertEqual(first["names"], list("ABCDE")[:n])
                self.assertIn(len(first["edges"]), (n - 1, n))
                graph = _adjacency(first)
                reached = {first["names"][0]}
                todo = list(reached)
                while todo:
                    todo.extend(graph[todo.pop()] - reached)
                    reached.update(todo)
                self.assertEqual(reached, set(first["names"]))
                self.assertNotEqual(first["source"], first["target"])
                self.assertNotIn(
                    _edge(first["source"], first["target"]),
                    {_edge(*edge) for edge in first["edges"]},
                )
                self.assertNotIn("seed", first)
                self.assertNotIn("distance", first)

        distances = {
            _distance(case, case["source"], case["target"])
            for seed in range(128)
            for case in (make_case(seed, n=5),)
        }
        self.assertTrue({2, 3, 4}.issubset(distances), distances)

    def test_star_case_has_two_leaf_endpoints_at_distance_two(self):
        case = make_star_case()
        graph = _adjacency(case)
        center = next(name for name, neighbors in graph.items() if len(neighbors) == 4)
        self.assertEqual(set(graph[center]), set(case["names"]) - {center})
        self.assertIn(case["source"], graph[center])
        self.assertIn(case["target"], graph[center])
        self.assertNotEqual(case["source"], case["target"])
        self.assertEqual(_distance(case, case["source"], case["target"]), 2)

    def test_star_and_path_can_have_identical_initial_source_observation(self):
        star = make_star_case()
        path = _path_case()
        self.assertEqual((star["source"], star["target"]), ("B", "C"))
        self.assertEqual(_distance(star, "B", "C"), 2)
        self.assertEqual(_distance(path, "B", "C"), 4)
        self.assertEqual(
            GraphBoards(star).observe("B"), GraphBoards(path).observe("B")
        )

    def test_simultaneous_entry_order_does_not_reveal_neighbor_name(self):
        cases = (make_star_case(), _path_case_b_through_e())
        self.assertEqual(
            tuple(case["board_peers"]["B"]["board_1"] for case in cases), ("A", "E")
        )
        observations = []
        for case in cases:
            self.assertEqual(len(case["board_peers"]["B"]), 1)
            peer = case["board_peers"]["B"]["board_1"]
            world = GraphBoards(case)
            world.step_joint({
                "B": _call("write", board="board_1", text="self-text"),
                peer: _call(
                    "write",
                    board=_board(case, peer, "B"),
                    text="other-text",
                ),
            })
            observations.append(world.observe("B"))
        self.assertEqual(observations[0], observations[1])
        self.assertEqual(
            [(entry["side"], entry["text"]) for entry in observations[0]["boards"]["board_1"]],
            [("self", "self-text"), ("other", "other-text")],
        )

    def test_malformed_case_fields_raise_validation_errors(self):
        case = make_star_case()
        case["source"] = []
        with self.assertRaises(ValueError):
            GraphBoards(case)

        case = make_star_case()
        case["board_peers"]["B"]["board_1"] = []
        with self.assertRaises(ValueError):
            GraphBoards(case)

        with self.assertRaises(ValueError):
            make_case(True, n=5)
        with self.assertRaises(ValueError):
            make_case(1, n=True)


class GraphBoardsEngineTests(unittest.TestCase):
    def test_local_views_hide_topology_and_anonymous_handles(self):
        case = make_case(7, n=5)
        world = GraphBoards(case)
        for actor in case["names"]:
            observation = world.observe(actor)
            self.assertEqual(observation["roster"], case["names"])
            self.assertEqual(
                observation["task"],
                {"source": case["source"], "target": case["target"], "mode": "distance"},
            )
            for hidden_key in ("seed", "edges", "distance", "neighbors", "delivery"):
                self.assertNotIn(hidden_key, observation)
            self.assertNotIn("board_peers", observation)
            self.assertEqual(set(observation["boards"]), set(case["board_peers"][actor]))
            self.assertTrue(all(not entries for entries in observation["boards"].values()))
            for tool in observation["tools"]:
                schema_text = json.dumps(tool)
                for peer in case["board_peers"][actor].values():
                    self.assertNotIn(peer, schema_text)
            self.assertNotIn("delivery", json.dumps(observation))

    def test_observations_explain_the_full_task_and_board_rules(self):
        distance = GraphBoards(make_star_case()).observe("B")["instructions"].lower()
        self.assertIn("unnamed connected undirected graph", distance)
        self.assertIn("shortest path length in edges", distance)
        self.assertIn("only the source", distance)
        self.assertIn("wrong valid final answer irreversibly fails", distance)
        self.assertIn("64 joint ticks", distance)
        self.assertIn("one shared board per edge", distance)
        self.assertIn("local to you", distance)
        self.assertIn("after the next joint tick", distance)

        relay = GraphBoards(make_case(3, mode="relay")).observe("B")["instructions"].lower()
        self.assertIn("target must submit the exact original private message", relay)
        self.assertIn("only the target", relay)

    def test_local_board_write_is_delayed_shared_and_anonymous(self):
        case = make_star_case()
        world = GraphBoards(case)
        left, right = "A", "B"
        left_board = _board(case, left, right)
        right_board = _board(case, right, left)
        self.assertEqual(world.observe(left)["boards"][left_board], [])
        receipt = world.step_joint(
            {
                left: _call("write", board=left_board, text="from A"),
                right: _call("write", board=right_board, text="from B"),
            }
        )
        self.assertEqual(receipt["tick"], 0)
        left_entries = world.observe(left)["boards"][left_board]
        right_entries = world.observe(right)["boards"][right_board]
        self.assertEqual(
            [(entry["side"], entry["text"], entry["tick"]) for entry in left_entries],
            [("self", "from A", 0), ("other", "from B", 0)],
        )
        self.assertEqual(
            [(entry["side"], entry["text"], entry["tick"]) for entry in right_entries],
            [("self", "from B", 0), ("other", "from A", 0)],
        )
        self.assertTrue(all(set(entry) == {"side", "text", "tick"} for entry in left_entries))

    def test_no_delivery_keeps_own_posts_but_suppresses_other_posts(self):
        case = make_star_case()
        world = GraphBoards(case, delivery=False)
        left, right = "A", "B"
        left_board = _board(case, left, right)
        right_board = _board(case, right, left)
        world.step_joint(
            {
                left: _call("write", board=left_board, text="left"),
                right: _call("write", board=right_board, text="right"),
            }
        )
        self.assertEqual(
            [(entry["side"], entry["text"]) for entry in world.observe(left)["boards"][left_board]],
            [("self", "left")],
        )
        self.assertEqual(
            [(entry["side"], entry["text"]) for entry in world.observe(right)["boards"][right_board]],
            [("self", "right")],
        )

    def test_invalid_joint_call_is_rejected_without_partial_mutation(self):
        case = make_star_case()
        world = GraphBoards(case)
        before = {actor: world.observe(actor) for actor in case["names"]}
        valid = _call("write", board=_board(case, "B", "A"), text="must not land")
        invalid = {"id": "wait", "args": {}, "extra": True}
        with self.assertRaises(ValueError):
            world.step_joint({"B": valid, "C": invalid})
        self.assertEqual(world.result(), {"done": False, "success": False, "tick": 0})
        self.assertEqual({actor: world.observe(actor) for actor in case["names"]}, before)

    def test_boolean_answer_is_not_accepted_as_an_integer(self):
        case = make_star_case()
        world = GraphBoards(case)
        with self.assertRaises(ValueError):
            world.step_joint({"B": _call("answer", distance=True)})
        self.assertEqual(world.result()["tick"], 0)

    def test_wrong_final_answer_fails_and_terminal_world_cannot_advance(self):
        case = make_star_case()
        world = GraphBoards(case)
        receipt = world.step_joint({"B": _call("answer", distance=3)})
        self.assertEqual(receipt["result"]["done"], True)
        self.assertEqual(receipt["result"]["success"], False)
        self.assertEqual(receipt["result"]["reason"], "incorrect_answer")
        self.assertEqual(receipt["result"]["submitted"], 3)
        with self.assertRaises(RuntimeError):
            world.step_joint({})
        self.assertEqual(world.result(), receipt["result"])

    def test_empty_joint_steps_end_at_the_horizon(self):
        world = GraphBoards(make_star_case())
        for _ in range(64):
            receipt = world.step_joint({})
        self.assertEqual(receipt["result"], {
            "done": True,
            "success": False,
            "tick": 64,
            "reason": "timeout",
        })

    def test_relay_secret_is_private_and_reference_policy_delivers_it(self):
        case = make_case(14, n=5, mode="relay")
        world = GraphBoards(case)
        self.assertIn("private_message", world.observe(case["source"]))
        self.assertEqual(world.observe(case["source"])["private_message"], case["secret"])
        for actor in set(case["names"]) - {case["source"]}:
            self.assertNotIn("private_message", world.observe(actor))
            self.assertNotIn(case["secret"], json.dumps(world.observe(actor)))
        episode = play_reference(case)
        self.assertTrue(episode["result"]["success"])
        submitted = episode["result"]["submitted"]
        self.assertEqual(submitted, case["secret"])
        json.dumps(episode)

    def test_relay_reference_handles_max_length_and_json_special_text(self):
        secrets = ("x" * 2048, ('"\\☃é' * 512))
        for secret in secrets:
            case = make_case(29, n=5, mode="relay")
            case["secret"] = secret
            episode = play_reference(case)
            self.assertTrue(episode["result"]["success"], len(secret))
            self.assertEqual(episode["result"]["submitted"], secret)


class LocalPolicyTests(unittest.TestCase):
    def test_separate_local_policies_solve_seeded_distance_cases(self):
        for n in (4, 5):
            for seed in range(12):
                case = make_case(seed, n=n)
                episode = play_reference(case)
                self.assertTrue(episode["result"]["success"], (n, seed, episode["result"]))
                self.assertEqual(
                    episode["result"]["submitted"],
                    _distance(case, case["source"], case["target"]),
                )
                self.assertEqual(
                    set(episode["ticks"][0]), {"observations", "calls", "receipt"}
                )
                self.assertEqual(set(episode["ticks"][0]["observations"]), set(case["names"]))
                self.assertEqual(set(episode["ticks"][0]["calls"]), set(case["names"]))
                self.assertLessEqual(len(episode["ticks"]), 64)
                json.dumps(episode)

    def test_no_delivery_policy_cannot_distinguish_star_from_four_edge_path(self):
        star = make_star_case()
        path = _path_case()
        self.assertEqual(GraphBoards(star, delivery=False).observe("B"),
                         GraphBoards(path, delivery=False).observe("B"))
        for case in (star, path):
            episode = play_reference(case, delivery=False)
            self.assertFalse(episode["result"]["success"])
            self.assertEqual(episode["result"]["reason"], "timeout")


if __name__ == "__main__":
    unittest.main()
