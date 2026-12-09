"""Exact optimization over a finite set of equally weighted worlds.

Enumerate successful paths, then find the largest set of worlds whose paths
agree on an action at every indistinguishable local history. Losing worlds
impose no success constraint; the resulting partial policy is completed with
wait and replayed on *all* worlds. This does not search arbitrary BFCL APIs.
"""
from __future__ import annotations

import copy
import json


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'))


def information_key(runtime):
    role = runtime.active_role
    return canonical({'role': role, 'observation': runtime.observe(role)})


def record_decision(policy, runtime, action):
    key = information_key(runtime)
    if key in policy and policy[key] != action:
        raise ValueError('witness uses different actions at an identical local history')
    policy[key] = copy.deepcopy(action)


def replay(runtime, policy):
    game = runtime.clone()
    decisions = []
    while not game.done:
        key = information_key(game)
        action = copy.deepcopy(policy.get(key, {'kind': 'wait'}))
        if action not in game.legal_actions():
            raise ValueError('policy chose an illegal action')
        decisions.append({'role': game.active_role, 'slot': game.slot,
                          'action': action})
        game.step(action)
    return {'success': bool(game.success()), 'decisions': decisions,
            'events': copy.deepcopy(game.events)}


class _BudgetExceeded(Exception):
    pass


def search(runtimes, max_nodes=250000):
    """Return EXACT only after complete enumeration and policy optimization.

    Each runtime represents one equally weighted world. Agents can coordinate
    their policy before play, but cannot condition it on the world index.
    A finite shared-randomness mixture cannot beat its best deterministic
    component for the mean success objective used here.
    """
    if not runtimes:
        raise ValueError('at least one world is required')
    if not isinstance(max_nodes, int) or max_nodes < 1:
        raise ValueError('max_nodes must be a positive integer')
    nodes = 0
    menus = {}
    winning_paths = []
    best_score, best_policy = -1, {}

    def tick():
        nonlocal nodes
        if nodes >= max_nodes:
            raise _BudgetExceeded
        nodes += 1

    def enumerate_paths(game, policy, answers):
        tick()
        if game.done:
            if game.success():
                answers[canonical(policy)] = policy.copy()
            return
        key = information_key(game)
        actions = game.legal_actions()
        menu = tuple(sorted(canonical(a) for a in actions))
        if key in menus and menus[key] != menu:
            raise ValueError('equal observations expose different legal action menus')
        menus[key] = menu
        for action in actions:
            if key in policy and policy[key] != action:
                continue
            child = game.clone()
            child.step(copy.deepcopy(action))
            enumerate_paths(child, {**policy, key: action}, answers)

    def combine(index, policy, score):
        nonlocal best_score, best_policy
        tick()
        if score + len(winning_paths) - index <= best_score:
            return
        if index == len(winning_paths):
            best_score, best_policy = score, policy.copy()
            return
        for candidate in winning_paths[index]:
            tick()
            if all(key not in policy or policy[key] == action
                   for key, action in candidate.items()):
                combine(index + 1, {**policy, **candidate}, score + 1)
                if best_score == len(winning_paths):
                    return
        combine(index + 1, policy, score)

    try:
        for initial in runtimes:
            answers = {}
            enumerate_paths(initial.clone(), {}, answers)
            winning_paths.append(list(answers.values()))
        # The order changes search speed, not the per-world weight.
        winning_paths.sort(key=len)
        combine(0, {}, 0)
    except _BudgetExceeded:
        return {'status': 'UNKNOWN', 'reason': 'search node budget exhausted',
                'nodes': nodes, 'node_budget': max_nodes,
                'world_count': len(runtimes), 'optimal_rate': None,
                'completed_world_enumerations': len(winning_paths)}

    replays = [replay(initial, best_policy) for initial in runtimes]
    actual = sum(row['success'] for row in replays)
    if actual != best_score:
        raise AssertionError('optimized policy failed independent all-world replay')
    return {'status': 'EXACT', 'wins': actual, 'world_count': len(runtimes),
            'optimal_rate': actual / len(runtimes), 'nodes': nodes,
            'node_budget': max_nodes,
            'successful_paths_per_world_sorted': [len(x) for x in winning_paths],
            'policy': [{'information': json.loads(k), 'action': v}
                       for k, v in sorted(best_policy.items())],
            'replays': replays,
            'scope': 'finite runtime actions, fixed schedule, uniform listed worlds'}
