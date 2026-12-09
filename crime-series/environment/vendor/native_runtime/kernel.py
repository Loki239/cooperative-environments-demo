"""Small, domain-independent finite transition interpreter and bounded CPU search.

No eval, imports or callbacks from candidate data. Action IDs are authored in
WorldSpec, not selected from a domain-action registry. This does NOT validate
fidelity to a source story or prove distributed communication necessity.
"""
from collections import deque
from copy import deepcopy
from itertools import product
import hashlib
import json
import time


LANGUAGE_VERSION = "finite-world-expressions-v0"
OPS = {"eq", "ne", "and", "or", "not", "ge", "gt", "le", "lt", "add", "sub", "if"}


class SearchLimit(RuntimeError):
    pass


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False,
                                     separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def domain(field):
    kind = field["kind"]
    if kind == "bool":
        return [False, True]
    if kind == "enum":
        if not isinstance(field["values"], list) or any(v is not None and type(v) not in (str, int, bool) for v in field["values"]):
            raise ValueError("enum values must be primitive literals")
        return field["values"]
    if kind == "int":
        if type(field["min"]) is not int or type(field["max"]) is not int or not 0 <= field["max"]-field["min"] <= 63:
            raise ValueError("integer domains must contain 1-64 bounded values")
        return list(range(field["min"], field["max"]+1))
    raise ValueError("unsupported field kind: " + str(kind))


def value_valid(value, field):
    return any(type(value) is type(v) and value == v for v in domain(field))


def references(expr, kind="var"):
    if not isinstance(expr, dict):
        return set()
    if kind in expr:
        return {expr[kind]}
    out = set()
    for value in expr.values():
        for item in value if isinstance(value, list) else [value]:
            out |= references(item, kind)
    return out


def expression_type(expr, fields, params=None):
    params = params or {}
    if not isinstance(expr, dict):
        if type(expr) is bool:
            return "bool"
        if type(expr) is int:
            return "int"
        if expr is None or isinstance(expr, str):
            return "atom"
        raise ValueError("invalid expression literal")
    if len(expr) != 1:
        raise ValueError("expression must have exactly one operator")
    op, operands = next(iter(expr.items()))
    if op == "var":
        if operands not in fields:
            raise ValueError("unknown state reference: " + str(operands))
        return fields[operands]["kind"] if fields[operands]["kind"] != "enum" else "atom"
    if op == "arg":
        if operands not in params:
            raise ValueError("unknown argument reference: " + str(operands))
        kinds = {expression_type(v, fields) for v in params[operands]}
        if len(kinds) != 1:
            raise ValueError("argument domain must have one primitive type")
        return kinds.pop()
    if op not in OPS or not isinstance(operands, list):
        raise ValueError("unsupported expression operator: " + str(op))
    expected = 3 if op == "if" else 1 if op == "not" else 2
    if (op in {"and", "or"} and not operands) or (op not in {"and", "or"} and len(operands) != expected):
        raise ValueError("wrong expression arity: " + op)
    types = [expression_type(e, fields, params) for e in operands]
    if op in {"and", "or", "not"}:
        if any(t != "bool" for t in types):
            raise ValueError("boolean operator requires booleans")
        return "bool"
    if op in {"add", "sub", "ge", "gt", "le", "lt"}:
        if types != ["int", "int"]:
            raise ValueError("numeric operator requires integers")
        return "int" if op in {"add", "sub"} else "bool"
    if op == "if":
        if types[0] != "bool" or types[1] != types[2]:
            raise ValueError("if requires a boolean and same-type alternatives")
        return types[1]
    # Equality is defined for all finite primitive values, including nullable
    # readings. Runtime equality distinguishes booleans from integers.
    return "bool"


