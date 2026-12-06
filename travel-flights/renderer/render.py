#!/usr/bin/env python3
"""Prepare and optionally export an immutable, observation-grounded travel replay."""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
SUPPORTED = {
    'E039': 'a0685f4b00083a1dabe197726a205af141c73be6a7298598eaf0c1da1f004089',
    'E112': '96165612909585fc694bf813d2e51fec315f64a6ce826d1d8164ca05b2981acc',
    'E115': '78f82e8a856e4bc34adfc258d304270e22d34866bca022c7fc4dae3a691ed347',
}
ACTIONS = {
    'E039': {'wait', 'read_flight_offers', 'approve_policy', 'authorize_offer', 'book_offer'},
    'E112': {'wait', 'create_replacement', 'purchase_insurance', 'cancel_replacement', 'confirm_replacement', 'refund_payment', 'read_payment_ledger', 'settle_payment'},
    'E115': {'wait', 'release_slot_a', 'release_slot_b', 'reserve_slot_a', 'reserve_slot_b', 'confirm_allocation', 'pay_allocation'},
}

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def require(condition, message):
    if not condition:
        raise ValueError(message)

def project(observations, visibility):
    require(isinstance(observations, dict) and set(observations) == set('ABCD'), 'Four role observation dictionaries A–D are required.')
    result = {}
    for actor, values in observations.items():
        require(isinstance(values, dict), f'Invalid observation for {actor}.')
        for field, value in values.items():
            require(actor in visibility.get(field, []) or 'public' in visibility.get(field, []), f'{field} is not observable by {actor}.')
            if field == 'RawPaymentSecret':
                continue
            require(field not in result or result[field] == value, f'Conflicting observations for {field}.')
            result[field] = value
    return result

