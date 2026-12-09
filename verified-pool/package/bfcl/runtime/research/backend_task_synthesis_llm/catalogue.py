"""Safe, source-backed catalogue and snapshots for the pinned local BFCL APIs."""
from __future__ import annotations

import copy
import inspect
import json
import math


METHODS = {
    "GorillaFileSystem": ["cat", "echo", "ls", "touch"],
    "MessageAPI": ["get_user_id", "send_message", "view_messages_sent"],
    "TicketAPI": ["create_ticket", "get_ticket", "resolve_ticket"],
    "TradingBot": ["fund_account", "get_order_details", "get_stock_info", "place_order"],
    "TwitterAPI": ["comment", "get_tweet_comments", "post_tweet"],
    "VehicleControlAPI": [
        "adjustClimateControl", "check_tire_pressure", "displayCarStatus",
        "fillFuelTank", "setHeadlights",
    ],
}
BACKENDS = sorted(METHODS)

_SAMPLE_CONFIGS = {
    "GorillaFileSystem": {
        "root": {"lab": {"type": "directory", "contents": {
            "status.txt": {"type": "file", "content": "inspection ready"},
            "archive": {"type": "directory", "contents": {}},
        }}},
    },
    "MessageAPI": {
        "user_count": 2,
        "user_map": {"Alice": "USR001", "Bob": "USR002"},
        "inbox": [],
        "message_count": 0,
        "current_user": "USR001",
    },
    "TicketAPI": {"ticket_queue": [], "ticket_counter": 100, "current_user": "agent"},
    "TradingBot": {
        "orders": {},
        "account_info": {"account_id": 200, "balance": 5000.0, "binding_card": 0},
        "authenticated": True,
        "market_status": "Open",
        "order_counter": 200,
        "stocks": {"DEMO": {"price": 125.0, "percent_change": 0.0,
                              "volume": 100, "MA(5)": 125.0, "MA(20)": 125.0}},
        "watch_list": [],
        "transaction_history": [],
    },
    "TwitterAPI": {
        "username": "publisher",
        "password": "demo-password",
        "authenticated": True,
        "tweets": {"7": {"id": 7, "username": "publisher", "content": "release",
                          "tags": [], "mentions": []}},
        "comments": {"7": []},
        "retweets": {},
        "following_list": [],
        "tweet_counter": 8,
    },
    "VehicleControlAPI": {
        "fuelLevel": 12.0,
        "acTemperature": 22.0,
        "fanSpeed": 35,
        "acMode": "auto",
        "headLightStatus": "off",
        "frontLeftTirePressure": 34.0,
        "frontRightTirePressure": 32.0,
        "rearLeftTirePressure": 30.0,
        "rearRightTirePressure": 30.0,
    },
}

_SNAPSHOT_PATHS = {
    "GorillaFileSystem": ["files.<relative-path>"],
    "MessageAPI": ["generated_ids", "user_map", "inbox", "message_count", "current_user"],
    "TicketAPI": ["ticket_queue", "ticket_counter", "current_user"],
    "TradingBot": ["orders", "account_info", "authenticated", "market_status", "order_counter", "stocks",
                    "watch_list", "transaction_history"],
    "TwitterAPI": ["username", "authenticated", "tweets", "comments", "retweets", "following_list", "tweet_counter"],
    "VehicleControlAPI": ["fuelLevel", "batteryVoltage", "engine_state", "doorStatus", "acTemperature",
                          "fanSpeed", "acMode", "humidityLevel", "headLightStatus", "parkingBrakeStatus",
                          "brakePedalStatus", "distanceToNextVehicle", "cruiseStatus", "destination",
                          "frontLeftTirePressure", "frontRightTirePressure", "rearLeftTirePressure",
                          "rearRightTirePressure"],
}

