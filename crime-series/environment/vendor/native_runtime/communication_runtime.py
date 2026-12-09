"""One dispatcher and authoritative shared chat histories for play and proofs."""
from copy import deepcopy
from itertools import product
import json

from .communication_contract import validate_contract
from .kernel import World, digest

WAIT = {"id": "wait", "args": {}}


class ChatWorld:
    def __init__(self, spec, contract, overrides=None, *, delivery=True):
        if type(delivery) is not bool:
            raise ValueError("delivery must be boolean")
        self.spec = deepcopy(spec)
        self.contract = validate_contract(spec, contract)
        physical = deepcopy(spec)
        physical["horizon"] = contract["horizon"]
        self.world = World(physical, overrides)
        self.actors = self.world.actors
        self.channels = {c["id"]: c for c in self.contract["channels"]}
        self.delivery = delivery
        self.chats = {c: [] for c in self.channels}
        self.pending = []
        self.sent = {a: 0 for a in self.actors}
        self.copies = {a: 0 for a in self.actors}
        self.failed = False

    @property
    def round(self):
        return self.world.round

    def success(self):
        return not self.failed and self.world.success()

    def rewards(self):
        from .rewards import team_rewards
        return team_rewards(self.spec, self.world.state, failed=self.failed)

    def reward(self, team_id=None):
        from .rewards import select_team
        return self.rewards()[select_team(self.spec, team_id)['id']]

    @property
    def done(self):
        return self.failed or self.world.terminal() or self.round >= self.contract["horizon"]

    def snapshot(self):
        return deepcopy(dict(physical=self.world.snapshot(), chats=self.chats,
            pending=self.pending, sent=self.sent, copies=self.copies, failed=self.failed,
            contract_hash=digest(self.contract), delivery=self.delivery))

    def restore(self, snapshot):
        if snapshot.get("contract_hash") != digest(self.contract) or snapshot.get("delivery") != self.delivery:
            raise ValueError("snapshot communication contract mismatch")
        self.world.restore(snapshot["physical"])
        for key in ("chats", "pending", "sent", "copies", "failed"):
            setattr(self, key, deepcopy(snapshot[key]))

    def observe(self, actor):
        view = self.world.observe(actor)
        from .rewards import explicit_rewards, actor_team
        if explicit_rewards(self.spec):
            view['team'] = deepcopy(actor_team(self.spec, actor))
        view["chats"] = [dict(id=c["id"], members=deepcopy(c["members"]), anonymous=c["anonymous"],
                              history=deepcopy(self.chats[c["id"]]))
                         for c in self.contract["channels"] if actor in c["members"]]
        if view["chats"]:
            view["tools"].append(dict(id="send_message", parameters=dict(
                chat_id=[c["id"] for c in view["chats"]], content=deepcopy(self.contract["payloads"]))))
        view["communication_budget"] = dict(messages_left=self.contract["max_messages"]-self.sent[actor],
            recipient_copies_left=self.contract["max_recipient_copies"]-self.copies[actor])
        view["terminated"] = self.done
        return view

    def tool_schema(self, actor):
        choices = []
        for tool in self.world.observe(actor)["tools"] + [dict(id="wait", parameters={})]:
            choices.append(dict(type="object", properties=dict(
                id={"const": tool["id"]}, args=dict(type="object", properties={
                    k: {"enum": v} for k, v in tool["parameters"].items()},
                    required=list(tool["parameters"]), additionalProperties=False)),
                required=["id", "args"], additionalProperties=False))
        ids = [c["id"] for c in self.contract["channels"] if actor in c["members"]]
        if ids:
            content = {"type": "string", "maxLength": self.contract["max_chars"]}
            if self.contract["payloads"] is not None:
                content["enum"] = self.contract["payloads"]
            choices.append(dict(type="object", properties=dict(id={"const": "send_message"},
                args=dict(type="object", properties=dict(chat_id={"enum": ids}, content=content),
                          required=["chat_id", "content"], additionalProperties=False)),
                required=["id", "args"], additionalProperties=False))
        return {"oneOf": choices}

    def calls(self, actor, payloads=None):
        """Static owned-call alphabet; guards never filter hidden-dependent menus."""
        calls = [deepcopy(WAIT)]
        for action in self.spec["actions"]:
            if actor not in action["owners"]:
                continue
            params = action.get("parameters", {})
            for values in product(*params.values()):
                calls.append(dict(id=action["id"], args=dict(zip(params, values))))
        alphabet = self.contract["payloads"] if payloads is None else payloads
        if alphabet is None:
            raise ValueError("finite search payload alphabet required")
        for c in self.contract["channels"]:
            if actor in c["members"]:
                calls += [dict(id="send_message", args=dict(chat_id=c["id"], content=p)) for p in alphabet]
        return calls

    def step_joint(self, actions):
        if self.done:
            return {"ok": False, "success": self.success()}
        if set(actions) != set(self.actors):
            self.failed = True
            return {"ok": False, "success": False}
        physical, posts = {}, []
        for actor in self.actors:
            call = actions[actor]
            if isinstance(call, dict) and call.get("id") == "send_message":
                args = call.get("args")
                if (set(call) != {"id", "args"} or not isinstance(args, dict) or
                        set(args) != {"chat_id", "content"} or not isinstance(args["chat_id"], str)):
                    self.failed = True
                    return {"ok": False, "success": False}
                channel = self.channels.get(args["chat_id"])
                content = args["content"]
                if (channel is None or actor not in channel["members"] or not isinstance(content, str) or
                        len(content) > self.contract["max_chars"] or
                        self.contract["payloads"] is not None and content not in self.contract["payloads"] or
                        self.sent[actor] >= self.contract["max_messages"] or
                        self.copies[actor]+len(channel["members"])-1 > self.contract["max_recipient_copies"]):
                    self.failed = True
                    return {"ok": False, "success": False}
                posts.append(dict(actor=actor, chat_id=channel["id"], content=content,
                                  due=self.round+self.contract["delay"]))
                physical[actor] = deepcopy(WAIT)
            else:
                physical[actor] = call
        outcome = self.world.step_joint(physical)
        if not outcome["ok"]:
            self.failed = True
            return {"ok": False, "success": False}
        for post in posts:
            self.sent[post["actor"]] += 1
            self.copies[post["actor"]] += len(self.channels[post["chat_id"]]["members"])-1
        if self.delivery:
            self.pending.extend(posts)
        for channel in self.contract["channels"]:
            due = [p for p in self.pending if p["chat_id"] == channel["id"] and p["due"] <= self.round]
            if due:
                messages = [dict(content=p["content"], **({} if channel["anonymous"] else {"sender": p["actor"]})) for p in due]
                messages.sort(key=lambda p: json.dumps(p, sort_keys=True, ensure_ascii=False))
                self.chats[channel["id"]].append(dict(tick=self.round, messages=messages))
        self.pending = [p for p in self.pending if p["due"] > self.round]
        return {"ok": True, "success": self.success()}