def evaluate(expr, state, args=None):
    if not isinstance(expr, dict):
        return expr
    op, operands = next(iter(expr.items()))
    if op == "var":
        return state[operands]
    if op == "arg":
        return (args or {})[operands]
    if op == "if":
        return evaluate(operands[1] if evaluate(operands[0], state, args) else operands[2], state, args)
    if op == "and":return all(evaluate(e,state,args) for e in operands)
    if op == "or":return any(evaluate(e,state,args) for e in operands)
    values = [evaluate(e, state, args) for e in operands]
    if op == "and": return all(values)
    if op == "or": return any(values)
    if op == "not": return not values[0]
    if op == "eq": return type(values[0]) is type(values[1]) and values[0] == values[1]
    if op == "ne": return not (type(values[0]) is type(values[1]) and values[0] == values[1])
    if op == "ge": return values[0] >= values[1]
    if op == "gt": return values[0] > values[1]
    if op == "le": return values[0] <= values[1]
    if op == "lt": return values[0] < values[1]
    if op == "add": return values[0] + values[1]
    if op == "sub": return values[0] - values[1]
    raise ValueError("unsupported operator")


def validate_spec(spec):
    """Static syntax/type/reference/permission gates. Does not certify physics."""
    try:
        pending=[(spec,0)];nodes=0
        while pending:
            value,depth=pending.pop();nodes+=1
            if nodes>12000 or depth>32:
                raise ValueError("specification AST exceeds prototype size/depth bounds")
            children=value.values() if isinstance(value,dict) else value if isinstance(value,list) else []
            pending.extend((child,depth+1) for child in children)
        if spec.get("language_version") != LANGUAGE_VERSION:
            raise ValueError("unsupported language_version")
        actors = spec["actors"]
        if not 1 <= len(actors) <= 5 or len(set(actors)) != len(actors):
            raise ValueError("actors must contain 1-5 distinct names (single actor allowed for unadapted sources)")
        fields = spec["state"]
        if not isinstance(fields, dict) or not 1 <= len(fields) <= 40:
            raise ValueError("state must have 1-40 fields")
        for name, f in fields.items():
            values = domain(f)
            if not values or len(values) > 64 or len({digest(v) for v in values}) != len(values):
                raise ValueError("finite nonempty unique field domains required: " + name)
            if not value_valid(f["initial"], f):
                raise ValueError("initial value outside field domain: " + name)
            visibility = f["visible_to"]
            if not isinstance(visibility, list) or any(a not in actors + ["public"] for a in visibility):
                raise ValueError("invalid visibility: " + name)
            if type(f.get("mutable", True)) is not bool:
                raise ValueError("mutable must be boolean")
        knobs=spec["instance_parameters"]
        if not isinstance(knobs,list) or len(set(knobs))!=len(knobs) or not set(knobs)<=set(fields):
            raise ValueError("instance_parameters must name distinct declared state fields")
        ids = set()
        for a in spec["actions"]:
            if a["id"] == "wait" or a["id"] in ids:
                raise ValueError("duplicate/reserved action ID")
            ids.add(a["id"])
            if not a["owners"] or not set(a["owners"]) <= set(actors):
                raise ValueError("invalid action owners")
            params = a.get("parameters", {})
            if any(not isinstance(v, list) or not v or len(v) > 16 for v in params.values()):
                raise ValueError("finite argument domains required")
            if expression_type(a["guard"], fields, params) != "bool":
                raise ValueError("action guard must be boolean")
            # Prevent hidden correct answers from leaking through action availability.
            for name in references(a["guard"]):
                visible = set(fields[name]["visible_to"])
                if "public" not in visible and not set(a["owners"]) <= visible:
                    raise ValueError("guard reads non-owner hidden information: " + a["id"] + "/" + name)
            if not a["effects"]:
                raise ValueError("empty action effects")
            for name, expr in a["effects"].items():
                if name not in fields or not fields[name].get("mutable", True):
                    raise ValueError("effect writes unknown/immutable field: " + name)
                expected = fields[name]["kind"] if fields[name]["kind"] != "enum" else "atom"
                if expression_type(expr, fields, params) != expected:
                    # Enum may contain finite integers, e.g. a private reading plus null.
                    if not (fields[name]["kind"] == "enum" and expression_type(expr, fields, params) in {"int", "bool", "atom"}):
                        raise ValueError("effect type mismatch: " + name)
        for expr in [spec["goal"], spec.get('terminal',spec['goal'])] + spec.get("invariants", []):
            if expression_type(expr, fields) != "bool":
                raise ValueError("goal/invariant must be boolean")
        from .rewards import validate_rewards
        validate_rewards(spec)
        if type(spec["horizon"]) is not int or not 1 <= spec["horizon"] <= 40:
            raise ValueError("horizon outside prototype bounds")
        state = {name: f["initial"] for name, f in fields.items()}
        if evaluate(spec.get('terminal',spec['goal']), state):
            raise ValueError("termination predicate already true in default initial state")
        if any(not evaluate(expr, state) for expr in spec.get("invariants", [])):
            raise ValueError("initial invariant violation")
        return []
    except (ValueError, KeyError, TypeError) as exc:
        return [{"code": "invalid_world_spec", "path": "$", "message": str(exc)}]


