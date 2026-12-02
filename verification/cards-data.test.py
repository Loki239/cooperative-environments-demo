"""Check publication completeness against the pinned card sources."""
import json
from pathlib import Path
import sqlite3
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]


class CardExportTests(unittest.TestCase):
    def test_domain_index_matches_full_catalogue(self):
        data = json.loads((ROOT / 'cards/data.json').read_text())
        index_path = ROOT / 'cards/domains.json'
        self.assertTrue(index_path.is_file(), 'Homepage needs a small domain index')
        index = json.loads(index_path.read_text())
        self.assertLess(index_path.stat().st_size, 20000)
        self.assertEqual(index['schema_version'], 1)
        self.assertEqual(index['base_count'], data['source']['base_count'])
        self.assertEqual(index['site_only_count'], data['source']['site_only_count'])
        self.assertEqual(len(index['domains']), 16)
        self.assertEqual([d['id'] for d in index['domains']], [d['id'] for d in data['domains']])
        for domain, original in zip(index['domains'], data['domains']):
            self.assertEqual(domain['title'], original['title'])
            self.assertEqual(domain['description'], original['description'])
            cards = [c for c in data['cards'] if c['domain_id'] == domain['id']]
            self.assertEqual(domain['count'], len(cards))
            self.assertEqual(domain['base_count'], sum(c['in_database'] for c in cards))
            self.assertEqual(domain['site_only_count'], sum(not c['in_database'] for c in cards))
        self.assertEqual(sum(d['count'] for d in index['domains']), len(data['cards']))

    def test_dataset_covers_originals_and_demos_without_replacing_variants(self):
        self.assertTrue((ROOT / 'cards' / 'data.json').is_file(), 'Full card dataset is required')
        data = json.loads((ROOT / 'cards' / 'data.json').read_text())
        base = [c for c in data['cards'] if c['in_database']]
        self.assertEqual(len(base), 468)
        self.assertEqual(len({c['id'] for c in data['cards']}), len(data['cards']))
        domains = {d['id'] for d in data['domains']}
        families = {f['id'] for f in data['families']}
        self.assertTrue(all(c['domain_id'] in domains and c['family_id'] in families for c in data['cards']))
        self.assertTrue(all(c['variants'] and c['title'] for c in base))
        demos = json.loads((ROOT / 'catalogue.json').read_text())['environments']
        linked = [d['id'] for c in data['cards'] for d in c['demos']]
        self.assertEqual(sorted(linked), sorted(d['id'] for d in demos))
        self.assertEqual(sum('sqlite' in c['source_kinds'] for c in base), 415)
        self.assertEqual(sum('working_archive' in c['source_kinds'] for c in base), 438)
        self.assertEqual(sum(c['family_id'] == 'unassigned' for c in base), 30)
        taxonomy = json.loads((ROOT / 'cards/taxonomy.json').read_text())
        self.assertEqual(taxonomy['status'], 'proposal')
        self.assertEqual(set(taxonomy['assignments']), {c['id'] for c in base})
        self.assertNotIn('pending', domains)

    def test_all_original_working_cards_and_sqlite_fields_survive(self):
        data = json.loads((ROOT / 'cards' / 'data.json').read_text())
        cards = {c['id']: c for c in data['cards']}
        with zipfile.ZipFile(ROOT / 'cards/sources/working_cards.zip') as archive:
            for name in archive.namelist():
                if name.startswith('cards/') and name.endswith('.json'):
                    source = json.loads(archive.read(name))
                    row = cards[source['source_id']]
                    self.assertIn(source, [v['payload'] for v in row['variants']], name)
        with sqlite3.connect(ROOT / 'cards/sources/cards.sqlite3') as db:
            db.row_factory = sqlite3.Row
            for table, key in [('environments', 'source_id'), ('research_topic_entries', 'entry_id')]:
                for source in db.execute('SELECT * FROM ' + table):
                    decoded = {k: json.loads(v) if k.endswith('_json') and v is not None else v
                               for k, v in dict(source).items()}
                    self.assertIn(decoded, [v['payload'] for v in cards[source[key]]['variants']], source[key])
        for item in data['source']['downloads']:
            import hashlib
            raw = (ROOT / 'cards' / item['path']).read_bytes()
            self.assertEqual(hashlib.sha256(raw).hexdigest(), item['sha256'])
            self.assertEqual(len(raw), item['bytes'])


if __name__ == '__main__':
    unittest.main()
