"""Finite multi-agent runtime backed by the pinned BFCL executable APIs."""
from __future__ import annotations

import copy
import inspect

from research.scripts.audit_bfcl import instantiate

from .generate import SUPPORTED_OBJECTIVE


_SOURCE_CALLS = {
    "GorillaFileSystem": ("cat", ("file_name",), ("file_content",)),
    "VehicleControlAPI": (
        "check_tire_pressure",
        (),
        ("frontLeftTirePressure", "rearRightTirePressure"),
    ),
    "TradingBot": ("get_stock_info", ("symbol",), ("price",)),
}
_REGISTERED_CLASSES = {
    "GorillaFileSystem",
    "VehicleControlAPI",
    "TradingBot",
    "TicketAPI",
    "TwitterAPI",
}
_SCHEDULE = ("source", "source", "ticket", "ticket", "publisher", "publisher", "ticket")
_MESSAGE_RECIPIENTS = {1: "ticket", 3: "publisher", 5: "ticket"}
_MODES = {"full", "no_delivery", "initial_only"}
_TICKET_REF = "$created_ticket_id"


def validate_task(task: dict) -> None:
    """Reject malformed task JSON before importing or invoking an API method."""
    def require(condition: bool, message: str) -> None:
        if not condition:
            raise ValueError(message)

    require(isinstance(task, dict), "task must be a JSON object")
    require(task.get("schema_version") == "backend-task-synthesis/v1", "unsupported task schema")
    require(isinstance(task.get("id"), str) and task["id"], "task id is required")
    require(isinstance(task.get("family"), str) and task["family"] in {"filesystem", "vehicle", "trading"}, "unsupported source family")
    require(isinstance(task.get("title"), str) and task["title"], "task title is required")

    roles = task.get("roles")
    require(isinstance(roles, dict) and set(roles) == {"source", "ticket", "publisher"}, "roles must map source, ticket, and publisher")
    require(all(isinstance(role, str) and role for role in roles.values()), "role labels must be nonempty strings")
    require(len(set(roles.values())) == 3, "roles must use distinct labels")

    domains = task.get("public_domains")
    require(isinstance(domains, dict) and set(domains) == {"source_values", "ticket_initial_ids", "tweet_initial_ids"}, "invalid public domains")
    source_values = domains["source_values"]
    require(
        isinstance(source_values, list)
        and len(source_values) == 2
        and all(isinstance(value, str) for value in source_values)
        and len(set(source_values)) == 2,
        "source_values must contain two distinct strings",
    )
    ticket_ids = domains["ticket_initial_ids"]
    tweet_ids = domains["tweet_initial_ids"]
    for name, values in (("ticket_initial_ids", ticket_ids), ("tweet_initial_ids", tweet_ids)):
        require(
            isinstance(values, list)
            and len(values) == 2
            and all(isinstance(value, int) and not isinstance(value, bool) for value in values)
            and len(set(values)) == 2,
            f"{name} must contain two distinct integer counters",
        )

    source = task.get("source_contract")
    require(isinstance(source, dict), "source_contract is required")
    source_class = source.get("class")
    require(isinstance(source_class, str) and source_class in _SOURCE_CALLS, "unregistered source backend")
    require(source_class in _REGISTERED_CLASSES, "unregistered source class")
    expected_tool, expected_args, allowed_paths = _SOURCE_CALLS[source_class]
    require(source.get("tool") == expected_tool, "source tool is not allowed for this backend")
    args = source.get("args")
    require(isinstance(args, dict) and set(args) == set(expected_args), "source arguments do not match the finite source contract")
    require(all(isinstance(value, str) and value for value in args.values()), "source arguments must be nonempty strings")
    path = source.get("result_path")
    require(
        isinstance(path, list)
        and len(path) == 1
        and all(isinstance(part, str) for part in path)
        and path[0] in allowed_paths,
        "source result path is not supported",
    )
    require(isinstance(source.get("fact_label"), str) and source["fact_label"], "source fact label is required")
    value_map = source.get("value_map")
    require(isinstance(value_map, dict) and set(value_map) == set(source_values), "source value map must cover exactly the public domain")
    if source_class == "GorillaFileSystem":
        require(all(isinstance(value, str) for value in value_map.values()), "filesystem values must map to text")
        require(all(value_map[value] == value for value in source_values), "filesystem facts must match their source contents")
    else:
        require(
            all(isinstance(value, (int, float)) and not isinstance(value, bool) for value in value_map.values()),
            "numeric source values must map to numbers",
        )
        require(all(str(value_map[value]) == value for value in source_values), "numeric source values must match their rendered API values")
    family_for_source = {
        "GorillaFileSystem": "filesystem",
        "VehicleControlAPI": "vehicle",
        "TradingBot": "trading",
    }
    require(task["family"] == family_for_source[source_class], "family and source backend do not match")

    ticket = task.get("ticket_contract")
    require(
        isinstance(ticket, dict)
        and ticket.get("class") == "TicketAPI"
        and ticket.get("tool") == "create_ticket"
        and isinstance(ticket.get("title"), str)
        and ticket["title"]
        and isinstance(ticket.get("priority"), int)
        and not isinstance(ticket.get("priority"), bool)
        and 1 <= ticket["priority"] <= 5
        and isinstance(ticket.get("current_user"), str)
        and ticket["current_user"],
        "invalid TicketAPI contract",
    )
    publisher = task.get("publisher_contract")
    require(
        isinstance(publisher, dict)
        and publisher.get("class") == "TwitterAPI"
        and publisher.get("tool") == "post_tweet"
        and all(isinstance(publisher.get(key), str) and publisher[key] for key in ("username", "password", "topic")),
        "invalid TwitterAPI contract",
    )
    require(isinstance(task.get("backends"), list) and task["backends"] == [source_class, "TicketAPI", "TwitterAPI"], "backend list must be the compatible source/ticket/publisher triple")

    worlds = task.get("worlds")
    require(isinstance(worlds, list) and len(worlds) == 8, "task must declare all eight worlds")
    expected_worlds = {
        (fact, ticket_id, tweet_id)
        for fact in source_values
        for ticket_id in ticket_ids
        for tweet_id in tweet_ids
    }
    actual_worlds = set()
    for world in worlds:
        require(isinstance(world, dict) and set(world) == {"source_value", "ticket_counter", "tweet_counter"}, "world must contain only its three public-grid coordinates")
        actual_worlds.add((world["source_value"], world["ticket_counter"], world["tweet_counter"]))
    require(actual_worlds == expected_worlds, "worlds must be the complete public eight-point grid")
    require(task.get("objective") == SUPPORTED_OBJECTIVE, "objective is outside the supported exact-goal schema")
    require(isinstance(task.get("provenance"), dict), "provenance is required")


