"""Export the complete, pinned GitHub card set without experiment tables.

python3 tools/export_cards.py --source-repo /path/to/source --taxonomy cards/taxonomy.json
The source checkout need only contain the pinned commit; its worktree is not read.
"""
import argparse
from collections import defaultdict
from datetime import datetime
import hashlib
import io
import json
from pathlib import Path
import sqlite3
import subprocess
import tempfile
from urllib.parse import quote
import zipfile
from zoneinfo import ZoneInfo

COMMIT = '20f423d7788fa8319790c067d351654195023b5a'
REPOSITORY = 'https://github.com/nortem/multi-agent-communication-envs'
DB_PATH = 'data/environment_catalogue/environments.sqlite3'
ZIP_PATH = 'data/card_selection_428_20261111/working_cards.zip'
SELECTION_PATH = 'data/card_selection_428_20261111/selection.json'
CARD_TABLES = (
    'environments', 'research_topic_entries', 'family_suggestions',
    'adaptation_suggestions', 'scenario_template_suggestions',
    'historical_implementation_claims', 'catalogue_localizations',
    'card_reviews', 'research_topics', 'research_topic_memberships',
    'research_topic_environment_links',
)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def decoded(row):
    return {k: json.loads(v) if k.endswith('_json') and v is not None else v
            for k, v in dict(row).items()}


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')


def domain_index(data):
    """Keep homepage navigation independent of the full card payload."""
    domains = []
    for domain in data['domains']:
        cards = [c for c in data['cards'] if c['domain_id'] == domain['id']]
        base_count = sum(c['in_database'] for c in cards)
        domains.append({**domain, 'count': len(cards), 'base_count': base_count,
                        'site_only_count': len(cards) - base_count})
    return {'schema_version': 1, 'base_count': data['source']['base_count'],
            'site_only_count': data['source']['site_only_count'], 'domains': domains}


