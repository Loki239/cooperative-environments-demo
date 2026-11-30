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
function render(channels, options = {}, events = []) {
  return window.CommunicationScene.render(events, {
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

test('four people occupy a circle while keeping all six shared-channel pairs', () => {
  const html = render([{ id: 'team', members: ['A', 'B', 'C', 'D'] }], { actors: ['A', 'B', 'C', 'D'] });
  const headY = [...html.matchAll(/<circle cx="[\d.]+" cy="([\d.]+)" r="13"/g)].map(match => match[1]);

  assert.ok(new Set(headY).size >= 3, `expected at least three head heights, got ${headY}`);
  assert.equal(edges(html).length, 6);
});

test('a delivered message route and recipient envelope end at the recipient figure', () => {
  const html = render(graphChannels, { actors: ['A', 'B', 'C', 'D', 'E', 'F'], round: 1 }, [
    { tick: 1, sender: 'A', recipients: ['E'], channel: 'A ↔ E', text: 'known neighbors' }
  ]);
  const envelope = html.match(/class="comm-envelope[^\"]*" data-sender="A" data-recipient="E" transform="translate\(([^)]+)\)"/);
  const route = html.match(/class="comm-route" data-sender="A" data-recipient="E" d="M [\d.]+ [\d.]+ Q [\d.]+ [\d.-]+ ([\d.]+) ([\d.-]+)"/);
  const figure = html.match(/<g class="team-person"[^>]*data-actor="E"[^>]*><circle cx="([\d.]+)" cy="([\d.]+)" r="13"/);

  assert.ok(envelope, 'recipient envelope marker should remain present');
  assert.ok(route, 'message route should retain its actual sender and recipient');
  assert.ok(figure, 'recipient figure should remain present');
  const [envelopeX, envelopeY] = envelope[1].split(' ').map(Number);
  assert.equal(envelopeX, Number(route[1]));
  assert.equal(envelopeY, Number(route[2]));
  const recipientBody = [Number(figure[1]), Number(figure[2]) + 32];
  assert.ok(Math.hypot(envelopeX - recipientBody[0], envelopeY - recipientBody[1]) < 55);
});

test('a shared four-person channel draws all six capability links before people, even before any message', () => {
  const html = render([{ id: 'team', members: ['A', 'B', 'C', 'D'] }]);

  assert.equal(edges(html).length, 6);
  assert.ok(html.indexOf('comm-capability-edge') < html.indexOf('team-person'));
  assert.match(html, /общего канала/iu);
  assert.doesNotMatch(html, /парный чат|доске/iu);
  assert.match(html, /data-pair="A ↔ B"[^>]*d="M [\d.]+ [\d.]+ Q [\d.-]+ [\d.-]+ [\d.]+ [\d.]+"/u);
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

test('a selected historical delivery keeps its replay animation on repeated renders', () => {
  const options={actors:['A','B'],round:3,key:'same-paused-frame'};
  const events=[{tick:1,sender:'A',recipients:['B'],channel:'team',text:'hello'}];
  const channels=[{id:'team',members:['A','B']}];
  for(let i=0;i<2;i++){
    const html=render(channels,options,events);
    assert.match(html,/comm-envelope comm-moving/);
    assert.match(html,/Повтор передачи/);
    assert.match(html,/data-mail-motion/);
  }
});
