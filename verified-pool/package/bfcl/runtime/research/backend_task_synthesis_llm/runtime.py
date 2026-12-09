"""Finite local runtime for LLM-authored graphs over safe BFCL methods."""
from __future__ import annotations

import copy
import inspect
import json
import types
import typing

from .catalogue import instantiate_world, snapshot
from .expressions import MissingValue, evaluate
from .schema import validate_spec


_MODES = {"full", "no_delivery", "initial_only"}


class ArgumentTypeError(TypeError):
    pass


def _matches_type(value, annotation):
    if annotation in (inspect.Parameter.empty, typing.Any):
        return True
    if annotation is type(None):
        return value is None
    if annotation is bool:
        return type(value) is bool
    if annotation is int:
        return type(value) is int
    if annotation is float:
        return type(value) in (int, float)
    if annotation in (str, bytes):
        return type(value) is annotation

    origin = typing.get_origin(annotation)
    args = typing.get_args(annotation)
    if origin in (typing.Union, types.UnionType):
        return any(_matches_type(value, option) for option in args)
    if origin in (list, typing.List):
        return isinstance(value, list) and (not args or all(_matches_type(item, args[0]) for item in value))
    if origin in (dict, typing.Dict):
        return isinstance(value, dict) and (
            not args or all(_matches_type(key, args[0]) and _matches_type(item, args[1])
                            for key, item in value.items())
        )
    if origin in (tuple, typing.Tuple):
        if not isinstance(value, tuple):
            return False
        if not args:
            return True
        if len(args) == 2 and args[1] is Ellipsis:
            return all(_matches_type(item, args[0]) for item in value)
        return len(value) == len(args) and all(_matches_type(item, expected)
                                               for item, expected in zip(value, args))
    try:
        return isinstance(value, annotation)
    except TypeError:
        return True


def _bind_and_check(function, kwargs):
    signature = inspect.signature(function)
    bound = signature.bind(**kwargs)
    try:
        hints = typing.get_type_hints(function)
    except (NameError, TypeError):
        hints = {}
    for name, value in bound.arguments.items():
        annotation = hints.get(name, signature.parameters[name].annotation)
        if not _matches_type(value, annotation):
            raise ArgumentTypeError(
                f"argument {name!r} does not match the API annotation {annotation!s}"
            )


def _common_value(values):
    """Return JSON values identical in every declared world; omit hidden differences."""
    if not values:
        return None
    first = values[0]
    if isinstance(first, dict) and all(isinstance(value, dict) for value in values):
        result = {}
        for key in sorted(set.intersection(*(set(value) for value in values)), key=str):
            common = _common_value([value[key] for value in values])
            if common is not _ABSENT:
                result[str(key)] = common
        return result
    if all(type(value) is type(first) and value == first for value in values[1:]):
        return copy.deepcopy(first)
    return _ABSENT


_ABSENT = object()


