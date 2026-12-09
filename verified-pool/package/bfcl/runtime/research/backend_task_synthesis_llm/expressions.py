"""Safe JSON expression evaluator, with explicit information scopes."""
import copy
import math
import operator


ROOTS = {'local', 'state', 'initial'}
ARITY = {'eq': 2, 'ne': 2, 'lt': 2, 'le': 2, 'gt': 2, 'ge': 2,
         'not': 1, 'add': 2, 'sub': 2, 'mul': 2, 'div': 2,
         'str': 1, 'len': 1, 'contains': 2, 'if': 3, 'get': 2}
OPS = set(ARITY) | {'and', 'or', 'concat'}
MAX_NUMBER = 1e12
MAX_STRING = 10000


def _number(value):
    if (isinstance(value, bool) or not isinstance(value, (int, float))
            or abs(value) > MAX_NUMBER or not math.isfinite(value)):
        raise ValueError('Arithmetic requires finite bounded numbers')
    return value


def _string(value):
    if value is not None and not isinstance(value, (str, bool, int, float)):
        raise ValueError('String conversion accepts scalar data only')
    value = str(value)
    if len(value) > MAX_STRING:
        raise ValueError('Expression string result is too long')
    return value


class MissingValue(ValueError):
    pass


def evaluate(expr, context):
    """Resolve only explicitly supplied roots; never attributes or executable code."""
    if isinstance(expr, list):
        return [evaluate(v, context) for v in expr]
    if not isinstance(expr, dict):
        return expr
    if set(expr) == {'literal'}:
        return copy.deepcopy(expr['literal'])
    for root in ROOTS:
        if set(expr) == {root}:
            if root not in context:
                raise MissingValue(f'Unavailable context: {root}')
            value = context[root]
            for key in expr[root]:
                value = _get(value, key)
            return copy.deepcopy(value)
    if 'op' not in expr:
        return {k: evaluate(v, context) for k, v in expr.items()}
    op, raw = expr['op'], expr['args']
    if op not in OPS:
        raise ValueError(f'Unsupported expression operator: {op}')
    if op == 'if':
        return evaluate(raw[1] if evaluate(raw[0], context) else raw[2], context)
    if op == 'and':
        return all(evaluate(x, context) for x in raw)
    if op == 'or':
        return any(evaluate(x, context) for x in raw)
    args = [evaluate(x, context) for x in raw]
    binary = {'eq': operator.eq, 'ne': operator.ne, 'lt': operator.lt,
              'le': operator.le, 'gt': operator.gt, 'ge': operator.ge,
              'add': operator.add, 'sub': operator.sub, 'mul': operator.mul,
              'div': operator.truediv}
    try:
        if op in {'add', 'sub', 'mul', 'div'}:
            return _number(binary[op](*[_number(v) for v in args]))
        if op in binary:
            return binary[op](*args)
        if op == 'not':
            return not args[0]
        if op == 'concat':
            parts = [_string(x) for x in args]
            if sum(map(len, parts)) > MAX_STRING:
                raise ValueError('Expression string result is too long')
            return ''.join(parts)
        if op == 'str':
            return _string(args[0])
        if op == 'len':
            return len(args[0])
        if op == 'contains':
            return args[1] in args[0]
        if op == 'get':
            return _get(*args)
    except (KeyError, IndexError, TypeError, ZeroDivisionError) as exc:
        raise MissingValue(f'Invalid expression operation: {op}') from exc
    raise ValueError(op)


def _get(value, key):
    if isinstance(key, str) and key.startswith('_'):
        raise MissingValue('Private keys are unavailable')
    if isinstance(value, dict):
        if key in value:
            return value[key]
        if str(key) in value:
            return value[str(key)]
    elif isinstance(value, list) and isinstance(key, int) and not isinstance(key, bool):
        if 0 <= key < len(value):
            return value[key]
    raise MissingValue(f'Missing data key: {key}')


def validate_expression(expr, allowed_roots):
    visited = 0

    def walk(value, depth=0, literal=False):
        nonlocal visited
        visited += 1
        if depth > 20 or visited > 2000:
            raise ValueError('Expression size/depth exceeds supported bounds')
        if value is None or isinstance(value, (str, bool)):
            if isinstance(value, str) and len(value) > MAX_STRING:
                raise ValueError('Expression string too long')
            return
        if isinstance(value, (int, float)):
            _number(value)
            return
        if isinstance(value, list):
            for item in value:
                walk(item, depth + 1, literal)
            return
        if not isinstance(value, dict) or not all(isinstance(k, str) for k in value):
            raise ValueError('Expressions must be JSON data')
        if not literal and 'literal' in value:
            if set(value) != {'literal'}:
                raise ValueError('literal cannot have extra keys')
            walk(value['literal'], depth + 1, True)
            return
        if not literal and ROOTS & set(value):
            if len(value) != 1:
                raise ValueError('Reference cannot have extra keys')
            root, path = next(iter(value.items()))
            if root not in allowed_roots:
                raise ValueError(f'Forbidden information root: {root}')
            if (not isinstance(path, list) or not path or len(path) > 12
                    or any(not isinstance(k, (str, int)) or isinstance(k, bool)
                           or isinstance(k, str) and k.startswith('_') for k in path)):
                raise ValueError('Invalid reference path')
            return
        if not literal and 'op' in value:
            if set(value) != {'op', 'args'} or value['op'] not in OPS:
                raise ValueError('Unsupported operator or expression fields')
            op, args = value['op'], value['args']
            if not isinstance(args, list) or (op in ARITY and len(args) != ARITY[op]):
                raise ValueError(f'Invalid argument count: {op}')
            if op in {'and', 'or', 'concat'} and not 1 <= len(args) <= 20:
                raise ValueError(f'Invalid argument count: {op}')
        for item in value.values():
            walk(item, depth + 1, literal)
    walk(expr)
