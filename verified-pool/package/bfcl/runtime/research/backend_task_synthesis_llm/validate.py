"""Compile a declarative LLM proposal and check real CPU behavior."""
from __future__ import annotations

import copy
import hashlib
import json

from research.backend_task_synthesis.validate import search, record_decision, replay, canonical
from .expressions import evaluate, MissingValue
from .schema import validate_spec, references


def augment_guesses(spec, executions):
    result = copy.deepcopy(spec)
    added = {}
    for node in result['nodes']:
        constants = []
        for variant in node['variants']:
            try:
                constants.append(canonical(evaluate(variant, {'local': {}})))
            except (ValueError, TypeError, KeyError):
                pass
        for kwargs in executions.get(node['id'], []):
            encoded = canonical(kwargs)
            if encoded not in constants:
                node['variants'].append({'literal': copy.deepcopy(kwargs)})
                constants.append(encoded)
                added.setdefault(node['id'], []).append(copy.deepcopy(kwargs))
    result['compilation'] = {
        'raw_spec_sha256': hashlib.sha256(canonical(spec).encode()).hexdigest(),
        'literal_guess_augmentation': added,
        'scope': 'same additional literal argument guesses in every world; raw model answer unchanged',
    }
    return result


def decide_status(controls):
    issues = []
    for control, result in controls.items():
        if result.get('status') == 'EXACT' and result.get('optimal_rate') == 1:
            issues.append({'kind': 'bypass' if control in {'no_delivery', 'initial_only'} else 'redundant_role',
                           'control': control,
                           'message': f'A single local policy solves all worlds in {control}.',
                           'policy': result.get('policy', [])})
    if issues:
        return 'REPAIR_REQUIRED', issues
    if not controls or any(result.get('status') != 'EXACT' for result in controls.values()):
        return 'UNKNOWN', []
    return 'CPU_PASS_SCOPED', []


def run_witness(spec):
    from .runtime import Runtime
    initials, policy, executions = [], {}, {}
    for index, world in enumerate(spec['worlds']):
        initial = Runtime(spec, world)
        if initial.success():
            raise ValueError(f'goal is already true in initial world {index}')
        initials.append(initial)
        game = initial.clone()
        while not game.done:
            action = game.witness_action()
            record_decision(policy, game, action)
            game.step(action)
            event = game.events[-1]
            result = event.get('result')
            if event.get('kind') == 'tool_call' and isinstance(result, dict) and 'error' in result:
                raise ValueError(f"witness API error at {event.get('node')} in world {index}: {result['error']}")
            if event.get('kind') in {'runtime_error', 'invalid_action'}:
                raise ValueError(f'witness has a runtime error in world {index}: {event}')
        if not game.success():
            raise ValueError(f'witness failed the actual backend goal in world {index}; this does not prove impossibility')
        for event in game.events:
            if event.get('kind') == 'tool_call':
                if isinstance(event.get('executed_args'), dict):
                    executions.setdefault(event['node'], []).append(event['executed_args'])
    replays = [replay(game, policy) for game in initials]
    backend_coverage = {event['backend'] for row in replays for event in row['events']
                        if event.get('kind') == 'tool_call'}
    if backend_coverage != set(spec['backends']):
        raise ValueError('witness does not actually invoke all three selected backends')
    return {'status': 'WITNESS', 'wins': sum(r['success'] for r in replays),
            'world_count': len(replays), 'replays': replays,
            'policy': [{'information': json.loads(k), 'action': v} for k, v in sorted(policy.items())],
            'scope': 'one consistent local policy, replayed on all declared worlds'}, executions


class SilentSearch:
    """Drop sends are dominated by wait when goals depend only on native state.

    Both consume one fixed turn, change no physical state, deliver nothing and
    reveal no new fact. A perfect-recall policy can reconstruct its own former
    send choice. Native MessageAPI calls remain available; they are NOT pruned.
    """
    def __init__(self, runtime):
        self.runtime = runtime

    def __getattr__(self, name):
        return getattr(self.runtime, name)

    def clone(self):
        return SilentSearch(self.runtime.clone())

    def legal_actions(self):
        return [action for action in self.runtime.legal_actions() if action['kind'] != 'send']


