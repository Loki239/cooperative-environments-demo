"""Versioned chat contract, independent of the physical WorldSpec.

Membership is an unordered identity set, not a disclosure of private roles.
Confidential edges remain pair-only authoring hints, not content DLP.
"""
from copy import deepcopy
from itertools import combinations

from .kernel import digest
from .rewards import actor_team, validate_rewards

VERSION = "tool-chat-v1"


def _integer(value, name, minimum=0):
    if type(value) is not int or value < minimum:
        raise ValueError("invalid " + name)
    return value


def make_contract(spec, *, edges=None, confidential=(), transport="maximal_cliques",
                  channels=None, payloads=None, horizon=None, delay=1,
                  max_messages=None, max_recipient_copies=None, max_chars=1600):
    actors = sorted(spec["actors"])
    validate_rewards(spec)
    teammates = {a: set(actor_team(spec, a)['members']) for a in actors}
    if len(set(actors)) != len(actors) or "send_message" in {a["id"] for a in spec["actions"]}:
        raise ValueError("duplicate actor or reserved send_message operation")
    if transport not in {"pairs", "maximal_cliques"}:
        raise ValueError("unknown transport")
    horizon = spec["horizon"] if horizon is None else _integer(horizon, "horizon", 1)
    delay = _integer(delay, "delay", 1)
    pairs = set()
    for pair in combinations(actors, 2) if edges is None else edges:
        if edges is None and pair[1] not in teammates[pair[0]]:
            continue
        if len(pair) != 2 or pair[0] == pair[1] or not set(pair) <= set(actors):
            raise ValueError("invalid edge")
        if pair[1] not in teammates[pair[0]]:
            raise ValueError("communication edge crosses reward teams")
        pairs.add(tuple(sorted(pair)))
    private = {tuple(sorted(p)) for p in confidential}
    if not private <= pairs:
        raise ValueError("confidential annotation on absent edge")
    if channels is None:
        groups = set(private)
        public = pairs - private
        if transport == "pairs":
            groups |= public
        else:
            candidates = [frozenset(c) for n in range(2, len(actors) + 1)
                          for c in combinations(actors, n)
                          if all(tuple(sorted(p)) in public for p in combinations(c, 2))]
            groups |= {tuple(sorted(c)) for c in candidates if not any(c < d for d in candidates)}
        channels = [{"id": "chat_" + str(i), "members": list(g), "anonymous": False}
                    for i, g in enumerate(sorted(groups))]
    canonical = []
    for channel in channels:
        if set(channel) != {"id", "members", "anonymous"}:
            raise ValueError("invalid channel fields")
        members = sorted(channel["members"])
        if (not isinstance(channel["id"], str) or not channel["id"] or
                type(channel["anonymous"]) is not bool or len(members) < 2 or
                len(set(members)) != len(members) or not set(members) <= set(actors)):
            raise ValueError("invalid channel")
        if not channel["anonymous"]:
            if any(tuple(sorted(p)) not in pairs for p in combinations(members, 2)):
                raise ValueError("named channel is not a clique")
            if len(members) > 2 and any(tuple(sorted(p)) in private for p in combinations(members, 2)):
                raise ValueError("confidential edge in a group")
        if any(a not in teammates[members[0]] for a in members):
            raise ValueError("chat crosses reward teams")
        canonical.append(dict(id=channel["id"], members=members, anonymous=channel["anonymous"]))
    if len({c["id"] for c in canonical}) != len(canonical):
        raise ValueError("duplicate channel id")
    if payloads is not None:
        if not isinstance(payloads, list) or not payloads or any(not isinstance(p, str) for p in payloads):
            raise ValueError("payloads must be a nonempty string alphabet or null")
        payloads = sorted(set(payloads))
    max_chars = _integer(max_chars, "max_chars", 1)
    if payloads and any(len(p) > max_chars for p in payloads):
        raise ValueError("payload exceeds max_chars")
    return dict(version=VERSION, scheduler="joint_tool_tick", actors=actors,
                edges=[dict(members=list(p), confidential=p in private) for p in sorted(pairs)],
                channels=sorted(canonical, key=lambda c: c["id"]), payloads=payloads,
                horizon=horizon, delay=delay, max_chars=max_chars,
                max_messages=_integer(horizon if max_messages is None else max_messages, "max_messages"),
                max_recipient_copies=_integer(horizon * (len(actors)-1) if max_recipient_copies is None
                                             else max_recipient_copies, "max_recipient_copies"))


def validate_contract(spec, contract):
    if not isinstance(contract, dict) or contract.get("version") != VERSION or contract.get("scheduler") != "joint_tool_tick":
        raise ValueError("unsupported communication protocol")
    rebuilt = make_contract(spec, edges=[e["members"] for e in contract["edges"]],
        confidential=[e["members"] for e in contract["edges"] if e["confidential"]],
        channels=contract["channels"], payloads=contract["payloads"], horizon=contract["horizon"],
        delay=contract["delay"], max_messages=contract["max_messages"],
        max_recipient_copies=contract["max_recipient_copies"], max_chars=contract["max_chars"])
    if digest(rebuilt) != digest(contract):
        raise ValueError("noncanonical or unsupported communication contract")
    return deepcopy(rebuilt)
