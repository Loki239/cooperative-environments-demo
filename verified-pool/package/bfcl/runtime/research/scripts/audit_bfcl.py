"""Read-only audit of the pinned BFCL data and executable reference trajectories.

No model calls, network requests, or changes to upstream code. AST permits only
documented API calls with literal arguments; no arbitrary eval is used here.
"""
from __future__ import annotations

import ast
import copy
import importlib
import inspect
import json
import random
import statistics
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SNAP = ROOT / 'research/bfcl_snapshot/berkeley-function-call-leaderboard'
DATA = SNAP / 'bfcl_eval/data'
OUT = ROOT / 'research/results'
sys.path.insert(0, str(SNAP))
sys.path.insert(0, str(ROOT / 'research/vendor'))
from bfcl_eval.constants.executable_backend_config import CLASS_FILE_PATH_MAPPING, MULTI_TURN_FUNC_DOC_FILE_MAPPING, STATELESS_CLASSES


def load(path):
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def parse_call(text):
    expr = ast.parse(text, mode='eval').body
    if not isinstance(expr, ast.Call) or not isinstance(expr.func, ast.Name):
        raise ValueError('Only plain named function calls are supported')
    if expr.func.id.startswith('_') or any(k.arg is None for k in expr.keywords):
        raise ValueError('Private methods and keyword expansion are not supported')
    return expr.func.id, [ast.literal_eval(x) for x in expr.args], {k.arg: ast.literal_eval(k.value) for k in expr.keywords}


def instantiate(entry, long_context=False):
    instances, methods = {}, {}
    for cls in entry['involved_classes']:
        instance = getattr(importlib.import_module(CLASS_FILE_PATH_MAPPING[cls]), cls)()
        if cls not in STATELESS_CLASSES:
            instance._load_scenario(copy.deepcopy(entry.get('initial_config', {}).get(cls, {})), long_context=long_context)
        instances[cls] = instance
        docs = load(DATA / 'multi_turn_func_doc' / MULTI_TURN_FUNC_DOC_FILE_MAPPING[cls])
        for doc in docs:
            name = doc['name']
            if hasattr(instance, name):
                methods[name] = (cls, getattr(instance, name), doc)
    return instances, methods


def run_reference(entry, gold):
    random.seed(20261015)
    instances, methods = instantiate(entry)
    events, issues, used_classes = [], [], []
    for t, calls in enumerate(gold):
        for n, call in enumerate(calls):
            event = dict(turn=t+1, step=n+1, call=call)
            try:
                name, args, kwargs = parse_call(call)
                cls, fn, doc = methods[name]
                event['class'] = cls
                used_classes.append(cls)
                inspect.signature(fn).bind(*args, **kwargs)
                if name in entry.get('excluded_function', []):
                    event['excluded'] = True
                    issues.append(dict(kind='excluded_function_in_gold', **event))
                # Several APIs return a reference to mutable world state.
                # Freeze the observation now, before a later tool mutates it.
                result = copy.deepcopy(fn(*args, **kwargs))
                event['result'] = result
                if isinstance(result, dict) and 'error' in result:
                    issues.append(dict(kind='api_error_return', **event))
            except Exception as exc:
                event['exception'] = type(exc).__name__ + ': ' + str(exc)
                issues.append(dict(kind='exception', **event))
            events.append(event)
    return dict(id=entry['id'], events=events, issues=issues, used_classes=sorted(set(used_classes)))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    summaries, full = {}, {}
    for category in ['base','miss_func','miss_param','long_context']:
        name = f'BFCL_v4_multi_turn_{category}.json'
        entries = load(DATA/name)
        gold = {x['id']:x['ground_truth'] for x in load(DATA/'possible_answer'/name)}
        calls = [len(gold[e['id']][t]) for e in entries for t in range(len(gold[e['id']]))]
        ast_fail = []
        counts = Counter()
        for entry in entries:
            for turn in gold[entry['id']]:
                for call in turn:
                    try:
                        counts[parse_call(call)[0]] += 1
                    except Exception as exc:
                        ast_fail.append([entry['id'],call,str(exc)])
        summaries[category] = dict(entries=len(entries),turns=sum(len(e['question']) for e in entries),
            calls=sum(calls),empty_gold_turns=sum(c==0 for c in calls),
            turns_distribution=dict(sorted(Counter(len(e['question']) for e in entries).items())),
            mean_turns=statistics.mean(len(e['question']) for e in entries),
            declared_class_count=dict(sorted(Counter(len(e['involved_classes']) for e in entries).items())),
            top_methods=counts.most_common(12),ast_failures=ast_fail)
        full[category] = (entries, gold)
    entries,gold=full['base']
    runs=[run_reference(e,gold[e['id']]) for e in entries]
    summaries['base']['used_class_count']=dict(sorted(Counter(len(r['used_classes']) for r in runs).items()))
    summaries['base']['issue_entries']=sum(bool(r['issues']) for r in runs)
    summaries['base']['issue_kinds']=dict(Counter(i['kind'] for r in runs for i in r['issues']))
    summaries['base']['issue_ids']=[r['id'] for r in runs if r['issues']]
    selected=[8,11,23,51,58,75,100,109,125,150,151,160,175,190]
    case_data=[dict(entry=e, gold=gold[e['id']], execution=runs[i]) for i,e in enumerate(entries) if i in selected]
    (OUT/'dataset_statistics.json').write_text(json.dumps(summaries,ensure_ascii=False,indent=2))
    (OUT/'base_reference_replay.json').write_text(json.dumps(runs,ensure_ascii=False,indent=2,default=str))
    (OUT/'case_studies.json').write_text(json.dumps(case_data,ensure_ascii=False,indent=2,default=str))
    print(json.dumps(summaries,ensure_ascii=False,indent=2))


if __name__=='__main__':
    main()