class World:
    def __init__(self, spec, overrides=None):
        errors = validate_spec(spec)
        if errors:
            raise ValueError(errors)
        self.spec = deepcopy(spec)
        self.actors = tuple(spec["actors"])
        self.actions = {a["id"]: a for a in spec["actions"]}
        self.state = {name: deepcopy(f["initial"]) for name, f in spec["state"].items()}
        for name, value in (overrides or {}).items():
            if name not in spec["instance_parameters"]:
                raise ValueError("field is not an allowed instance parameter: " + name)
            if name not in self.state or not value_valid(value, spec["state"][name]):
                raise ValueError("invalid instance override: " + name)
            self.state[name] = deepcopy(value)
        if any(not evaluate(e, self.state) for e in spec.get("invariants", [])):
            raise ValueError("instance initial invariant violation")
        if evaluate(spec.get('terminal',spec['goal']),self.state):
            raise ValueError("termination predicate already true after instance overrides")
        self.round = 0

    def snapshot(self):
        return {"state": deepcopy(self.state), "round": self.round, "spec_hash": digest(self.spec)}

    def restore(self, snapshot):
        if snapshot["spec_hash"] != digest(self.spec):
            raise ValueError("snapshot specification mismatch")
        state = snapshot["state"]
        if set(state) != set(self.spec["state"]) or any(not value_valid(v, self.spec["state"][k]) for k,v in state.items()):
            raise ValueError("invalid snapshot state")
        self.state, self.round = deepcopy(state), snapshot["round"]

    def observe(self, actor):
        if actor not in self.actors:
            raise ValueError("unknown actor")
        visible = {k: deepcopy(v) for k, v in self.state.items()
                   if "public" in self.spec["state"][k]["visible_to"] or actor in self.spec["state"][k]["visible_to"]}
        # No hidden-value-dependent filtering of tool names or arguments.
        tools = [{"id":a["id"], "parameters":deepcopy(a.get("parameters", {}))}
                 for a in self.actions.values() if actor in a["owners"]]
        return {"actor":actor, "state":visible, "tools":tools, "round":self.round}

    def success(self):
        return evaluate(self.spec["goal"], self.state)

    def terminal(self):
        return evaluate(self.spec.get('terminal',self.spec['goal']),self.state)

    def rewards(self):
        from .rewards import team_rewards
        return team_rewards(self.spec, self.state)

    def reward(self, team_id=None):
        from .rewards import select_team
        return self.rewards()[select_team(self.spec, team_id)['id']]

    def proposal(self, actor, action):
        if action == {"id":"wait", "args":{}}:
            return {}, None
        if not isinstance(action, dict) or set(action) != {"id", "args"} or not isinstance(action["id"],str):
            return {}, "invalid_action_shape"
        a = self.actions.get(action["id"])
        if a is None or actor not in a["owners"]:
            return {}, "action_not_owned"
        args, params = action["args"], a.get("parameters", {})
        if not isinstance(args, dict) or set(args) != set(params) or any(
                not any(type(v) is type(w) and v == w for w in params[k]) for k,v in args.items()):
            return {}, "invalid_arguments"
        if not evaluate(a["guard"], self.state, args):
            return {}, "precondition_false"
        changes = {name:evaluate(expr, self.state, args) for name,expr in a["effects"].items()}
        if any(not value_valid(value, self.spec["state"][name]) for name,value in changes.items()):
            return {}, "effect_outside_domain"
        return changes, None

    def step_joint(self, actions):
        if set(actions) != set(self.actors):
            raise ValueError("one action per actor required")
        if self.terminal():
            return {"ok":False, "error":"episode_terminated"}
        if self.round >= self.spec["horizon"]:
            return {"ok":False, "error":"horizon_exhausted"}
        writes = {}
        for actor, action in actions.items():
            proposal, error = self.proposal(actor, action)
            if error:
                return {"ok":False,"error":error,"actor":actor}
            if set(writes) & set(proposal):
                return {"ok":False,"error":"joint_write_conflict"}
            writes.update(proposal)
        after = {**self.state, **writes}
        if any(not evaluate(e, after) for e in self.spec.get("invariants", [])):
            return {"ok":False,"error":"invariant_violation"}
        self.state = after
        self.round += 1
        return {"ok":True,"success":self.success()}

    def action_choices(self, actor, max_grounded=256, deadline=None):
        output = [{"id":"wait","args":{}}]
        ground_count=0
        for a in self.actions.values():
            if actor not in a["owners"]:
                continue
            params = a.get("parameters", {})
            combinations=1
            for values in params.values():combinations*=len(values)
            ground_count+=combinations
            if ground_count>max_grounded:
                raise SearchLimit("ground_action_limit")
            for values in product(*(params[k] for k in params)):
                if deadline is not None and time.monotonic()>deadline:
                    raise SearchLimit("CPU_time_limit")
                action = {"id":a["id"],"args":dict(zip(params,values))}
                if self.proposal(actor,action)[1] is None:
                    output.append(action)
        return output