def normalize(record):
    require(record.get('version') == 'travel-cpu-replay-v1', 'Expected travel-cpu-replay-v1 normalized CPU record.')
    card = record.get('card_id')
    require(card in SUPPORTED, 'Supported cards: E039, E112, E115 accepted r1 only.')
    require(record.get('actors') == list('ABCD'), 'This renderer supports exactly A, B, C, D.')
    source = record.get('source', {})
    require(source.get('world_hash') == SUPPORTED[card], 'World revision/hash is incompatible; use the documented accepted r1 record.')
    require(source.get('model_gameplay') is False, 'This renderer supports CPU records only.')
    require(record.get('information_protocol', {}).get('kind') == 'ideal_team_union_before_each_ACT', 'Expected explicit ideal TEAM observation-sharing protocol.')
    visibility = record.get('field_visibility', {})
    initial = project(record['initial_observations'], visibility)
    previous = initial
    previous_hash = record.get('initial_state_hash')
    steps = []
    require(isinstance(record.get('steps'), list), 'Missing steps list.')
    for i, step in enumerate(record['steps'], 1):
        require(step.get('step') == i, 'Steps must be contiguous starting at one.')
        require(step.get('ok') is True, f'Step {i} was not accepted; unsupported trace.')
        require(step.get('messages') == [], 'This renderer has no recorded-message adapter; unexpected messages must not be discarded.')
        require(step.get('state_hash_before') == previous_hash, f'Step {i} state-hash continuity failed.')
        before = project(step['observations_before'], visibility)
        after = project(step['observations_after'], visibility)
        require(before == previous, f'Step {i} observation continuity failed.')
        actions = step.get('actions', {})
        require(set(actions) == set('ABCD'), f'Step {i} needs all four joint actions.')
        require(all(a.get('id') in ACTIONS[card] and isinstance(a.get('args'), dict) for a in actions.values()), f'Step {i} has unsupported actions; update the adapter explicitly.')
        steps.append({'step': i, 'before': before, 'after': after, 'actions': actions, 'success': step.get('success')})
        previous, previous_hash = after, step.get('state_hash_after')
    outcome = record.get('outcome', {})
    require(outcome.get('rounds') == len(steps), 'Recorded outcome round count disagrees with trace.')
    require(outcome.get('final_state_hash') == previous_hash, 'Recorded final-state hash disagrees with trace.')
    require(project(outcome['final_observations'], visibility) == previous, 'Final observation projection disagrees with trace.')
    require(type(outcome.get('success')) is bool, 'Recorded outcome.success must be explicit.')
    require(not steps or steps[-1]['success'] == outcome['success'], 'Final step success disagrees with outcome.')
    return {'version': 'travel-object-scene-v1', 'card_id': card, 'episode_id': record['episode_id'], 'configuration_id': record['configuration_id'], 'actors': record['actors'], 'source': source, 'field_visibility': {k: v for k, v in visibility.items() if v and k != 'RawPaymentSecret'}, 'initial': initial, 'steps': steps, 'outcome': {'success': outcome['success'], 'rounds': outcome['rounds'], 'horizon': outcome['horizon'], 'final_state_hash': previous_hash}}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', required=True, type=Path)
    parser.add_argument('--record', help='Required episode_id selector for a multi-record JSON array or {records:[...]} file.')
    parser.add_argument('--output-dir', required=True, type=Path)
    parser.add_argument('--formats', choices=['html', 'gif', 'mp4', 'gif,mp4'], default='gif')
    parser.add_argument('--fps', type=float, default=15)
    parser.add_argument('--hold-final', type=float, default=1.5)
    parser.add_argument('--browser-executable')
    args = parser.parse_args()
    input_path, output = args.input.resolve(), args.output_dir.resolve()
    require(ROOT != output and ROOT not in output.parents, 'output-dir must be outside the clean renderer package.')
    require(not output.exists(), 'output-dir already exists; choose a fresh directory to protect previous results.')
    raw = json.loads(input_path.read_text(encoding='utf-8-sig'))
    records = raw if isinstance(raw, list) else raw.get('records') if 'records' in raw else None
    if records is not None:
        require(args.record, 'Multi-record input requires --record EPISODE_ID.')
        matches = [r for r in records if r.get('episode_id') == args.record]
        require(len(matches) == 1, 'record selector must match exactly one episode_id.')
        record = matches[0]
    else:
        record = raw
        require(not args.record or args.record == record.get('episode_id'), 'record selector does not match input episode_id.')
    prepared = normalize(record)
    output.mkdir(parents=True)
    shutil.copyfile(input_path, output / 'input-record.json')
    (output / 'episode.json').write_text(json.dumps(prepared, ensure_ascii=False, indent=2) + '\n')
    (output / 'episode-data.js').write_text('window.TRAVEL_EPISODE=' + json.dumps(prepared, ensure_ascii=False).replace('<', '\\u003c') + ';\n')
    shutil.copytree(ROOT / 'assets', output / 'assets')
    for name in ['index.html', 'scene.html']:
        shutil.copyfile(ROOT / name, output / name)
    manifest = {'version': 'travel-render-manifest-v1', 'record_selector': record['episode_id'], 'input': {'name': input_path.name, 'sha256': sha(input_path)}, 'source': record['source'], 'recorded_outcome': prepared['outcome'], 'presentation': {'width': 1280, 'height': 900, 'style': 'approved-wide-object-stories', 'observation_scope': 'ideal_TEAM_union', 'messages': 0}, 'runtime_sha256': {str(p.relative_to(ROOT)): sha(p) for p in sorted(ROOT.rglob('*')) if p.is_file() and '__pycache__' not in p.parts}, 'generated_sha256': {str(p.relative_to(output)): sha(p) for p in sorted(output.rglob('*')) if p.is_file()}}
    (output / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    if args.formats != 'html':
        for fmt in args.formats.split(','):
            command = [sys.executable, str(ROOT / 'export_episode.py'), '--html', str(output / 'index.html'), '--output', str(output / f'episode.{fmt}'), '--width', '1280', '--height', '900', '--fps', str(args.fps), '--hold-final', str(args.hold_final)]
            if args.browser_executable:
                command.extend(['--browser-executable', args.browser_executable])
            subprocess.run(command, check=True)
    print(f'Prepared {record["episode_id"]}: {output.name}')

if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError) as error:
        raise SystemExit(f'Cannot render record: {error}')
