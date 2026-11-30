const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

const document = {
  createElement: () => ({ getContext: () => ({ measureText: text => ({ width: text.length * 8 }) }) }),
  addEventListener: () => {},
  querySelectorAll: () => []
};
const window = { innerWidth: 1024, addEventListener: () => {} };
vm.runInNewContext(fs.readFileSync(`${__dirname}/../communication-scene.js`, 'utf8'), { document, window });

let renderCount = 0;
function render(channels, options = {}) {
  return window.CommunicationScene.render([], {
    actors: ['A', 'B', 'C', 'D', 'E', 'F'],
    channels,
    name: actor => actor,
    selected: null,
    full: true,
    key: `test-${++renderCount}`,
    ...options
  });
}
function edges(html) {
  return [...html.matchAll(/class="comm-capability-edge[^\"]*" data-pair="([^\"]+)"/g)].map(match => match[1]);
}

const graphChannels = [
  ['A', 'E'], ['B', 'D'], ['B', 'F'], ['C', 'E'], ['C', 'F']
].map((members, index) => ({ id: `dm-${index}`, members }));

test('a shared four-person channel draws all six capability links before people, even before any message', () => {
  const html = render([{ id: 'team', members: ['A', 'B', 'C', 'D'] }]);

  assert.equal(edges(html).length, 6);
  assert.ok(html.indexOf('comm-capability-edge') < html.indexOf('team-person'));
  assert.match(html, /общего канала/iu);
  assert.doesNotMatch(html, /парный чат|доске/iu);
  assert.match(html, /d="M [\d.]+ 54 Q [\d.]+ -?[\d.]+ [\d.]+ 54"/u);
  assert.equal(edges(render([{ id: 'team', members: ['A', 'B', 'C', 'D'] }], { selected: 'A', full: false })).length, 6);
});

test('GRAPH draws its five sparse pair chats without filling in missing pairs', () => {
  const html = render(graphChannels);

  assert.deepEqual(edges(html).sort(), ['A ↔ E', 'B ↔ D', 'B ↔ F', 'C ↔ E', 'C ↔ F'].sort());
  assert.equal(edges(html).length, 5);
  assert.match(html, /парный чат/iu);
  assert.doesNotMatch(html, /общего канала/iu);
});

test('a local GRAPH view shows only the selected vertex’s known neighbors and labels the rest unknown', () => {
  const html = render(graphChannels, { selected: 'A', full: false, topologyIncomplete: true });

  assert.deepEqual(edges(html), ['A ↔ E']);
  assert.match(html, /остальные связи.*неизвестны/iu);
});

test('a local GL023 view links the role only to anonymous boards it can access', () => {
  const html = render([{ id: 'local-board:1', kind: 'board', members: ['A', 'board:1'] }], {
    actors: ['A', 'board:1'], selected: 'A', full: false, topologyIncomplete: true,
    name: actor => actor.startsWith('board:') ? `Доска ${actor.slice(6)}` : actor
  });

  assert.deepEqual(edges(html), ['A ↔ board:1']);
  assert.match(html, /Доска 1/iu);
  assert.match(html, /доступным анонимным доскам/iu);
  assert.match(html, /неизвестны/iu);
  assert.doesNotMatch(html, /парный чат|общего канала/iu);
});

test('the no-message pre-state keeps its capability network and has no event routes', () => {
  const html = render([{ id: 'team', members: ['A', 'B', 'C', 'D'] }]);

  assert.match(html, /До первой передачи/iu);
  assert.equal(edges(html).length, 6);
  assert.doesNotMatch(html, /comm-route|comm-envelope/);
});
