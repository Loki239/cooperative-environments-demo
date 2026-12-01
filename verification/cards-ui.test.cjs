const assert = require('node:assert/strict');
const { test } = require('node:test');

function api() {
  try {
    return require('../cards/catalog.js');
  } catch (error) {
    if (error.code === 'MODULE_NOT_FOUND') {
      assert.fail('cards/catalog.js must export the catalogue helpers');
    }
    throw error;
  }
}

const cards = [
  {
    id: 'E001', title: 'Оранжерея', summary: 'Растения и вода', domain_id: 'objects', family_id: 'legacy-a',
    in_database: true, source_kinds: ['sqlite'], selection: null,
    variants: [{ label: 'Полный оригинал', origin: 'https://example.test/E001.json', payload: { rules: 'Найти расход воды' } }], demos: []
  },
  {
    id: 'E002', title: 'Пульт маяка', summary: 'Показание и сигнал', domain_id: 'signals', family_id: 'legacy-b',
    in_database: false, source_kinds: ['site'], selection: null,
    variants: [{ label: 'Полный оригинал', origin: 'https://example.test/E002.json', payload: { private_note: 'compare amber beacon levels' } }],
    demos: [{ id: 'E002', title: 'Пульт маяка', href: '../#env=E002&mode=about', kind: 'interactive' }]
  },
  {
    id: 'E003', title: 'Маяк в тумане', summary: 'Сигнал без сравнения', domain_id: 'signals', family_id: 'legacy-b',
    in_database: true, source_kinds: ['sqlite'], selection: null,
    variants: [{ label: 'Рабочая версия', origin: 'https://example.test/E003.json', payload: { notes: 'amber beacon only' } }], demos: []
  }
];

test('full-text search covers nested variants and intersects every active filter', () => {
  const { filterCards } = api();
  const matches = filterCards(cards, { q: 'amber beacon levels', domain: 'signals', family: 'legacy-b', demo: 'yes' });
  assert.deepEqual(matches.map(card => card.id), ['E002']);
  assert.deepEqual(filterCards(cards, { q: 'amber beacon', domain: 'signals', family: 'legacy-b', demo: 'no' }).map(card => card.id), ['E003']);
});

test('hash state round-trips the selected card, filters and page', () => {
  const { parseHash, buildHash } = api();
  const state = parseHash('#q=amber%20beacon&domain=signals&family=legacy-b&demo=yes&page=3&card=E002');
  assert.deepEqual(state, { q: 'amber beacon', domain: 'signals', family: 'legacy-b', demo: 'yes', page: 3, card: 'E002' });
  assert.equal(buildHash(state), '#q=amber+beacon&domain=signals&family=legacy-b&demo=yes&card=E002&page=3');
});

test('relative catalogue links and HTTP(S) links are allowed, executable and protocol-relative URLs are rejected', () => {
  const { isSafeHref } = api();
  assert.equal(isSafeHref('sources/working_cards.zip'), true);
  assert.equal(isSafeHref('../#env=E113&mode=about'), true);
  assert.equal(isSafeHref('https://github.com/nortem/multi-agent-communication-envs'), true);
  assert.equal(isSafeHref('javascript:alert(1)'), false);
  assert.equal(isSafeHref('//evil.example/path'), false);
  assert.equal(isSafeHref('\\\\evil.example\\path'), false);
});