class FutureSendSearch(SilentSearch):
    """Prune only deliveries to recipients who can never act again.

    Fixed public schedule, native-state-only goals and private histories make
    these sends equivalent to same-cost wait. A sender with perfect recall can
    reconstruct its original deterministic send choice. Native calls stay intact.
    """
    def clone(self):
        return FutureSendSearch(self.runtime.clone())

    def legal_actions(self):
        future = set(self.spec['turn_order'][self.slot + 1:])
        future.discard(self.removed_role)
        return [action for action in self.runtime.legal_actions()
                if action['kind'] != 'send' or action['to'] in future]


def topology(spec, full):
    owner = {node['id']: node['role'] for node in spec['nodes']}
    flows = sorted({(path[0], node['id']) for node in spec['nodes']
                    for root, path in references(node['variants']) if root == 'local'})
    role_edges = sorted({(event['sender'], event['recipient'])
                         for row in full['replays'] for event in row['events']
                         if event.get('kind') == 'message_delivered'})
    degrees = sorted((sum(a == role for a, _ in role_edges),
                      sum(b == role for _, b in role_edges)) for role in spec['roles'])
    conditional = sum('condition' in action for action in spec['witness'])
    return {'declared_information_edges': spec['information_edges'],
            'argument_dataflow': [list(edge) for edge in flows],
            'delivered_role_edges': [list(edge) for edge in role_edges],
            'role_degree_signature': degrees, 'conditional_witness_steps': conditional,
            'node_count': len(spec['nodes']), 'turns': len(spec['turn_order']),
            'backend_methods': sorted({f"{n['backend']}.{n['tool']}" for n in spec['nodes']}),
            'scope': 'declared/data-reference graph and observed message graph; not a proof of minimal causal edges'}


def validate_candidate(spec, max_nodes=30000):
    from .runtime import Runtime
    report = {'status': 'REPAIR_REQUIRED', 'issues': [], 'semantic': 'PENDING_REVIEW',
              'unrestricted_api_planning': 'UNKNOWN'}
    try:
        validate_spec(spec)
        original_full, executions = run_witness(spec)
        compiled = augment_guesses(spec, executions)
        validate_spec(compiled)
        full, _ = run_witness(compiled)
    except (ValueError, TypeError, KeyError, IndexError) as exc:
        report['issues'].append({'kind': 'proposal_or_witness_error', 'error_type': type(exc).__name__,
                                 'message': str(exc)})
        return report
    report.update({'id': spec['id'], 'title': spec['title'], 'compiled_spec': compiled,
                   'full': full, 'topology': topology(spec, full), 'controls': {}})

    def optimize(mode='full', removed=None):
        try:
            games = [Runtime(compiled, world, mode=mode, removed_role=removed) for world in compiled['worlds']]
            if mode != 'full':
                games = [SilentSearch(game) for game in games]
            else:
                games = [FutureSendSearch(game) for game in games]
            result = search(games, max_nodes=max_nodes)
            result['scope'] = 'compiled finite menus, declared role schedule and uniformly weighted listed worlds'
            if mode != 'full':
                result['reduction'] = 'dropped structured sends replaced by same-cost wait; native MessageAPI still enabled'
            else:
                result['reduction'] = 'sends to removed roles or roles without future slots replaced by same-cost wait; native calls unchanged'
            return result
        except Exception as exc:
            return {'status': 'UNKNOWN', 'optimal_rate': None,
                    'reason': 'checker_error', 'error': f'{type(exc).__name__}: {exc}'}

    controls = report['controls']
    controls['no_delivery'] = optimize('no_delivery')
    controls['initial_only'] = copy.deepcopy(controls['no_delivery'])
    controls['initial_only']['derived_from'] = 'no_delivery'
    controls['initial_only']['equivalence'] = ('No private initial observations or local results. '
        'Any pre-tool messages are independent of the selected world and can be agreed before play.')
    for role in spec['roles']:
        controls[f'without_{role}'] = optimize(removed=role)
    report['status'], report['issues'] = decide_status(controls)
    report['actual_search_count'] = 1 + len(spec['roles'])
    return report
