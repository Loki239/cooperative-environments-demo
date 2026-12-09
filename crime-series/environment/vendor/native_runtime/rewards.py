"""Finite terminal payoffs and teams sharing the same payoff function.

Scores are bounded integers (fixed precision rewards can use integer units).
Accumulated points/costs live in ordinary state, not in a second interpreter.
Legacy worlds retain 1[goal] and a single team containing all actors.
"""
from copy import deepcopy


def explicit_rewards(spec):
    return 'rewards' in spec or 'teams' in spec


def reward_model(spec):
    if not explicit_rewards(spec):
        return dict(rewards={'success': dict(expression={'if': [deepcopy(spec['goal']), 1, 0]}, min=0, max=1)},
                    teams=[dict(id='team', members=list(spec['actors']), reward_id='success')])
    if 'rewards' not in spec or 'teams' not in spec:
        raise ValueError('rewards and teams must be declared together')
    return dict(rewards=deepcopy(spec['rewards']), teams=deepcopy(spec['teams']))


def integer_interval(expr, fields):
    """Conservative interval over every declared state, never sampled states."""
    if type(expr) is int:
        return expr, expr
    op, args = next(iter(expr.items()))
    if op == 'var':
        f = fields[args]
        return f['min'], f['max']
    if op == 'if':
        lo1, hi1 = integer_interval(args[1], fields)
        lo2, hi2 = integer_interval(args[2], fields)
        return min(lo1, lo2), max(hi1, hi2)
    lo1, hi1 = integer_interval(args[0], fields)
    lo2, hi2 = integer_interval(args[1], fields)
    return (lo1+lo2, hi1+hi2) if op == 'add' else (lo1-hi2, hi1-lo2)


def integer_values(expr, fields, max_values=256):
    """Small conservative value set; None means use the interval instead.

    Ignoring correlations may retain extra values, never remove real ones.
    This avoids hundreds of identical UNSAT queries after rescaling 0/1 to
    0/1000 while keeping enumeration of expressions strictly bounded.
    """
    if type(expr) is int:return {expr}
    op,args=next(iter(expr.items()))
    if op=='var':return set(range(fields[args]['min'],fields[args]['max']+1))
    if op=='if':
        left,right=integer_values(args[1],fields,max_values),integer_values(args[2],fields,max_values)
        if left is None or right is None:return None
        values=left|right
        return values if len(values)<=max_values else None
    left,right=integer_values(args[0],fields,max_values),integer_values(args[1],fields,max_values)
    if left is None or right is None:return None
    values=set()
    for a in left:
        for b in right:
            values.add(a+b if op=='add' else a-b)
            if len(values)>max_values:return None
    return values


def validate_rewards(spec):
    from .kernel import expression_type, digest
    import re
    model = reward_model(spec)
    rewards, teams = model['rewards'], model['teams']
    identifier = lambda s: isinstance(s, str) and re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{0,47}', s)
    if not isinstance(rewards, dict) or not 1 <= len(rewards) <= 5:
        raise ValueError('one to five reward definitions required')
    functions = set()
    for name, reward in rewards.items():
        if not identifier(name) or not isinstance(reward, dict) or set(reward) != {'expression', 'min', 'max'}:
            raise ValueError('reward needs id, expression and finite integer min/max')
        if (type(reward['min']) is not int or type(reward['max']) is not int or
                not -10**9 <= reward['min'] <= reward['max'] <= 10**9):
            raise ValueError('invalid reward bounds')
        if expression_type(reward['expression'], spec['state']) != 'int':
            raise ValueError('reward expression must be integer-valued; use 1 if condition else 0 for binary reward')
        low, high = integer_interval(reward['expression'], spec['state'])
        if low < reward['min'] or high > reward['max']:
            raise ValueError('declared reward bounds must contain the conservative expression interval')
        function = digest(reward['expression'])
        if function in functions:
            raise ValueError('identical reward functions belong to one team, not separate teams')
        functions.add(function)
    if not isinstance(teams, list) or not 1 <= len(teams) <= 5:
        raise ValueError('one to five teams required')
    seen_ids, seen_members, seen_rewards = set(), set(), set()
    for team in teams:
        if not isinstance(team, dict) or set(team) != {'id', 'members', 'reward_id'}:
            raise ValueError('team needs id, members and reward_id')
        tid, members, rid = team['id'], team['members'], team['reward_id']
        if not identifier(tid) or tid in seen_ids or not isinstance(rid, str) or rid not in rewards or rid in seen_rewards:
            raise ValueError('distinct teams must reference distinct declared reward functions')
        if (not isinstance(members, list) or not members or any(a not in spec['actors'] for a in members) or
                len(set(members)) != len(members) or seen_members.intersection(members)):
            raise ValueError('teams must partition actors without empty or overlapping teams')
        seen_ids.add(tid); seen_rewards.add(rid); seen_members.update(members)
    if seen_members != set(spec['actors']) or seen_rewards != set(rewards):
        raise ValueError('every actor and reward must belong to exactly one team')
    return model


def select_team(spec, team_id=None):
    teams = reward_model(spec)['teams']
    if team_id is None:
        if len(teams) != 1:
            raise ValueError('choose a reward team explicitly in a multi-team game')
        return teams[0]
    for team in teams:
        if team['id']==team_id:
            return team
    raise ValueError('unknown reward team')


def payoff(spec, team_id=None):
    return reward_model(spec)['rewards'][select_team(spec, team_id)['reward_id']]


def team_rewards(spec, state, *, failed=False):
    from .kernel import evaluate
    model = reward_model(spec)
    return {t['id']: (model['rewards'][t['reward_id']]['min'] if failed else
                     evaluate(model['rewards'][t['reward_id']]['expression'], state)) for t in model['teams']}


def actor_team(spec, actor):
    for team in reward_model(spec)['teams']:
        if actor in team['members']:
            return team
    raise ValueError('unknown actor or missing reward team')


def cooperative_teams(spec):
    return [t for t in reward_model(spec)['teams'] if len(t['members']) >= 2]


def extend_reward_gate(spec, condition):
    """Mode1 explicitly adds a physical condition; Mode2 never calls this."""
    if explicit_rewards(spec):
        for reward in spec['rewards'].values():
            reward['expression'] = {'if': [deepcopy(condition), reward['expression'], reward['min']]}
