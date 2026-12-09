import json
import unittest
from graph.runner import load_case, run_case, verify_graphs
from graph.graph_boards import GraphBoards


class PackagedGraphTests(unittest.TestCase):
    def test_controller_ids_and_topology_do_not_enter_player_packets(self):
        for task_id in ("GRAPH_STAR", "GRAPH_PATH"):
            case = load_case(task_id, "distance")
            world = GraphBoards(case)
            for actor in case["names"]:
                packet = world.observe(actor)
                self.assertNotIn(task_id, json.dumps(packet))
                self.assertNotIn("board_peers", packet)
                self.assertNotIn("edges", packet)

    def test_two_graphs_have_different_correct_answers(self):
        self.assertEqual(run_case("GRAPH_STAR", "distance")["result"]["submitted"], 2)
        self.assertEqual(run_case("GRAPH_PATH", "distance")["result"]["submitted"], 4)

    def test_modes_and_controls_are_reported_separately(self):
        report = verify_graphs()
        self.assertEqual(report["full_successes"], 4)
        self.assertEqual(report["full_episodes"], 4)
        self.assertEqual(report["no_delivery_reference_successes"], 0)
        self.assertEqual(report["no_delivery_reference_episodes"], 4)
        self.assertEqual(report["constant_two_successes"], 1)
        self.assertEqual(report["constant_two_episodes"], 2)
        self.assertTrue(report["source_distance_observations_identical"])
        self.assertTrue(report["target_relay_observations_identical"])
