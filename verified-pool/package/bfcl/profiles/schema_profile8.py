"""Admission for declarative backend task contracts."""
import json
import re

from .expressions import validate_expression, ROOTS


REQUIRED = {'schema_version', 'id', 'title', 'description', 'backends', 'roles',
            'worlds', 'turn_order', 'nodes', 'goal', 'goal_description', 'witness',
            'information_edges', 'rationale'}


def references(expr):
    if isinstance(expr, dict):
        if set(expr) == {'literal'}:
            return []
        if len(expr) == 1 and next(iter(expr)) in ROOTS:
            key = next(iter(expr))
            return [(key, expr[key])]
        return [pair for value in expr.values() for pair in references(value)]
    if isinstance(expr, list):
        return [pair for value in expr for pair in references(value)]
    return []


def validate_spec(spec, expected_backends=None):
    from .catalogue import BACKENDS, METHODS

    def need(condition, message):
        if not condition:
            raise ValueError(message)

    def identifier(value):
        return isinstance(value, str) and re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{0,63}', value)

    need(isinstance(spec, dict), 'spec must be a JSON object')
    need(REQUIRED <= set(spec) <= REQUIRED | {'compilation'}, 'missing or unknown TaskSpec fields')
    validate_expression({'literal': spec}, set())
    need(spec['schema_version'] == 'backend-graph/v2', 'unsupported schema_version')
    need(identifier(spec['id']), 'invalid task id')
    for field in ('title', 'description', 'goal_description', 'rationale'):
        need(isinstance(spec[field], str) and bool(spec[field].strip()), f'{field} must be nonempty text')
    backends = spec['backends']
    need(isinstance(backends, list) and len(backends) == 3
         and all(isinstance(b, str) for b in backends)
         and len(set(backends)) == 3 and set(backends) <= set(BACKENDS), 'exactly three registered backends required')
    if expected_backends is not None:
        need(set(backends) == set(expected_backends), 'proposal changed its randomly selected backend triple')
    roles = spec['roles']
    need(isinstance(roles, dict) and 2 <= len(roles) <= 4, 'two to four roles required')
    need(all(isinstance(role, str) and 1 <= len(role) <= 64
             and role == role.strip() and role.isprintable()
             and isinstance(desc, str) and desc.strip()
             for role, desc in roles.items()), 'invalid role label or missing role function')
    turns = spec['turn_order']
    need(isinstance(turns, list) and 3 <= len(turns) <= 12 and all(r in roles for r in turns), 'turn_order must list 3-12 known roles')
    need(set(turns) == set(roles), 'every role needs an acting turn')
    worlds = spec['worlds']
    need(isinstance(worlds, list) and 2 <= len(worlds) <= 8, 'declare two to eight finite worlds')
    need(all(isinstance(w, dict) and set(w) == set(backends)
             and all(isinstance(v, dict) for v in w.values()) for w in worlds), 'each world must configure exactly the selected backends')
    need(len({json.dumps(w, sort_keys=True) for w in worlds}) == len(worlds), 'world configurations must be distinct')
    nodes = spec['nodes']
    need(isinstance(nodes, list) and 3 <= len(nodes) <= 8, 'declare three to eight operation nodes')
    by_id = {}
    for node in nodes:
        need(isinstance(node, dict) and set(node) == {'id', 'role', 'backend', 'tool', 'variants'}, 'unsupported node fields')
        need(identifier(node['id']) and node['id'] not in by_id, 'node ids must be valid and unique')
        need(node['role'] in roles, 'node owner is not a declared role')
        need(node['backend'] in backends and node['tool'] in METHODS.get(node['backend'], ()), 'node calls an unregistered or forbidden backend method')
        variants = node['variants']
        maximum = 20 if 'compilation' in spec else 4
        need(isinstance(variants, list) and 1 <= len(variants) <= maximum
             and all(isinstance(v, dict) for v in variants), 'node variants must be finite kwargs objects')
        for variant in variants:
            validate_expression(variant, {'local'})
        by_id[node['id']] = node
    need({n['backend'] for n in nodes} == set(backends), 'all three backends must have real operations')
    need({n['role'] for n in nodes} == set(roles), 'each role must own at least one operation')
    for node in nodes:
        for _, path in references(node['variants']):
            need(path[0] in by_id, f"node {node['id']} references an unknown result")
    goal = spec['goal']
    validate_expression(goal, {'state', 'initial'})
    need(isinstance(goal, dict) and goal.get('op') in {'eq', 'ne', 'lt', 'le', 'gt', 'ge', 'and', 'or', 'not', 'contains', 'if'}, 'goal must be an explicit boolean predicate')
    need(any(root == 'state' for root, _ in references(goal)), 'goal must refer to real final backend state')
    need(all(path[0] in backends for _, path in references(goal)), 'goal references an unselected backend')

    def check_action(action, role):
        need(isinstance(action, dict), 'witness action must be an object')
        if 'condition' in action:
            need(set(action) == {'condition', 'then', 'else'}, 'conditional witness has unsupported fields')
            validate_expression(action['condition'], {'local'})
            need(all(path[0] in by_id for _, path in references(action['condition'])), 'condition references unknown local result')
            check_action(action['then'], role)
            check_action(action['else'], role)
        elif action.get('kind') == 'wait':
            need(set(action) == {'kind'}, 'wait has extra fields')
        elif action.get('kind') == 'send':
            need(set(action) == {'kind', 'to', 'key'} and action['to'] in roles
                 and action['to'] != role and action['key'] in by_id, 'invalid message witness')
        elif action.get('kind') == 'call':
            need(set(action) == {'kind', 'node', 'variant'} and action['node'] in by_id, 'invalid call witness')
            node = by_id[action['node']]
            need(node['role'] == role, 'witness calls another role\'s operation')
            need(isinstance(action['variant'], int) and not isinstance(action['variant'], bool)
                 and 0 <= action['variant'] < len(node['variants']), 'witness variant out of bounds')
        else:
            raise ValueError('unsupported witness action kind')

    witness = spec['witness']
    need(isinstance(witness, list) and len(witness) == len(turns), 'witness must have one action per declared turn')
    for role, action in zip(turns, witness):
        check_action(action, role)
    edges = spec['information_edges']
    need(isinstance(edges, list) and 1 <= len(edges) <= 20, 'declare at least one information dependency')
    for edge in edges:
        need(isinstance(edge, dict) and set(edge) == {'from', 'to', 'reason'}
             and edge['from'] in by_id and edge['to'] in by_id and edge['from'] != edge['to']
             and isinstance(edge['reason'], str) and edge['reason'].strip(), 'invalid information edge')
