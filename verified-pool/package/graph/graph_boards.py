"""Small cooperative graph tasks with anonymous, endpoint-local boards."""

from __future__ import annotations

import copy
import json
import random
from collections import deque
from collections.abc import Mapping


MAX_TICKS = 64
MAX_TEXT = 2048
_NAMES = "ABCDE"
_CASE_KEYS = {"names", "edges", "source", "target", "mode", "secret", "board_peers"}

def _instructions(mode):
    shared = (
        "The hidden network is an unnamed connected undirected graph over the "
        "public roster of named vertices; its topology is unknown. There is one shared "
        "board per edge; each board is append-only and visible only to its two endpoints. "
        "Board handles are local to you "
        "and do not identify the other endpoint. Entries show side=self or side=other, "
        "tick, and text, with no automatic author name. Your own entry is visible "
        "after the joint action. An entry written by the other endpoint is reliably "
        "visible in your observation after the next joint tick; simultaneous writes "
        "are both retained. Each agent may make one action per tick: write one text "
        "of at most 2048 characters to one local board, wait, or use its permitted "
        "final action. A missing action is a wait. A wrong valid final answer "
        "irreversibly fails the task. The episode ends after 64 joint ticks."
    )
    if mode == "distance":
        goal = (
            "Goal: the source computes the shortest path length in edges from source "
            "to target and submits it as answer(distance). Only the source may submit "
            "this answer."
        )
    else:
        goal = (
            "Goal: the target must submit the exact original private message received by "
            "the source, using deliver(message). Only the source sees the message "
            "initially, and only the target may submit it."
        )
    return f"{goal} {shared}"


def _check_mode(mode):
    if mode not in ("distance", "relay"):
        raise ValueError("mode must be 'distance' or 'relay'")


def _canonical_edge(left, right):
    return tuple(sorted((left, right)))


def _adjacency(names, edges):
    graph = {name: set() for name in names}
    for left, right in edges:
        graph[left].add(right)
        graph[right].add(left)
    return graph


def _graph_distance(graph, source, target):
    queue = deque([(source, 0)])
    seen = {source}
    while queue:
        node, distance = queue.popleft()
        if node == target:
            return distance
        for neighbor in graph[node] - seen:
            seen.add(neighbor)
            queue.append((neighbor, distance + 1))
    raise ValueError("graph is disconnected")


def _make_board_peers(names, graph, rng):
    result = {}
    for name in names:
        neighbors = sorted(graph[name])
        rng.shuffle(neighbors)
        result[name] = {
            f"board_{index}": peer
            for index, peer in enumerate(neighbors, start=1)
        }
    return result


def _assemble_case(names, edges, source, target, mode, rng):
    _check_mode(mode)
    graph = _adjacency(names, edges)
    secret = f"relay-{rng.getrandbits(32):08x}" if mode == "relay" else None
    return {
        "names": list(names),
        "edges": [list(edge) for edge in sorted(_canonical_edge(*edge) for edge in edges)],
        "source": source,
        "target": target,
        "mode": mode,
        "secret": secret,
        "board_peers": _make_board_peers(names, graph, rng),
    }


def make_case(seed, n=5, mode="distance"):
    """Create a deterministic connected 4- or 5-node random sparse case."""
    if type(seed) is not int:
        raise ValueError("seed must be an integer")
    if type(n) is not int or n not in (4, 5):
        raise ValueError("n must be 4 or 5")
    _check_mode(mode)
    rng = random.Random(seed)
    names = list(_NAMES[:n])

    # A random Prüfer sequence gives a labeled tree; at most one absent edge is added.
    while True:
        degrees = {name: 1 for name in names}
        sequence = [rng.choice(names) for _ in range(n - 2)]
        for name in sequence:
            degrees[name] += 1
        edges = []
        for name in sequence:
            leaf = min(node for node in names if degrees[node] == 1)
            edges.append(_canonical_edge(leaf, name))
            degrees[leaf] -= 1
            degrees[name] -= 1
        leaves = [name for name in names if degrees[name] == 1]
        edges.append(_canonical_edge(*leaves))
        edge_set = set(edges)

        if rng.random() < 0.5:
            missing = [
                _canonical_edge(left, right)
                for index, left in enumerate(names)
                for right in names[index + 1:]
                if _canonical_edge(left, right) not in edge_set
            ]
            edge_set.add(rng.choice(missing))

        candidates = [
            (left, right)
            for index, left in enumerate(names)
            for right in names[index + 1:]
            if _canonical_edge(left, right) not in edge_set
        ]
        if candidates:
            source, target = rng.choice(candidates)
            if rng.randrange(2):
                source, target = target, source
            break

    return _assemble_case(names, edge_set, source, target, mode, rng)