def bounded_reachability(spec, overrides=None, max_states=4000, max_seconds=3, max_joint_choices=1024, _state_for_continuation=None):
    """Omniscient BFS witness only. No witness by the bound is NOT global UNSAT."""
    env = World(spec, overrides)
    if _state_for_continuation is not None:
        # Evaluator-only continuation, never the task-generator override path.
        snap=env.snapshot();snap["state"]=deepcopy(_state_for_continuation);env.restore(snap)
    began=time.monotonic()
    queue = deque([(env.snapshot(), [])])
    seen = {digest(env.state)}
    while queue:
        if time.monotonic()-began>max_seconds:
            return {"outcome":"unknown","reason":"CPU_time_limit","states_explored":len(seen)}
        snap, path = queue.popleft()
        env.restore(snap)
        if env.success():
            return {"outcome":"witness_found", "rounds":len(path), "states_explored":len(seen), "plan":path,
                    "scope":"centralized finite-state reachability only"}
        if len(path) >= spec["horizon"]:
            continue
        try:
            choices = [env.action_choices(actor,deadline=began+max_seconds) for actor in env.actors]
        except SearchLimit as exc:
            return {"outcome":"unknown","reason":str(exc),"states_explored":len(seen)}
        combinations=1
        for space in choices:combinations*=len(space)
        if combinations>max_joint_choices:
            return {"outcome":"unknown","reason":"joint_branch_limit","states_explored":len(seen)}
        for joint in product(*choices):
            if time.monotonic()-began>max_seconds:
                return {"outcome":"unknown","reason":"CPU_time_limit","states_explored":len(seen)}
            env.restore(snap)
            actions = dict(zip(env.actors, joint))
            if not env.step_joint(actions)["ok"]:
                continue
            key = digest(env.state)
            if key in seen:
                continue
            seen.add(key)
            if len(seen) > max_states:
                return {"outcome":"unknown", "reason":"state_limit", "states_explored":len(seen)}
            queue.append((env.snapshot(), path+[deepcopy(actions)]))
    return {"outcome":"no_witness_within_horizon", "horizon":spec["horizon"], "states_explored":len(seen),
            "scope":"reachable states in this finite instance and declared horizon; not a distributed-policy result"}