def export(source_repo, site, taxonomy_path):
    output = site / 'cards'
    sources = output / 'sources'
    sources.mkdir(parents=True, exist_ok=True)
    blobs = {path: subprocess.check_output(
        ['git', '-C', str(source_repo), 'show', f'{COMMIT}:{path}'])
        for path in (DB_PATH, ZIP_PATH, SELECTION_PATH)}
    selection = json.loads(blobs[SELECTION_PATH])
    selected = {c['id']: c for c in selection['cards']}
    taxonomy = json.loads(taxonomy_path.read_text())
    zip_cards = {}
    with zipfile.ZipFile(io.BytesIO(blobs[ZIP_PATH])) as archive:
        for name in archive.namelist():
            if name.startswith('cards/') and name.endswith('.json'):
                card = json.loads(archive.read(name))
                zip_cards[card['source_id']] = card
    source_url = lambda path: f'{REPOSITORY}/blob/{COMMIT}/{path}'
    with tempfile.TemporaryDirectory() as temp:
        temp_db = Path(temp) / 'source.sqlite3'
        temp_db.write_bytes(blobs[DB_PATH])
        db = sqlite3.connect(f'file:{temp_db}?mode=ro', uri=True)
        db.row_factory = sqlite3.Row
        sql_cards = {r['source_id']: ('environment', dict(r))
                     for r in db.execute('SELECT * FROM environments')}
        sql_cards.update({r['entry_id']: ('research', dict(r))
                          for r in db.execute('SELECT * FROM research_topic_entries')})
        ids = sorted(set(sql_cards) | set(zip_cards))
        if len(sql_cards) != 415 or len(zip_cards) != 438 or len(ids) != 468:
            raise ValueError('Pinned source coverage changed unexpectedly')
        if set(taxonomy['assignments']) != set(ids):
            raise ValueError('Taxonomy must assign exactly all 468 source IDs')
        extras = defaultdict(list)
        for table, key, label in (
            ('adaptation_suggestions', 'source_id', 'Прежнее предложение адаптации'),
            ('historical_implementation_claims', 'source_id', 'Историческое заявление о реализации'),
            ('card_reviews', 'entity_id', 'Сохранённый разбор карточки'),
        ):
            for row in db.execute(f'SELECT * FROM {table}'):
                extras[row[key]].append({'label': label, 'origin': source_url(DB_PATH),
                                         'payload': decoded(row)})
        for row in db.execute("SELECT * FROM catalogue_localizations WHERE kind IN ('card','environment')"):
            extras[row['record_id']].append({
                'label': 'Сохранённая английская версия: ' + row['kind'],
                'origin': source_url(DB_PATH), 'payload': decoded(row)})

        # A card-only SQLite snapshot: original card-table schemas/values, no
        # generation attempts, source PDF pages, document paths or run metadata.
        db_export = sources / 'cards.sqlite3'
        if db_export.exists():
            db_export.unlink()
        with sqlite3.connect(db_export) as target:
            for table in CARD_TABLES:
                columns = list(db.execute(f'PRAGMA table_info({table})'))
                fields = ', '.join('"' + c['name'] + '" ' + (c['type'] or 'TEXT') for c in columns)
                target.execute(f'CREATE TABLE {table} ({fields})')
                rows = db.execute(f'SELECT * FROM {table}').fetchall()
                target.executemany(f'INSERT INTO {table} VALUES ({",".join("?" for _ in columns)})',
                                   [tuple(row) for row in rows])
        cards = []
        for ident in ids:
            annotation = taxonomy['assignments'][ident]
            variants = []
            source_kinds = []
            summary = ''
            if ident in sql_cards:
                kind, row = sql_cards[ident]
                record = decoded(row)
                if kind == 'environment':
                    payload = {'source_id': ident, 'title': row['title'],
                               'source_pdf_pages': record['source_pdf_pages_json'],
                               'source_idea': record['source_idea_json']}
                    summary = row['short_description']
                else:
                    payload = record['payload_json']
                    summary = payload.get('proposed_scenario') or payload.get('common_goal') or ''
                variants.extend([
                    {'label': 'Исходная карточка SQLite', 'origin': source_url(DB_PATH), 'payload': payload},
                    {'label': 'Полная запись SQLite', 'origin': source_url(DB_PATH), 'payload': record},
                ])
                source_kinds.append('sqlite')
            if ident in zip_cards:
                payload = zip_cards[ident]
                variants.append({'label': 'Рабочая версия из архива', 'origin': source_url(ZIP_PATH), 'payload': payload})
                source_kinds.append('working_archive')
                if not summary:
                    summary = payload.get('source_idea', {}).get('premise', '')
            variants.extend(extras[ident])
            prior = selected.get(ident)
            if prior:
                variants.append({'label': 'Прежний отбор и семейство', 'origin': source_url(SELECTION_PATH), 'payload': prior})
            cards.append({'id': ident, 'title': annotation['title'],
                          'summary': summary if isinstance(summary, str) else json.dumps(summary, ensure_ascii=False),
                          'domain_id': annotation['domain_id'],
                          'family_id': prior['family_id'] if prior else 'unassigned',
                          'in_database': True, 'source_kinds': source_kinds,
                          'selection': prior, 'variants': variants, 'demos': []})
        db.close()
    by_id = {c['id']: c for c in cards}
    domains = list(taxonomy['domains'])
    if not any(d['id'] == 'texts' for d in domains):
        domains.append({'id': 'texts', 'title': 'Тексты и восстановление событий',
                        'description': 'Собрать распределённые фрагменты истории и ответить по совместным свидетельствам.'})
    if not any(d['id'] == 'networks' for d in domains):
        domains.append({'id': 'networks', 'title': 'Сети, связь и распределённые сведения',
                        'description': 'Восстановить свойства сети или передать данные при локальном доступе.'})
    demos = json.loads((site / 'catalogue.json').read_text())['environments']
    for demo in demos:
        ident = demo.get('source_id') or demo['id']
        if ident not in by_id:
            row = {'id': ident, 'title': demo['name'], 'summary': demo.get('summary', ''),
                   'domain_id': 'texts' if demo.get('kind') == 'story' else 'networks',
                   'family_id': 'site-only', 'in_database': False, 'source_kinds': ['site'],
                   'selection': None, 'variants': [{'label': 'Карточка демонстрации сайта',
                    'origin': '../catalogue.json', 'payload': demo}], 'demos': []}
            cards.append(row)
            by_id[ident] = row
        by_id[ident]['demos'].append({'id': demo['id'], 'title': demo['name'], 'kind': demo.get('kind', 'worldspec'),
                                    'href': '../#env=' + quote(demo['id']) + '&mode=about'})
    families = [{'id': f['family_id'], 'title': f['name_ru'], 'description': f['section_ru']}
                for f in selection['families']]
    families.extend([{'id': 'unassigned', 'title': 'Без прежнего семейства',
                      'description': 'Эти карточки присутствуют в SQLite, но не входили в рабочий отбор.'},
                     {'id': 'site-only', 'title': 'Дополнения главного сайта',
                      'description': 'Демонстрации вне исходной базы 468 карточек.'}])
    (sources / 'working_cards.zip').write_bytes(blobs[ZIP_PATH])
    (sources / 'selection.json').write_bytes(blobs[SELECTION_PATH])
    downloads = []
    for name, label in [('cards.sqlite3', 'SQLite: все таблицы карточек'),
                        ('working_cards.zip', 'Полный рабочий архив: 438 карточек'),
                        ('selection.json', 'Исходный отбор и 126 семейств')]:
        raw = (sources / name).read_bytes()
        downloads.append({'label': label, 'path': 'sources/' + name,
                          'sha256': sha256(raw), 'bytes': len(raw)})
    source = {'repository': REPOSITORY, 'branch': 'atovmian-dev', 'commit': COMMIT,
              'observed_at_moscow': datetime.now(ZoneInfo('Europe/Moscow')).isoformat(timespec='seconds'),
              'base_count': len(ids), 'sqlite_count': len(sql_cards), 'working_count': len(zip_cards),
              'site_entry_count': len(demos), 'site_only_count': len(cards) - len(ids),
              'downloads': downloads,
              'original_files': [{'path': p, 'url': source_url(p), 'sha256': sha256(b), 'bytes': len(b)}
                                 for p, b in blobs.items()],
              'sqlite_export_tables': list(CARD_TABLES),
              'sqlite_export_scope': 'All rows/values from the named card tables; generation logs, PDF pages and infrastructure metadata excluded.',
              'editorial_taxonomy': 'taxonomy.json',
              'editorial_labels': 'Short Russian labels adapted from the local 2026-11-23 editorial revision; original titles and full variants preserved.',
              'family_scope': 'Historical editorial relationships, not verified identical world dynamics.',
              'domain_scope': 'Proposed navigation by subject and action; not a certificate of a shared engine.'}
    result = {'schema_version': 1, 'source': source, 'domains': domains,
              'families': families, 'cards': sorted(cards, key=lambda c: c['id'])}
    write_json(output / 'data.json', result)
    write_json(output / 'domains.json', domain_index(result))
    write_json(output / 'provenance.json', source)
    print(json.dumps({'base': len(ids), 'total': len(cards), 'demonstrations': len(demos),
                      'json_bytes': (output / 'data.json').stat().st_size}, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-repo', required=True, type=Path)
    parser.add_argument('--taxonomy', required=True, type=Path)
    parser.add_argument('--site', type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    export(args.source_repo, args.site, args.taxonomy)