def make_star_case(mode="distance"):
    """Create a fixed five-node star with two distinct leaf endpoints."""
    names = list(_NAMES)
    center = "A"
    edges = [("A", leaf) for leaf in names if leaf != center]
    return _assemble_case(names, edges, "B", "C", mode, random.Random(5107))


def _validated_case(case):
    if not isinstance(case, Mapping) or set(case) != _CASE_KEYS:
        raise ValueError("case must contain exactly the documented fields")
    names = case["names"]
    if not isinstance(names, list) or len(names) not in (4, 5) or names != list(_NAMES[:len(names)]):
        raise ValueError("names must be the ordered roster A..D or A..E")
    name_set = set(names)
    source, target = case["source"], case["target"]
    if not isinstance(source, str) or not isinstance(target, str) or source not in name_set or target not in name_set or source == target:
        raise ValueError("source and target must be distinct roster members")
    mode = case["mode"]
    _check_mode(mode)

    raw_edges = case["edges"]
    if not isinstance(raw_edges, list) or len(raw_edges) not in (len(names) - 1, len(names)):
        raise ValueError("edges must describe a tree with at most one extra edge")
    edges = []
    for edge in raw_edges:
        if not isinstance(edge, list) or len(edge) != 2:
            raise ValueError("each edge must contain two names")
        left, right = edge
        if not isinstance(left, str) or not isinstance(right, str) or left not in name_set or right not in name_set or left == right:
            raise ValueError("edge endpoints must be distinct roster members")
        canonical = _canonical_edge(left, right)
        if canonical in edges:
            raise ValueError("duplicate edge")
        edges.append(canonical)
    graph = _adjacency(names, edges)
    seen = set()
    pending = [names[0]]
    while pending:
        node = pending.pop()
        if node not in seen:
            seen.add(node)
            pending.extend(graph[node] - seen)
    if seen != name_set:
        raise ValueError("graph must be connected")
    if mode == "distance" and target in graph[source]:
        raise ValueError("distance endpoints must be nonadjacent")

    secret = case["secret"]
    if mode == "relay":
        if not isinstance(secret, str) or not secret or len(secret) > MAX_TEXT:
            raise ValueError("relay case needs a nonempty secret of at most 2048 characters")
    elif secret is not None:
        raise ValueError("distance cases must not contain a secret")

    peers = case["board_peers"]
    if not isinstance(peers, Mapping) or set(peers) != name_set:
        raise ValueError("board_peers must provide one local map per roster member")
    checked_peers = {}
    for actor in names:
        row = peers[actor]
        if not isinstance(row, Mapping) or len(row) != len(graph[actor]):
            raise ValueError("each local board map must match the actor's degree")
        expected_handles = {f"board_{index}" for index in range(1, len(row) + 1)}
        if set(row) != expected_handles:
            raise ValueError("local handles must be consecutive board_N labels")
        if any(not isinstance(peer, str) or peer not in name_set for peer in row.values()):
            raise ValueError("local board peers must be roster members")
        if set(row.values()) != graph[actor] or len(set(row.values())) != len(row):
            raise ValueError("local handles must map exactly to adjacent roster members")
        checked_peers[actor] = dict(row)
    for actor, row in checked_peers.items():
        for peer in row.values():
            if actor not in checked_peers[peer].values():
                raise ValueError("each board must have exactly two endpoints")

    normalized = {
        "names": list(names),
        "edges": [list(edge) for edge in sorted(edges)],
        "source": source,
        "target": target,
        "mode": mode,
        "secret": secret,
        "board_peers": checked_peers,
    }
    return normalized, graph


def _call(action, **args):
    return {"id": action, "args": args}