_PITFALLS = {
    "GorillaFileSystem": [
        "echo with file_name writes only to a file that already exists; call touch first when needed.",
        "touch returns None on success; None is still a completed call result.",
        "cat, touch, and echo use names in the current directory and do not accept paths.",
    ],
    "MessageAPI": [
        "send_message returns message_id as a nested object such as {new_id: 12345}.",
        "The inbox is global backend state; MessageAPI calls remain active when structured delivery is disabled.",
        "send_message requires current_user to be initialized in the world configuration.",
    ],
    "TicketAPI": [
        "create_ticket and get_ticket may return objects backed by mutable ticket state; freeze each result at call time.",
        "resolve_ticket changes the stored ticket status and returns an operation status, not the ticket object.",
    ],
    "TradingBot": [
        "place_order returns status Pending while get_order_details reports the stored order as Open.",
        "A buy order checks available balance but placing it does not debit the balance.",
        "fund_account transaction timestamps come from the API's seeded random generator.",
    ],
    "TwitterAPI": [
        "post_tweet returns the stored mutable tweet; freeze results at call time.",
        "get_tweet_comments may return the stored mutable comment list; freeze results at call time.",
        "comment requires the tweet ID to exist and the account to be authenticated.",
    ],
    "VehicleControlAPI": [
        "check_tire_pressure marks pressure healthy by the average of four tires, not by checking each tire independently.",
        "setHeadlights with mode auto leaves headLightStatus off in this API.",
        "The API method names preserve their original mixed capitalization.",
    ],
}


def _selected(backends, *, exactly_three=False):
    if not isinstance(backends, (list, tuple)) or not backends:
        raise ValueError("backends must be a nonempty list of registered class names")
    if any(not isinstance(name, str) or name not in METHODS for name in backends):
        raise ValueError("backends contains an unregistered class")
    if len(set(backends)) != len(backends):
        raise ValueError("backends must not contain duplicates")
    if exactly_three and len(backends) != 3:
        raise ValueError("exactly three distinct backends are required")
    return sorted(backends)


def _json_value(value):
    if value is None or isinstance(value, (str, bool, int)):
        return value
    if isinstance(value, float):
        if not math.isfinite(value):
            raise ValueError("backend state contains a non-finite number")
        return value
    if isinstance(value, dict):
        out = {}
        for key in sorted(value, key=str):
            key_string = str(key)
            normalized = key_string.lower()
            if (key_string.startswith("_") or normalized == "binding_card"
                    or any(secret in normalized for secret in ("password", "secret", "token", "credential"))):
                continue
            if key_string in out:
                raise ValueError(f"backend state has colliding JSON keys: {key_string}")
            out[key_string] = _json_value(value[key])
        return out
    if isinstance(value, (list, tuple)):
        return [_json_value(item) for item in value]
    if isinstance(value, set):
        items = [_json_value(item) for item in value]
        return sorted(items, key=lambda item: json.dumps(item, sort_keys=True, ensure_ascii=False))
    raise ValueError(f"backend state contains a non-JSON value: {type(value).__name__}")


def instantiate_world(backends, world):
    """Create isolated API instances and only their qualified allowlisted methods."""
    selected = _selected(backends)
    if not isinstance(world, dict) or set(world) != set(selected):
        raise ValueError("world must configure exactly the selected backends")
    try:
        json.dumps(world, ensure_ascii=False, allow_nan=False)
    except (TypeError, ValueError) as exc:
        raise ValueError("world configuration must contain finite JSON values") from exc

    from research.scripts.audit_bfcl import instantiate

    instances = {}
    methods = {}
    for backend in selected:
        config = copy.deepcopy(world[backend])
        if not isinstance(config, dict):
            raise ValueError(f"{backend} initial configuration must be an object")
        if backend == "MessageAPI" and isinstance(config.get("generated_ids"), list):
            config["generated_ids"] = set(config["generated_ids"])
        if backend == "TwitterAPI" and isinstance(config.get("comments"), dict):
            config["comments"] = {
                int(key) if isinstance(key, str) and key.isdigit() else key: value
                for key, value in config["comments"].items()
            }
        created, discovered = instantiate({
            "involved_classes": [backend],
            "initial_config": {backend: config},
        })
        instances[backend] = created[backend]
        for name in METHODS[backend]:
            entry = discovered.get(name)
            if entry is None or entry[0] != backend:
                raise RuntimeError(f"allowlisted API method is missing: {backend}.{name}")
            methods[f"{backend}.{name}"] = entry[1]
    return instances, methods