def history_key(history, observation):
    return digest(dict(history=history, observation=observation))


def play_policy(spec, contract, overrides, policy, *, delivery=True, max_ticks=None):
    """Callback receives only actor and private history, never the environment."""
    env = ChatWorld(spec, contract, overrides, delivery=delivery)
    histories = {a: [] for a in env.actors}
    trace = []
    for _ in range(min(contract["horizon"], max_ticks or contract["horizon"])):
        if env.done:
            break
        views = {a: env.observe(a) for a in env.actors}
        joint = {a: deepcopy(policy(a, deepcopy(histories[a]), deepcopy(views[a]))) for a in env.actors}
        feedback = env.step_joint(joint)
        trace.append(dict(tick=env.round, observations=views, calls=joint, feedback=feedback))
        for a in env.actors:
            histories[a].append(dict(observation=views[a], call=joint[a]))
    return dict(success=env.success(), rewards=env.rewards(), ticks=env.round, trace=trace)


def execute_episode(spec, contract, overrides, client, *, delivery=True):
    """LLM/JSON tool adapter sharing the very same dispatcher as CPU replay."""
    def policy(actor, history, view):
        system = ("Control only your own role. Use one tool call {id,args} per turn. "
                  "Maximize your team's terminal reward. All members of a reward team share that reward; other teams may have different interests. "
                  "physical_goal is the success predicate, not a replacement for numeric reward. terminal_condition ends play; the decision limit also ends play. "
                  "send_message(chat_id,content) publishes to that chat after the declared delay. "
                  "Read your accessible chat histories. Private reasoning/plain text sends nothing. "
                  "Wrong but legal content executes. Return one JSON tool call.\nRULES:\n")
        # Reuse the existing non-leaking rule projection, not instance defaults.
        from .qwen_eval import public_rules
        from .rewards import reward_model
        physical=public_rules({**spec,"horizon":contract['horizon']})
        physical.update(**reward_model(spec),terminal_condition=spec.get('terminal',spec['goal']))
        rules = dict(physical=physical, communication={k: deepcopy(contract[k]) for k in
            ("version", "scheduler", "horizon", "delay", "max_messages", "max_recipient_copies", "max_chars", "payloads")})
        packet = [dict(role="system", content=system+json.dumps(rules, ensure_ascii=False)),
                  dict(role="user", content=json.dumps(dict(history=history, observation=view), ensure_ascii=False))]
        return client.complete(packet, env_schema[actor], dict(actor=actor, tick=view["round"], phase="TOOL"))
    env_schema = {a: ChatWorld(spec, contract, overrides).tool_schema(a) for a in spec["actors"]}
    return play_policy(spec, contract, overrides, policy, delivery=delivery)