class GraphBoards:
    """Joint-tick environment; controller data remain separate from observations."""

    def __init__(self, case, delivery=True):
        if type(delivery) is not bool:
            raise ValueError("delivery must be a boolean")
        self._case, self._graph = _validated_case(case)
        self.delivery = delivery
        self.tick = 0
        self._terminal = None
        self._board_edges = {actor: {} for actor in self._case["names"]}
        self._entries = {}
        for actor, row in self._case["board_peers"].items():
            for handle, peer in row.items():
                edge = _canonical_edge(actor, peer)
                self._board_edges[actor][handle] = edge
                self._entries.setdefault(edge, [])

    def _tool_schemas(self, actor):
        handles = list(self._case["board_peers"][actor])
        tools = [
            {
                "id": "write",
                "args": {
                    "board": {"type": "string", "enum": handles},
                    "text": {"type": "string", "maxLength": MAX_TEXT},
                },
            },
            {"id": "wait", "args": {}},
        ]
        if self._case["mode"] == "distance" and actor == self._case["source"]:
            tools.append({"id": "answer", "args": {"distance": {"type": "integer", "minimum": 0}}})
        if self._case["mode"] == "relay" and actor == self._case["target"]:
            tools.append({"id": "deliver", "args": {"message": {"type": "string", "maxLength": MAX_TEXT}}})
        return tools

    def observe(self, actor):
        if actor not in self._case["names"]:
            raise ValueError("unknown actor")
        boards = {}
        for handle, edge in self._board_edges[actor].items():
            visible = []
            for entry in self._entries[edge]:
                own = entry["writer"] == actor
                if not own and (not self.delivery or entry["tick"] >= self.tick):
                    continue
                visible.append({
                    "side": "self" if own else "other",
                    "text": entry["text"],
                    "tick": entry["tick"],
                })
            visible.sort(key=lambda entry: (entry["tick"], entry["side"] != "self"))
            boards[handle] = visible
        task = {
            "source": self._case["source"],
            "target": self._case["target"],
            "mode": self._case["mode"],
        }
        observation = {
            "actor": actor,
            "roster": list(self._case["names"]),
            "task": task,
            "tick": self.tick,
            "horizon": MAX_TICKS,
            "instructions": _instructions(self._case["mode"]),
            "tools": self._tool_schemas(actor),
            "boards": boards,
        }
        if self._case["mode"] == "relay" and actor == self._case["source"]:
            observation["private_message"] = self._case["secret"]
        return observation

    def _validate_call(self, actor, call):
        if not isinstance(call, Mapping) or set(call) != {"id", "args"}:
            raise ValueError("call must contain exactly id and args")
        action_id, args = call["id"], call["args"]
        if not isinstance(action_id, str) or not isinstance(args, Mapping):
            raise ValueError("call id and args have invalid types")
        if action_id == "wait":
            if args:
                raise ValueError("wait takes no arguments")
            return {"id": "wait", "args": {}}
        if action_id == "write":
            if set(args) != {"board", "text"}:
                raise ValueError("write requires exactly board and text")
            board, text = args["board"], args["text"]
            if not isinstance(board, str) or board not in self._board_edges[actor]:
                raise ValueError("invalid local board handle")
            if not isinstance(text, str) or len(text) > MAX_TEXT:
                raise ValueError("write text must be a string of at most 2048 characters")
            return _call("write", board=board, text=text)
        if action_id == "answer":
            if self._case["mode"] != "distance" or actor != self._case["source"]:
                raise ValueError("answer is unavailable to this actor")
            if set(args) != {"distance"} or type(args.get("distance")) is not int or args["distance"] < 0:
                raise ValueError("answer requires one nonnegative integer distance")
            return _call("answer", distance=args["distance"])
        if action_id == "deliver":
            if self._case["mode"] != "relay" or actor != self._case["target"]:
                raise ValueError("deliver is unavailable to this actor")
            message = args.get("message")
            if set(args) != {"message"} or not isinstance(message, str) or len(message) > MAX_TEXT:
                raise ValueError("deliver requires one string of at most 2048 characters")
            return _call("deliver", message=message)
        raise ValueError("unknown action")

    def result(self):
        result = {
            "done": self._terminal is not None,
            "success": bool(self._terminal and self._terminal["success"]),
            "tick": self.tick,
        }
        if self._terminal is not None:
            result.update(self._terminal)
        return result

    def step_joint(self, calls):
        if self._terminal is not None:
            raise RuntimeError("episode is terminal")
        if not isinstance(calls, Mapping):
            raise ValueError("calls must map actors to actions")
        names = self._case["names"]
        if any(actor not in names for actor in calls):
            raise ValueError("calls contain an unknown actor")

        # Validate every action before changing any board, tick, or terminal state.
        normalized = {
            actor: self._validate_call(actor, calls.get(actor, _call("wait")))
            for actor in names
        }
        step_tick = self.tick
        final_actions = []
        for actor in names:
            action = normalized[actor]
            if action["id"] == "write":
                edge = self._board_edges[actor][action["args"]["board"]]
                self._entries[edge].append({
                    "writer": actor,
                    "tick": step_tick,
                    "text": action["args"]["text"],
                })
            elif action["id"] in ("answer", "deliver"):
                final_actions.append((actor, action))
        self.tick += 1

        if final_actions:
            actor, action = final_actions[0]
            if action["id"] == "answer":
                submitted = action["args"]["distance"]
                correct = submitted == _graph_distance(
                    self._graph, self._case["source"], self._case["target"]
                )
            else:
                submitted = action["args"]["message"]
                correct = submitted == self._case["secret"]
            self._terminal = {
                "success": correct,
                "reason": "correct_answer" if correct else "incorrect_answer",
                "submitted": submitted,
            }
        elif self.tick >= MAX_TICKS:
            self._terminal = {"success": False, "reason": "timeout"}

        return {"tick": step_tick, "result": self.result()}