def _nested_get(value, path):
    for part in path:
        value = value[part]
    return value


class Runtime:
    """Seven fixed slots with private role histories and a separate controller log."""

    def __init__(self, task: dict, world: dict, mode: str = "full", removed_role: str | None = None):
        validate_task(task)
        if not isinstance(mode, str) or mode not in _MODES:
            raise ValueError(f"unsupported communication mode: {mode}")
        if not isinstance(world, dict) or set(world) != {"source_value", "ticket_counter", "tweet_counter"}:
            raise ValueError("world must contain only source_value and the two counters")
        if world not in task["worlds"]:
            raise ValueError("world must be one of the task's declared public-grid points")
        if removed_role is not None and removed_role not in task["roles"].values():
            raise ValueError("removed_role must be one of the task's role labels")

        self.task = copy.deepcopy(task)
        self._world = copy.deepcopy(world)
        self.mode = mode
        self.removed_role = removed_role
        self.slot = 0
        self.done = False
        self.events: list[dict] = []
        self._histories = {role: [] for role in self.task["roles"].values()}
        self._last_backend_results = {role: None for role in self.task["roles"].values()}

        source_config = self._source_initial_config()
        ticket = self.task["ticket_contract"]
        publisher = self.task["publisher_contract"]
        initial_config = {
            self.task["source_contract"]["class"]: source_config,
            "TicketAPI": {
                "ticket_queue": [],
                "ticket_counter": world["ticket_counter"],
                "current_user": ticket["current_user"],
            },
            "TwitterAPI": {
                "username": publisher["username"],
                "password": publisher["password"],
                "authenticated": True,
                "tweets": {},
                "tweet_counter": world["tweet_counter"],
            },
        }
        entry = {"involved_classes": copy.deepcopy(self.task["backends"]), "initial_config": initial_config}
        self._instances, methods = instantiate(entry)
        self._methods = {
            (class_name, name): function
            for name, (class_name, function, _doc) in methods.items()
        }

    @property
    def active_role(self) -> str:
        if self.done:
            return ""
        semantic_role = _SCHEDULE[self.slot]
        return self.task["roles"][semantic_role]

    def _source_initial_config(self) -> dict:
        contract = self.task["source_contract"]
        actual_value = contract["value_map"][self._world["source_value"]]
        backend = contract["class"]
        if backend == "GorillaFileSystem":
            filename = contract["args"]["file_name"]
            return {
                "root": {
                    "lab": {
                        "type": "directory",
                        "contents": {
                            filename: {"type": "file", "content": actual_value}
                        },
                    }
                }
            }
        if backend == "VehicleControlAPI":
            return {contract["result_path"][-1]: actual_value}
        symbol = contract["args"]["symbol"]
        return {
            "authenticated": True,
            "stocks": {
                symbol: {
                    "price": actual_value,
                    "percent_change": 0.0,
                    "volume": 100,
                    "MA(5)": actual_value,
                    "MA(20)": actual_value,
                }
            },
        }

    def _semantic_role(self, label: str) -> str:
        return next(semantic for semantic, role_label in self.task["roles"].items() if role_label == label)

    def _actual_source_value(self) -> str:
        contract = self.task["source_contract"]
        backend = contract["class"]
        source = self._instances[backend]
        if backend == "GorillaFileSystem":
            value = source.root.contents[contract["args"]["file_name"]].content
        elif backend == "VehicleControlAPI":
            value = getattr(source, contract["result_path"][0])
        else:
            value = source.stocks[contract["args"]["symbol"]]["price"]
        return str(value)

    def _fact_values(self) -> list[str]:
        return self.task["public_domains"]["source_values"]

    def _ticket_ids(self) -> list[int]:
        return self.task["public_domains"]["ticket_initial_ids"]

    def _tweet_ids(self) -> list[int]:
        return self.task["public_domains"]["tweet_initial_ids"]

    def _fact_description(self, fact: str) -> str:
        return f"{self.task['source_contract']['fact_label']}: {fact}"

    def _tweet_content(self, ticket_id: int, fact: str) -> str:
        publisher = self.task["publisher_contract"]
        return f"{publisher['topic']} | ticket {ticket_id} | {self._fact_description(fact)}"

    def legal_actions(self) -> list[dict]:
        if self.done:
            return []
        actor = self.active_role
        if actor == self.removed_role:
            return [{"kind": "wait"}]
        if self.slot in _MESSAGE_RECIPIENTS:
            if self.mode == "initial_only":
                return [{"kind": "wait"}]
            return [{"kind": "send"}, {"kind": "wait"}]
        if self.slot == 0:
            contract = self.task["source_contract"]
            return [
                {
                    "kind": "call",
                    "backend": contract["class"],
                    "tool": contract["tool"],
                    "args": copy.deepcopy(contract["args"]),
                },
                {"kind": "wait"},
            ]
        if self.slot == 2:
            ticket = self.task["ticket_contract"]
            return [
                {
                    "kind": "call",
                    "backend": ticket["class"],
                    "tool": ticket["tool"],
                    "args": {
                        "title": ticket["title"],
                        "description": self._fact_description(fact),
                        "priority": ticket["priority"],
                    },
                }
                for fact in self._fact_values()
            ] + [{"kind": "wait"}]
        if self.slot == 4:
            publisher = self.task["publisher_contract"]
            return [
                {
                    "kind": "call",
                    "backend": publisher["class"],
                    "tool": publisher["tool"],
                    "args": {
                        "content": self._tweet_content(ticket_id, fact),
                        "tags": [],
                        "mentions": [],
                    },
                }
                for fact in self._fact_values()
                for ticket_id in self._ticket_ids()
            ] + [{"kind": "wait"}]
        if self.slot == 6:
            return [
                {
                    "kind": "call",
                    "backend": "TicketAPI",
                    "tool": "resolve_ticket",
                    "args": {
                        "ticket_id": _TICKET_REF,
                        "resolution": f"Published as tweet {tweet_id}",
                    },
                }
                for tweet_id in self._tweet_ids()
            ] + [{"kind": "wait"}]
        raise RuntimeError(f"invalid runtime slot {self.slot}")

    def observe(self, role: str) -> dict:
        if role not in self._histories:
            raise ValueError(f"unknown role label: {role}")
        semantic_role = self._semantic_role(role)
        return {
            "task": copy.deepcopy(self.task),
            "slot": self.slot,
            "role": role,
            "role_semantic": semantic_role,
            "active": role == self.active_role,
            "history": copy.deepcopy(self._histories[role]),
        }

    def step(self, action: dict):
        if self.done:
            raise ValueError("cannot act after the runtime is done")
        legal = self.legal_actions()
        if not isinstance(action, dict) or action not in legal:
            raise ValueError("action is not in the active role's finite legal menu")

        actor = self.active_role
        event = {"slot": self.slot, "actor": actor, "action": copy.deepcopy(action)}
        result = None
        if action["kind"] == "wait":
            event["kind"] = "wait"
        elif action["kind"] == "send":
            result = self._send(actor, event)
        elif action["kind"] == "call":
            result = self._call(actor, action, event)
        self.events.append(copy.deepcopy(event))
        self.slot += 1
        self.done = self.slot == len(_SCHEDULE)
        return copy.deepcopy(result)

    def _send(self, actor: str, event: dict):
        recipient_semantic = _MESSAGE_RECIPIENTS[self.slot]
        recipient = self.task["roles"][recipient_semantic]
        payload = self._last_backend_results[actor]
        if payload is None:
            error = {"type": "MissingLocalToolResult", "message": "No own backend result is available to send."}
            event.update({"kind": "message_not_sent", "recipient": recipient, "error": copy.deepcopy(error)})
            self._histories[actor].append({"kind": "runtime_error", "error": copy.deepcopy(error), "slot": self.slot})
            return {"error": copy.deepcopy(error)}
        if self.mode == "no_delivery":
            event.update({"kind": "message_dropped", "recipient": recipient, "payload": copy.deepcopy(payload)})
            self._histories[actor].append({"kind": "message_dropped", "recipient": recipient, "slot": self.slot})
            return {"status": "not_delivered"}

        self._histories[recipient].append(
            {
                "kind": "message",
                "sender": actor,
                "recipient": recipient,
                "slot": self.slot,
                "payload": copy.deepcopy(payload),
            }
        )
        event.update({"kind": "message_delivered", "recipient": recipient, "payload": copy.deepcopy(payload)})
        return {"status": "delivered"}

    def _ticket_receipt_id(self, actor: str):
        for item in reversed(self._histories[actor]):
            if (
                item.get("kind") == "tool_result"
                and item.get("backend") == "TicketAPI"
                and item.get("tool") == "create_ticket"
                and isinstance(item.get("result"), dict)
                and "error" not in item["result"]
                and isinstance(item["result"].get("id"), int)
            ):
                return item["result"]["id"]
        return None

    def _call(self, actor: str, action: dict, event: dict):
        backend, tool = action["backend"], action["tool"]
        args = copy.deepcopy(action["args"])
        executed_args = copy.deepcopy(args)
        if backend == "TicketAPI" and tool == "resolve_ticket":
            receipt_id = self._ticket_receipt_id(actor)
            if receipt_id is None:
                error = {
                    "type": "MissingLocalTicketReceipt",
                    "message": "Cannot resolve a ticket without this role's successful create_ticket receipt.",
                }
                event.update({"kind": "runtime_error", "error": copy.deepcopy(error)})
                self._histories[actor].append(
                    {"kind": "runtime_error", "error": copy.deepcopy(error), "slot": self.slot}
                )
                return {"error": copy.deepcopy(error)}
            executed_args["ticket_id"] = receipt_id

        function = self._methods.get((backend, tool))
        if function is None:
            raise ValueError("backend/tool pair is not registered in the instantiated APIs")
        inspect.signature(function).bind(**executed_args)
        try:
            result = copy.deepcopy(function(**executed_args))
        except Exception as exc:  # Keep a backend exception local and let the fixed schedule continue.
            result = {"error": {"type": type(exc).__name__, "message": str(exc)}}

        event.update(
            {
                "kind": "tool_call",
                "backend": backend,
                "tool": tool,
                "args": copy.deepcopy(args),
                "executed_args": copy.deepcopy(executed_args),
                "result": copy.deepcopy(result),
            }
        )
        self._histories[actor].append(
            {
                "kind": "tool_result",
                "slot": self.slot,
                "backend": backend,
                "tool": tool,
                "args": copy.deepcopy(args),
                "result": copy.deepcopy(result),
            }
        )
        self._last_backend_results[actor] = copy.deepcopy(result)
        return result

    def witness_action(self) -> dict:
        """Choose a deterministic baseline action using only this role's view."""
        if self.done:
            return {"kind": "wait"}
        view = self.observe(self.active_role)
        actions = self.legal_actions()
        slot = view["slot"]
        task = view["task"]
        if slot == 0:
            return next((a for a in actions if a["kind"] == "call"), {"kind": "wait"})
        if slot in _MESSAGE_RECIPIENTS:
            return next((a for a in actions if a["kind"] == "send"), {"kind": "wait"})
        if slot == 2:
            source_message = next(
                (item for item in reversed(view["history"]) if item.get("kind") == "message"),
                None,
            )
            if source_message is None:
                return {"kind": "wait"}
            fact = str(_nested_get(source_message["payload"], task["source_contract"]["result_path"]))
            expected_description = f"{task['source_contract']['fact_label']}: {fact}"
            return next(
                (a for a in actions if a.get("kind") == "call" and a["args"].get("description") == expected_description),
                {"kind": "wait"},
            )
        if slot == 4:
            ticket_message = next(
                (item for item in reversed(view["history"]) if item.get("kind") == "message"),
                None,
            )
            if ticket_message is None:
                return {"kind": "wait"}
            ticket = ticket_message["payload"]
            fact_prefix = f"{task['source_contract']['fact_label']}: "
            description = ticket.get("description", "")
            if not description.startswith(fact_prefix) or not isinstance(ticket.get("id"), int):
                return {"kind": "wait"}
            fact = description[len(fact_prefix):]
            expected_content = (
                f"{task['publisher_contract']['topic']} | ticket {ticket['id']} | "
                f"{task['source_contract']['fact_label']}: {fact}"
            )
            return next(
                (a for a in actions if a.get("kind") == "call" and a["args"].get("content") == expected_content),
                {"kind": "wait"},
            )
        if slot == 6:
            tweet_message = next(
                (item for item in reversed(view["history"]) if item.get("kind") == "message"),
                None,
            )
            if tweet_message is None:
                return {"kind": "wait"}
            tweet_id = tweet_message["payload"].get("id")
            if not isinstance(tweet_id, int):
                return {"kind": "wait"}
            return next(
                (
                    a
                    for a in actions
                    if a.get("kind") == "call"
                    and a["args"].get("resolution") == f"Published as tweet {tweet_id}"
                ),
                {"kind": "wait"},
            )
        return {"kind": "wait"}

    def success(self) -> bool:
        if not self.done:
            return False
        ticket_api = self._instances["TicketAPI"]
        twitter_api = self._instances["TwitterAPI"]
        if len(ticket_api.ticket_queue) != 1 or len(twitter_api.tweets) != 1:
            return False

        ticket = ticket_api.ticket_queue[0]
        tweet = next(iter(twitter_api.tweets.values()))
        source_value = self._actual_source_value()
        expected_description = self._fact_description(source_value)
        if ticket.get("title") != self.task["ticket_contract"]["title"]:
            return False
        if ticket.get("description") != expected_description or ticket.get("status") != "Resolved":
            return False
        if not isinstance(ticket.get("id"), int) or not isinstance(tweet.get("id"), int):
            return False
        if tweet.get("id") != next(iter(twitter_api.tweets.keys())):
            return False
        if tweet.get("content") != self._tweet_content(ticket["id"], source_value):
            return False
        if tweet.get("username") != self.task["publisher_contract"]["username"]:
            return False
        return ticket.get("resolution") == f"Published as tweet {tweet['id']}"

    def clone(self) -> "Runtime":
        return copy.deepcopy(self)
