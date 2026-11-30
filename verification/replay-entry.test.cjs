const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const site = path.resolve(__dirname, '..');

// Run the actual page scripts and engine; only the browser shell is replaced.
async function open(hash) {
  const elements = new Map(), events = {}, windowEvents = {};
  const document = {
    querySelector(selector) {
      if (!selector.startsWith('#')) return null;
      if (!elements.has(selector)) elements.set(selector, { value: '', innerHTML: '', addEventListener() {} });
      return elements.get(selector);
    },
    querySelectorAll: () => [],
    createElement: () => ({ getContext: () => ({ measureText: text => ({ width: text.length * 8 }) }) }),
    addEventListener(type, fn) { (events[type] ||= []).push(fn); }
  };
  const location = { hash, protocol: 'https:' };
  const window = {
    innerWidth: 1280,
    matchMedia: () => ({ matches: false }),
    addEventListener(type, fn) { (windowEvents[type] ||= []).push(fn); }
  };
  const context = vm.createContext(Object.assign(window, { window, document, location, structuredClone, URLSearchParams,
    setTimeout, clearTimeout, requestAnimationFrame: fn => fn(),
    history: { replaceState(_state, _title, url) { location.hash = url; } },
    fetch: async url => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(site, url.split('?')[0]))) })
  }));
  for (const [, file] of fs.readFileSync(path.join(site, 'index.html'), 'utf8').matchAll(/<script defer src="([^"?]+)(?:\?[^\"]*)?"><\/script>/g)) {
    vm.runInContext(fs.readFileSync(path.join(site, file), 'utf8'), context, { filename: file });
  }
  const settle = async () => { await new Promise(setImmediate); assert.doesNotMatch(elements.get('#workspace').innerHTML, /error-view/); };
  await settle();
  return {
    get html() { return elements.get('#workspace').innerHTML; },
    get hash() { return location.hash; },
    click(id, dataset = {}) {
      const button = { id, dataset, classList: { contains: () => false } };
      const event = { target: { closest: selector => selector === 'button' ? button : null } };
      for (const fn of events.click || []) fn(event);
    },
    async navigate(url) { location.hash = url; for (const fn of windowEvents.hashchange || []) fn(); await settle(); }
  };
}
const frame = page => Number(page.html.match(/class="step-count">(\d+)/)?.[1]);

test('a fresh recorded replay opens with real envelopes, and restart remains at zero', async () => {
  const page = await open('#env=E113&mode=about&start=2&replay=recorded');
  assert.equal(frame(page), 1);
  assert.match(page.html, /class="comm-envelope/);
  assert.match(page.hash, /&step=1$/);
  page.click('restart');
  assert.equal(frame(page), 0);
  assert.match(page.hash, /&step=0$/);
  assert.equal(frame(await open(page.hash)), 0);
});

test('a shared frame survives reload and same-environment hash navigation', async () => {
  const page = await open('#env=E113&mode=about&start=2&replay=recorded&step=4');
  assert.equal(frame(page), 4);
  page.click('next');
  assert.equal(frame(await open(page.hash)), 5);
  await page.navigate('#env=E113&mode=about&start=2&replay=recorded&step=2');
  assert.equal(frame(page), 2);
  page.click('', { mode: 'graph' });
  page.click('', { mode: 'about' });
  assert.equal(frame(page), 2);
});

test('CPU source stays at zero and malformed frames fall back to the first delivery', async () => {
  const cpu = await open('#env=E113&mode=about&start=2&replay=cpu');
  assert.equal(frame(cpu), 0);
  assert.doesNotMatch(cpu.html, /class="comm-envelope/);
  for (const value of ['oops', '-1', '9999', '1.5', '']) {
    assert.equal(frame(await open('#env=E113&mode=about&start=2&replay=recorded&step=' + value)), 1);
  }
});

for (const [id, first] of [['GRAPH', 2], ['GL023', 7], ['E044', 9]]) {
  test(`${id} opens at its first delivery and restores explicit frames`, async () => {
    const page = await open(`#env=${id}&mode=about&start=1`);
    assert.equal(frame(page), first);
    assert.match(page.html, /class="comm-envelope/);
    page.click('', { native: 'next' });
    assert.equal(frame(await open(page.hash)), first + 1);
    page.click('', { native: 'restart' });
    assert.equal(frame(page), 0);
    assert.equal(frame(await open(page.hash)), 0);
  });
}

test('all catalogue entries open with their saved messages', async () => {
  const catalogue = JSON.parse(fs.readFileSync(path.join(site, 'catalogue.json')));
  for (const entry of catalogue.environments) {
    const page = await open(`#env=${entry.id}&mode=about`);
    assert.ok(frame(page) > 0, `${entry.id}: first delivery selected`);
    assert.match(page.html, /class="comm-envelope/, `${entry.id}: actual envelopes rendered`);
  }
});