class LocalPolicy:
    """Reference controller with only its actor identity and local observation history."""

    def __init__(self, actor):
        if not isinstance(actor, str) or actor not in _NAMES:
            raise ValueError("actor must be a roster name")
        self.actor = actor
        self._hello_sent = set()
        self._neighbors_by_board = {}
        self._known_graph = {}
        self._sent_reports = set()
        self._secret = None
        self._secret_sent = set()

    @staticmethod
    def _message(text):
        try:
            value = json.loads(text)
        except (TypeError, json.JSONDecodeError):
            return None
        return value if isinstance(value, dict) else None

    @staticmethod
    def _report_from_message(message, roster):
        if not isinstance(message, dict) or message.get("type") != "report":
            return None
        name, neighbors = message.get("name"), message.get("neighbors")
        if name not in roster or not isinstance(neighbors, list):
            return None
        if any(not isinstance(peer, str) or peer not in roster or peer == name for peer in neighbors):
            return None
        if len(set(neighbors)) != len(neighbors):
            return None
        return name, tuple(sorted(neighbors))

    def _read_observation(self, observation):
        roster = observation["roster"]
        boards = observation["boards"]
        if observation["task"]["mode"] == "relay":
            if "private_message" in observation:
                self._secret = observation["private_message"]
            elif self._secret is None:
                for entries in boards.values():
                    for entry in entries:
                        if entry.get("side") == "other":
                            self._secret = entry.get("text")
                            return
            return

        for board, entries in boards.items():
            for entry in entries:
                message = self._message(entry.get("text"))
                if message is None:
                    continue
                if message.get("type") == "hello" and entry.get("side") == "other":
                    name = message.get("name")
                    if name in roster and name != self.actor:
                        self._neighbors_by_board[board] = name
                report = self._report_from_message(message, roster)
                if report is not None:
                    name, neighbors = report
                    self._known_graph[name] = neighbors

        if len(self._neighbors_by_board) == len(boards):
            neighbors = tuple(sorted(self._neighbors_by_board.values()))
            if len(set(neighbors)) == len(neighbors):
                self._known_graph[self.actor] = neighbors

    def _next_distance_write(self, observation):
        for board in observation["boards"]:
            if board not in self._hello_sent:
                self._hello_sent.add(board)
                text = json.dumps({
                    "type": "hello",
                    "name": self.actor,
                    "degree": len(observation["boards"]),
                }, separators=(",", ":"))
                return _call("write", board=board, text=text)

        roster = observation["roster"]
        for board in observation["boards"]:
            for name in roster:
                report = self._known_graph.get(name)
                key = (board, name)
                if report is not None and key not in self._sent_reports:
                    self._sent_reports.add(key)
                    text = json.dumps({
                        "type": "report",
                        "name": name,
                        "neighbors": list(report),
                    }, separators=(",", ":"))
                    return _call("write", board=board, text=text)
        return _call("wait")

    def _next_relay_write(self, observation):
        if self._secret is None:
            return _call("wait")
        for board in observation["boards"]:
            if board not in self._secret_sent:
                self._secret_sent.add(board)
                return _call("write", board=board, text=self._secret)
        return _call("wait")

    def act(self, observation):
        if not isinstance(observation, Mapping) or observation.get("actor") != self.actor:
            raise ValueError("policy must receive its own actor observation")
        self._read_observation(observation)
        task = observation["task"]
        if task["mode"] == "distance":
            if self.actor == task["source"] and set(self._known_graph) == set(observation["roster"]):
                graph = {name: set(self._known_graph[name]) for name in observation["roster"]}
                distance = _graph_distance(graph, task["source"], task["target"])
                return _call("answer", distance=distance)
            return self._next_distance_write(observation)

        if task["mode"] == "relay":
            if self.actor == task["target"] and self._secret is not None:
                return _call("deliver", message=self._secret)
            return self._next_relay_write(observation)
        raise ValueError("unknown task mode")


def play_reference(case, delivery=True):
    """Run one controller episode with a distinct LocalPolicy for every actor."""
    world = GraphBoards(case, delivery=delivery)
    names = world._case["names"]
    policies = {actor: LocalPolicy(actor) for actor in names}
    ticks = []
    while not world.result()["done"]:
        observations = {actor: world.observe(actor) for actor in names}
        calls = {actor: policies[actor].act(observations[actor]) for actor in names}
        receipt = world.step_joint(calls)
        ticks.append({
            "observations": observations,
            "calls": calls,
            "receipt": receipt,
        })
    return {
        "case": copy.deepcopy(world._case),
        "delivery": delivery,
        "ticks": ticks,
        "result": world.result(),
    }