def transition_signature(action):
    """Only catches a pure action-ID rename, not arbitrary semantic equivalence."""
    return digest({k:v for k,v in action.items() if k not in {"id","description","label"}})


def extension_regression(base, extended, overrides, old_plan):
    left, right = World(base, overrides), World(extended, overrides)
    fields = set(base["state"])
    for joint in old_plan:
        if left.step_joint(joint) != right.step_joint(joint):
            return False
        if left.state != {k:v for k,v in right.state.items() if k in fields}:
            return False
    return left.success() == right.success()


def truthful_broadcast_witness(spec, initial_worlds, max_worlds=16):
    """Try to stitch central plans into a legal full-broadcast team policy.

    Truthful current local views are broadcast at one pre-ACT TALK barrier. A
    shared information-history key must prescribe one joint action. Conflicting
    central witnesses return UNKNOWN: different plans might still work. Success
    certifies this finite ensemble/observation/channel contract only, not the
    absence of silent policies or support for restricted voice/gesture channels.
    """
    if not initial_worlds:
        return {"outcome":"invalid","reason":"empty_hidden_ensemble"}
    if len(initial_worlds)>max_worlds:
        return {"outcome":"unknown","reason":"hidden_ensemble_limit"}
    table={};plans=[]
    for overrides in initial_worlds:
        witness=bounded_reachability(spec,overrides)
        if witness["outcome"]!="witness_found":
            return {"outcome":"unknown","reason":"central_witness_missing","detail":witness["outcome"]}
        env=World(spec,overrides);history=[]
        for joint in witness["plan"]:
            # Each entry is exactly what the actors can collect before ACT by
            # sending their current projected view, never a controller snapshot.
            views={actor:env.observe(actor) for actor in env.actors}
            key=digest(history+[{"truthful_pre_ACT_views":views}])
            if key in table and table[key]!=joint:
                return {"outcome":"unknown","reason":"omniscient_witnesses_conflict_on_lawful_history"}
            table[key]=deepcopy(joint)
            assert env.step_joint(joint)["ok"]
            history.append({"truthful_pre_ACT_views":views,"joint_actions":deepcopy(joint)})
        plans.append(witness["plan"])
    # Replay by lawful history lookup, not by selecting a plan using hidden values.
    for overrides in initial_worlds:
        env=World(spec,overrides);history=[]
        for _ in range(spec["horizon"]):
            views={actor:env.observe(actor) for actor in env.actors}
            # All roles reconstruct the same ordered union from their own view
            # and the other roles' truthful packets at the TALK barrier.
            role_keys=[]
            for actor in env.actors:
                delivered={other:deepcopy(views[other]) for other in env.actors if other!=actor}
                reconstructed={**delivered,actor:deepcopy(views[actor])}
                role_keys.append(digest(history+[{"truthful_pre_ACT_views":reconstructed}]))
            assert len(set(role_keys))==1
            key=role_keys[0]
            if key not in table:return {"outcome":"unknown","reason":"lawful_policy_missing_history"}
            joint={actor:deepcopy(table[key][actor]) for actor in env.actors}
            if not env.step_joint(joint)["ok"]:
                return {"outcome":"invalid","reason":"lawful_policy_replay_failed"}
            history.append({"truthful_pre_ACT_views":views,"joint_actions":joint})
            if env.success():break
        if not env.success():return {"outcome":"invalid","reason":"lawful_policy_did_not_reach_goal"}
    return {"outcome":"finite_ensemble_team_witness_found","worlds":len(initial_worlds),
            "policy_history_entries":len(table),"policy_table_hash":digest(table),
            "controller_only_policy_table":table,
            "assumptions":["unrestricted truthful broadcast of current lawful views each TALK",
                           "deterministic finite worlds and declared horizon","the supplied finite hidden ensemble"],
            "no_text_optimality":"not checked","source_fidelity":"not certified"}