class Runtime:
    """Play one world with private role memory; only full mode delivers structured sends.

    With no private initial observations or local results, initial_only and
    no_delivery are equivalent: any initial constant message can be agreed
    before play, so neither control delivers runtime messages.
    """

    def __init__(self, spec, world, mode="full", removed_role=None):
        validate_spec(spec)
        if mode not in _MODES:
            raise ValueError(f"unsupported communication mode: {mode}")
        if not isinstance(world, dict) or not any(_same_json(world, declared) for declared in spec["worlds"]):
            raise ValueError("world must be one of the TaskSpec's declared configurations")
        if removed_role is not None and removed_role not in spec["roles"]:
            raise ValueError("removed_role must be a declared role label")

        self.spec = copy.deepcopy(spec)
        self.world = copy.deepcopy(world)
        self.mode = mode
        self.removed_role = removed_role
        self.slot = 0
        self.done = False
        self.events = []
        self._node_by_id = {node["id"]: node for node in self.spec["nodes"]}
        self._instances, _ = instantiate_world(self.spec["backends"], self.world)
        self._initial_snapshot = snapshot(self._instances)

        world_initials = []
        for declared in self.spec["worlds"]:
            instances, _ = instantiate_world(self.spec["backends"], declared)
            world_initials.append(snapshot(instances))
        self._prior_constants = _common_value(world_initials)
        if self._prior_constants is _ABSENT:
            self._prior_constants = {}

        labels = list(self.spec["roles"])
        self._memory = {role: {} for role in labels}
        self._used = {role: set() for role in labels}
        self._histories = {role: [] for role in labels}

    @property
    def active_role(self):
        return "" if self.done else self.spec["turn_order"][self.slot]

    def legal_actions(self):
        if self.done:
            return []
        actor = self.active_role
        if actor == self.removed_role:
            return [{"kind": "wait"}]

        actions = []
        for node in self.spec["nodes"]:
            if node["role"] != actor or node["id"] in self._used[actor]:
                continue
            actions.extend({"kind": "call", "node": node["id"], "variant": index}
                           for index in range(len(node["variants"])))
        for recipient in self.spec["roles"]:
            if recipient == actor:
                continue
            actions.extend({"kind": "send", "to": recipient, "key": key}
                           for key in sorted(self._memory[actor]))
        actions.append({"kind": "wait"})
        return actions

    def observe(self, role):
        if role not in self._memory:
            raise ValueError(f"unknown role label: {role}")
        public = {
            "id": self.spec["id"],
            "title": self.spec["title"],
            "description": self.spec["description"],
            "backends": copy.deepcopy(self.spec["backends"]),
            "roles": copy.deepcopy(self.spec["roles"]),
            "turn_order": copy.deepcopy(self.spec["turn_order"]),
            "nodes": copy.deepcopy(self.spec["nodes"]),
            "goal": copy.deepcopy(self.spec["goal"]),
            "goal_description": self.spec["goal_description"],
            "information_edges": copy.deepcopy(self.spec["information_edges"]),
            "prior_constants": copy.deepcopy(self._prior_constants),
            "world_count": len(self.spec["worlds"]),
        }
        return {
            "public": public,
            "slot": self.slot,
            "role": role,
            "active": role == self.active_role,
            "local": {
                "results": copy.deepcopy(self._memory[role]),
                "used_nodes": sorted(self._used[role]),
            },
            "history": copy.deepcopy(self._histories[role]),
        }

    def step(self, action):
        if self.done:
            raise ValueError("cannot act after the runtime is done")
        if not isinstance(action, dict) or not any(_same_json(action, legal) for legal in self.legal_actions()):
            raise ValueError("action is not in the active role's finite legal menu")

        actor = self.active_role
        event = {"slot": self.slot, "actor": actor, "action": copy.deepcopy(action)}
        result = None
        if action["kind"] == "call":
            result = self._call(actor, action, event)
        elif action["kind"] == "send":
            result = self._send(actor, action, event)
        else:
            event["kind"] = "wait"
            self._histories[actor].append({"kind": "wait", "slot": self.slot})

        self.events.append(copy.deepcopy(event))
        self.slot += 1
        self.done = self.slot >= len(self.spec["turn_order"])
        return copy.deepcopy(result)

    def _call(self, actor, action, event):
        node = self._node_by_id[action["node"]]
        backend, tool = node["backend"], node["tool"]
        self._used[actor].add(node["id"])
        function = getattr(self._instances[backend], tool)
        executed_args = {}
        try:
            executed_args = evaluate(node["variants"][action["variant"]],
                                     {"local": self._memory[actor]})
            if not isinstance(executed_args, dict):
                raise ArgumentTypeError("evaluated API arguments must be an object")
            _bind_and_check(function, executed_args)
            result = copy.deepcopy(function(**executed_args))
        except Exception as exc:
            result = {"error": {"type": type(exc).__name__, "message": str(exc)}}

        event.update({
            "kind": "tool_call",
            "node": node["id"],
            "backend": backend,
            "tool": tool,
            "executed_args": copy.deepcopy(executed_args),
            "result": copy.deepcopy(result),
        })
        self._memory[actor][node["id"]] = copy.deepcopy(result)
        self._histories[actor].append({
            "kind": "tool_result",
            "slot": self.slot,
            "node": node["id"],
            "backend": backend,
            "tool": tool,
            "executed_args": copy.deepcopy(executed_args),
            "result": copy.deepcopy(result),
        })
        return result

    def _send(self, actor, action, event):
        key, recipient = action["key"], action["to"]
        payload = copy.deepcopy(self._memory[actor][key])
        self._histories[actor].append({
            "kind": "message_sent", "slot": self.slot, "key": key, "to": recipient,
        })
        if self.mode == "full":
            self._memory[recipient][key] = copy.deepcopy(payload)
            self._histories[recipient].append({
                "kind": "message", "slot": self.slot, "key": key,
                "sender": actor, "recipient": recipient, "payload": copy.deepcopy(payload),
            })
            event.update({
                "kind": "message_delivered", "sender": actor, "recipient": recipient,
                "key": key, "payload": copy.deepcopy(payload),
            })
        else:
            event.update({
                "kind": "message_dropped", "sender": actor, "recipient": recipient,
                "key": key, "payload": copy.deepcopy(payload),
            })
        return {"status": "sent"}

    def witness_action(self):
        if self.done:
            return {"kind": "wait"}
        action = self.spec["witness"][self.slot]
        context = {"local": copy.deepcopy(self._memory[self.active_role])}
        while "condition" in action:
            branch = "then" if evaluate(action["condition"], context) else "else"
            action = action[branch]
        return copy.deepcopy(action)

    def success(self):
        try:
            value = evaluate(self.spec["goal"], {
                "state": snapshot(self._instances),
                "initial": copy.deepcopy(self._initial_snapshot),
            })
            return type(value) is bool and value
        except Exception:
            return False

    def clone(self):
        return copy.deepcopy(self)


def _same_json(left, right):
    try:
        return json.dumps(left, sort_keys=True, ensure_ascii=False, allow_nan=False) == json.dumps(
            right, sort_keys=True, ensure_ascii=False, allow_nan=False
        )
    except (TypeError, ValueError):
        return False