def _filesystem_snapshot(instance):
    files = {}

    def walk(directory, prefix=""):
        for name, item in sorted(directory.contents.items()):
            path = f"{prefix}{name}"
            if hasattr(item, "contents") and isinstance(item.contents, dict):
                files[path + "/"] = None
                walk(item, path + "/")
            elif hasattr(item, "content"):
                files[path] = str(item.content)
            else:
                raise ValueError("filesystem contains an unsupported item")

    walk(instance.root)
    return {"files": files}


def snapshot(instances):
    """Return a deterministic, JSON-only view of public backend state."""
    if not isinstance(instances, dict):
        raise ValueError("instances must map backend class names to API objects")
    result = {}
    for backend in sorted(instances):
        if backend not in METHODS:
            raise ValueError(f"unregistered backend in snapshot: {backend}")
        instance = instances[backend]
        if backend == "GorillaFileSystem":
            state = _filesystem_snapshot(instance)
        else:
            state = {
                key: value for key, value in vars(instance).items()
                if not key.startswith("_") and key != "long_context"
            }
            state = _json_value(state)
        result[backend] = state
    return result


_EXAMPLE_CALLS = {
    'GorillaFileSystem': [('cat', {'file_name': 'status.txt'}),
                         ('echo', {'file_name': 'status.txt', 'content': 'example log'})],
    'MessageAPI': [('get_user_id', {'user': 'Bob'}),
                   ('send_message', {'receiver_id': 'USR002', 'message': 'example notice'})],
    'TicketAPI': [('create_ticket', {'title': 'Example', 'description': 'example issue', 'priority': 1}),
                  ('get_ticket', {'ticket_id': 100}),
                  ('resolve_ticket', {'ticket_id': 100, 'resolution': 'example resolution'})],
    'TradingBot': [('get_stock_info', {'symbol': 'DEMO'}),
                   ('place_order', {'order_type': 'Buy', 'symbol': 'DEMO', 'price': 125.0, 'amount': 1}),
                   ('get_order_details', {'order_id': 200})],
    'TwitterAPI': [('comment', {'tweet_id': 7, 'comment_content': 'example signal'}),
                   ('get_tweet_comments', {'tweet_id': 7}),
                   ('post_tweet', {'content': 'example publication'})],
    'VehicleControlAPI': [('check_tire_pressure', {}), ('displayCarStatus', {'option': 'fuel'}),
                          ('setHeadlights', {'mode': 'on'}),
                          ('adjustClimateControl', {'temperature': 21.0})],
}


def _sample_calls(backend, config):
    instances, methods = instantiate_world([backend], {backend: config})
    samples = []
    for name, arguments in _EXAMPLE_CALLS[backend]:
        result = copy.deepcopy(methods[f'{backend}.{name}'](**arguments))
        samples.append({'method': name, 'arguments': arguments, 'result': _json_value(result),
                        'state_after': snapshot(instances)[backend]})
    return samples


def catalogue_for(backends):
    """Describe one selected triple using signatures and docs from local source."""
    selected = _selected(backends, exactly_three=True)
    catalogue = []
    for backend in selected:
        config = copy.deepcopy(_SAMPLE_CONFIGS[backend])
        instances, methods = instantiate_world([backend], {backend: config})
        rows = []
        for name in METHODS[backend]:
            function = methods[f"{backend}.{name}"]
            rows.append({
                "name": name,
                "signature": str(inspect.signature(function)),
                "doc": inspect.getdoc(function) or "",
            })
        catalogue.append({
            "name": backend,
            "methods": rows,
            "sample_initial_config": config,
            "sample_snapshot": snapshot(instances)[backend],
            "snapshot_paths": copy.deepcopy(_SNAPSHOT_PATHS[backend]),
            "known_pitfalls": copy.deepcopy(_PITFALLS[backend]),
            "sample_calls": _sample_calls(backend, config),
            "sample_calls_scope": "Sequential native API documentation examples on a separate instance; these are not a task template or hidden game state.",
        })
    return {"backends": catalogue}
