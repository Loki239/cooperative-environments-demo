const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const site = path.resolve(__dirname, '..');

// Run the actual page scripts and engine; only the browser shell is replaced.
async function open(hash, options = {}) {
  const elements = new Map(), events = {}, windowEvents = {};
  let nextTimer = 0;
  const timers = new Set(), clearedTimers = new Set();
  const element = selector => {
    if (!elements.has(selector)) elements.set(selector, {
      value: '', innerHTML: '', disabled: false, pauseCount: 0, paused: true, currentTime: 0,
      listeners: {}, addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }, setAttribute() {}, pause() { this.pauseCount++; this.paused = true; },
      play() { this.paused = false; return Promise.resolve(); }
    });
    return elements.get(selector);
  };
  const document = {
    querySelector(selector) { return selector.startsWith('#') ? element(selector) : null; },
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
    setTimeout: fn => { const id=++nextTimer; timers.add(id); return id; }, clearTimeout: id => { clearedTimers.add(id); timers.delete(id); }, requestAnimationFrame: fn => fn(),
    history: { replaceState(_state, _title, url) { location.hash = url; }, pushState(_state, _title, url) { location.hash = url; } },
    fetch: async (url, init) => options.fetch ? options.fetch(url, init) : ({ ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(site, url.split('?')[0]))) })
  }));
  for (const [, file] of fs.readFileSync(path.join(site, 'index.html'), 'utf8').matchAll(/<script defer src="([^"?]+)(?:\?[^\"]*)?"><\/script>/g)) {
    vm.runInContext(fs.readFileSync(path.join(site, file), 'utf8'), context, { filename: file });
  }
  const settle = async (allowError=false) => { await new Promise(setImmediate); if(!allowError)assert.doesNotMatch(elements.get('#workspace').innerHTML, /error-view/); };
  await settle();
  return {
    get html() { return elements.get('#workspace').innerHTML; },
    get hash() { return location.hash; },
    get timers() { return {active:timers.size, cleared:clearedTimers.size}; },
    element(id) { return element('#' + id); },
    async flush() { await settle(); await settle(); },
    click(id, dataset = {}) {
      const button = { id, dataset, classList: { contains: () => false } };
      const event = { target: { closest: selector => selector === 'button' ? button : null } };
      for (const fn of events.click || []) fn(event);
      return settle();
    },
    async navigate(url, {allowError=false}={}) { location.hash = url; for (const fn of windowEvents.hashchange || []) fn(); await settle(allowError); },
    async search(value) { const input=element('#search'); input.value = value; for (const fn of input.listeners.input || []) fn({ target: input }); await settle(); }
  };
}
const frame = page => Number(page.html.match(/class="step-count">(\d+)/)?.[1]);

test('demo headings link back to the full source card including aliased IDs', async () => {
  for (const [demo, source] of [['E082-core','E082'], ['GRAPH','GRAPH'], ['QST_27665_efa0b1696b5a544b','QST_27665_efa0b1696b5a544b']]) {
    const page = await open(`#env=${demo}&mode=about`);
    assert.ok(page.html.includes(`href="cards/#card=${source}"`));
  }
});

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

test('all executable catalogue entries open with their saved messages', async () => {
  const catalogue = JSON.parse(fs.readFileSync(path.join(site, 'catalogue.json')));
  for (const entry of catalogue.environments.filter(entry => entry.kind !== 'story')) {
    const page = await open(`#env=${entry.id}&mode=about`);
    assert.ok(frame(page) > 0, `${entry.id}: first delivery selected`);
    assert.match(page.html, /class="comm-envelope/, `${entry.id}: actual envelopes rendered`);
  }
});

const stories = [
  ['QST_27665_efa0b1696b5a544b', 'Junior Achievement', 'Юные предприниматели'],
  ['QST_55815_675c929607b2c0fd', 'Peggy Plays Off-Broadway', 'Пегги играет вне Бродвея'],
  ['QST_23791_6023fd5548d56a49', 'Scrimshaw', 'Скримшоу']
];

test('approved stories join core without changing the 37 executable environments', () => {
  const entries = JSON.parse(fs.readFileSync(path.join(site, 'catalogue.json'))).environments;
  assert.equal(entries.length, 40);
  assert.equal(entries.filter(entry => entry.collection === 'core').length, 10);
  assert.equal(entries.filter(entry => entry.collection === 'generated').length, 30);
  assert.equal(entries.filter(entry => entry.kind !== 'story').length, 37);
  for (const [id, titleEn, titleRu] of stories) {
    const entry = entries.find(item => item.id === id);
    assert.ok(entry, `${id} is in the catalogue`);
    assert.equal(entry.kind, 'story');
    assert.equal(entry.name, titleRu);
    assert.equal(entry.search, titleEn);
    assert.equal(entry.scene, true);
    assert.match(entry.data, /^data\/QST_.*\.json$/);
  }
});

test('story metadata keeps only the question, roles and approved video references', () => {
  const entries = JSON.parse(fs.readFileSync(path.join(site, 'catalogue.json'))).environments;
  for (const [id] of stories) {
    const entry = entries.find(item => item.id === id);
    const data = JSON.parse(fs.readFileSync(path.join(site, entry.data)));
    assert.equal(data.kind, 'story');
    assert.equal(data.title_en, entry.search);
    assert.equal(data.title_ru, entry.name);
    assert.equal(data.actors.join(','), 'A,B,C,D');
    assert.equal(data.rounds, 3);
    assert.equal(data.submitter, 'D');
    assert.ok(data.question_en && data.question_ru);
    assert.match(data.video, /^stories\/.+\/episode\.mp4$/);
    assert.match(data.poster, /^stories\/.+\/poster\.png$/);
    assert.doesNotMatch(JSON.stringify(data), /private_evidence|private_packet|gold_answers|"steps"|"options"/);
    assert.ok(fs.statSync(path.join(site, data.video)).size > 1000, data.video);
    assert.ok(fs.statSync(path.join(site, data.poster)).size > 1000, data.poster);
  }
});

test('catalogue JSON is fetched with a versioned URL so the new entries appear after deployment', async () => {
  let request;
  await open('#env=GRAPH&mode=about', {
    fetch: async (url, init) => {
      if (url.startsWith('catalogue.json')) request = { url, init };
      return { ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(site, url.split('?')[0]))) };
    }
  });
  assert.match(request.url, /catalogue\.json\?v=/);
});

test('a story deeplink renders the approved recording and normalizes unavailable modes', async () => {
  const [id] = stories[0];
  const page = await open(`#env=${id}&mode=graph&start=4&replay=cpu`);
  assert.match(page.html, /id="story-video"[^>]*playsinline[^>]*preload="metadata"/);
  assert.doesNotMatch(page.html, /<video[^>]*\scontrols(?:\s|>)/);
  for (const className of ['env-kicker', 'tabs', 'work-toolbar', 'task-summary', 'role-tag', 'replay-layout', 'replay-controls', 'team-stage', 'team-context', 'replay-state']) {
    assert.match(page.html, new RegExp('class="[^"]*\\b' + className + '\\b'), className);
  }
  assert.match(page.html, /data-mode="about"[^>]*>Задача и прохождение/);
  assert.match(page.html, /4 роли/);
  assert.match(page.html, /3 раунда чата/);
  assert.match(page.html, /id="story-toggle"/);
  assert.match(page.html, /id="story-seek"/);
  assert.match(page.html, /<summary>Оригинальный вопрос/);
  assert.doesNotMatch(page.html, /story-questions|story-footer|story-role"/);
  assert.match(page.html, /id="story-restart"/);
  assert.match(page.html, /Постановочная CPU-демонстрация/);
  assert.match(page.html, /What does Mary’s part in the kite venture show/);
  assert.match(page.html, /Юные предприниматели/);
  assert.match(page.html, /Агент A/);
  assert.match(page.html, /Агент D/);
  assert.doesNotMatch(page.html.replace(/<[^>]*>/g, ''), new RegExp(id));
  assert.doesNotMatch(page.html, /Граф действий|Играть|Записать действие роли/);
  assert.match(page.hash, new RegExp(`#env=${id}&mode=about$`));
  assert.match(page.element('start-select').innerHTML, /Записанный пример/);
  assert.equal(page.element('start-select').disabled, true);
  assert.equal(page.element('random-start').disabled, true);
});

test('domain section follows the 10/30 collections and shows all full descriptions and counts', async () => {
  const index=fs.readFileSync(path.join(site,'index.html'),'utf8');
  const nav=[...index.matchAll(/<button class="collection-button[^>]*data-collection="([^"]+)"[^>]*>(.*?)<\/button>/g)].map(([,id,label])=>[id,label.replace(/<[^>]*>/g,'').trim()]);
  assert.deepEqual(nav.map(x=>x[0]),['core','generated','domains']);
  assert.match(nav[2][1],/Домены\s*16/);
  const domains=JSON.parse(fs.readFileSync(path.join(site,'cards/domains.json'))).domains;
  const page=await open('#section=domains');
  assert.match(page.hash,/^#section=domains$/);
  assert.match(page.html,/<h1(?: id="domain-heading")?>Тематические домены<\/h1>/);
  assert.match(page.html,/тематические группы карточек/i);
  assert.match(page.html,/468 исходным карточкам и 4 дополнениям сайта/);
  for(const domain of domains){
    assert.ok(page.html.includes(`href="cards/#domain=${domain.id}"`),domain.id);
    assert.ok(page.html.includes(domain.title),domain.id+' title');
    assert.ok(page.html.includes(domain.description),domain.id+' description');
    assert.ok(page.html.includes(`${domain.count} карточ`),domain.id+' count');
  }
  assert.equal((page.html.match(/href="cards\/#domain=/g)||[]).length,16);
});

test('direct domain route returns to core/generated and browser history restores sections', async () => {
  const page=await open('#section=domains');
  assert.match(page.html,/<h1(?: id="domain-heading")?>Тематические домены<\/h1>/);
  await page.navigate('#section=generated');
  assert.match(page.hash,/^#env=/);
  assert.match(page.html,/E121 \(/);
  const generatedHash=page.hash;
  await page.navigate('#section=domains');
  await page.navigate(generatedHash);
  assert.doesNotMatch(page.html,/<h1(?: id="domain-heading")?>Тематические домены<\/h1>/);
  await page.navigate('#section=core');
  assert.match(page.hash,/^#env=GRAPH/);
  assert.match(page.html,/GRAPH \(/);
});

test('entering domains pauses story video and clears scheduled replay playback', async () => {
  const story=await open(`#env=${stories[0][0]}&mode=about`);
  await story.click('story-toggle');
  assert.equal(story.element('story-video').paused,false);
  await story.click('',{collection:'domains'});
  assert.equal(story.element('story-video').paused,true);
  assert.ok(story.element('story-video').pauseCount>0);

  const replay=await open('#env=E113&mode=about');
  await replay.click('autoplay');
  assert.equal(replay.timers.active,1);
  await replay.click('',{collection:'domains'});
  assert.equal(replay.timers.active,0);
  assert.ok(replay.timers.cleared>0);
});

test('a late environment load cannot replace the domain view', async () => {
  let release;
  const pending=new Promise(resolve=>{release=resolve;});
  const page=await open('#env=GRAPH&mode=about',{fetch:async url=>{
    if(url.startsWith('data/E113.json'))return pending;
    return {ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(site,url.split('?')[0])))};
  }});
  await page.navigate('#env=E113&mode=about');
  await page.navigate('#section=domains');
  release({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(site,'data/E113.json')))});
  await new Promise(setImmediate);
  assert.match(page.html,/<h1(?: id="domain-heading")?>Тематические домены<\/h1>/);
});

test('back to the current core item restores its collection while a generated fetch is pending', async () => {
  let release;
  const pending=new Promise(resolve=>{release=resolve;});
  const page=await open('#env=GRAPH&mode=about&start=1&step=2',{fetch:async url=>{
    if(url.startsWith('data/E121.json'))return pending;
    return {ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(site,url.split('?')[0])))};
  }});
  await page.click('',{collection:'generated'});
  assert.equal(page.element('environment-count').textContent,30);
  await page.navigate('#env=GRAPH&mode=about&start=1&step=2');
  assert.equal(page.element('environment-count').textContent,10);
  await page.search('E121');
  assert.equal(page.element('environment-count').textContent,0);
  release({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(site,'data/E121.json')))});
  await page.flush();
  assert.match(page.html,/GRAPH \(/);
  assert.equal(page.element('environment-count').textContent,0);
});

test('a late domain response cannot replace the newly selected environment', async () => {
  let release;
  const pending=new Promise(resolve=>{release=resolve;});
  const page=await open('#env=GRAPH&mode=about',{fetch:async url=>{
    if(url.startsWith('cards/domains.json'))return pending;
    return {ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(site,url.split('?')[0])))};
  }});
  await page.navigate('#section=domains');
  await page.navigate('#env=E113&mode=about');
  release({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(site,'cards/domains.json')))});
  await new Promise(setImmediate);
  assert.match(page.html,/E113 \(/);
  assert.doesNotMatch(page.html,/<h1(?: id="domain-heading")?>Тематические домены<\/h1>/);
});

test('domain fetch failure exposes retry and a retry loads the cards', async () => {
  let failed=false,domainRequest;
  const page=await open('#env=GRAPH&mode=about',{fetch:async url=>{
    if(url.startsWith('cards/domains.json')){
      domainRequest=url;
      if(!failed){failed=true;return {ok:false};}
    }
    return {ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(site,url.split('?')[0])))};
  }});
  await page.navigate('#section=domains',{allowError:true});
  assert.match(page.html,/Не удалось загрузить домены/);
  assert.match(page.html,/id="domain-retry"/);
  await page.click('domain-retry');
  assert.match(page.html,/<h1(?: id="domain-heading")?>Тематические домены<\/h1>/);
  assert.match(domainRequest,/cards\/domains\.json\?v=/);
});

test('English story titles are searchable and story cards open from the selector', async () => {
  const page = await open('#env=GRAPH&mode=about');
  await page.search('Peggy Plays Off-Broadway');
  assert.match(page.element('environment-select').innerHTML, /QST_55815_675c929607b2c0fd/);
  assert.equal(String(page.element('environment-count').textContent), '1');
  await page.click('', { env: stories[1][0] });
  assert.match(page.html, /Пегги играет вне Бродвея/);
  assert.match(page.html, /id="story-video"/);
});

test('story playback stays paused until selected and its restart button seeks to zero', async () => {
  const page = await open(`#env=${stories[1][0]}&mode=about`);
  const video = page.element('story-video');
  assert.equal(video.paused, true);
  video.currentTime = 31;
  await page.click('story-restart');
  assert.equal(video.currentTime, 0);
  assert.equal(video.paused, true);
});

test('cancelled story playback stays quiet while a real playback rejection is reported', async () => {
  const page = await open(`#env=${stories[0][0]}&mode=about`);
  const video = page.element('story-video');
  video.isConnected = true;
  for (const [name, hidden] of [['AbortError', true], ['NotSupportedError', false]]) {
    video.play = () => Promise.reject(Object.assign(new Error(name), { name }));
    await page.click('story-toggle');
    assert.equal(page.element('story-error').hidden, hidden, name);
  }
});

test('switching from a story back to an executable environment restores its replay', async () => {
  const page = await open(`#env=${stories[2][0]}&mode=about`);
  const video = page.element('story-video');
  const pauseCount = video.pauseCount;
  await page.click('', { env: 'E113' });
  assert.ok(video.pauseCount > pauseCount, 'old story video is paused before leaving the card');
  assert.match(page.html, /class="comm-envelope/);
  assert.match(page.html, /Такт 1 \/ 24/);
  await page.navigate(`#env=${stories[0][0]}&mode=about`);
  assert.match(page.html, /id="story-video"/);
  await page.navigate('#env=E113&mode=about&start=2&replay=recorded');
  assert.match(page.html, /class="comm-envelope/);
  assert.equal(frame(page), 1);
});

test('a stale delayed environment load cannot replace the selected story', async () => {
  let releaseRecorded;
  const page = await open('#env=GRAPH&mode=about', {
    fetch: async url => {
      if (url === 'replays/E113.json') await new Promise(resolve => { releaseRecorded = resolve; });
      return { ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(site, url.split('?')[0]))) };
    }
  });
  await page.navigate('#env=E113&mode=about');
  assert.equal(typeof releaseRecorded, 'function');
  await page.navigate(`#env=${stories[0][0]}&mode=about`);
  releaseRecorded();
  await new Promise(setImmediate);
  await new Promise(setImmediate);
  assert.match(page.html, /id="story-video"/);
  assert.match(page.html, /Юные предприниматели/);
  assert.match(page.hash, new RegExp(`#env=${stories[0][0]}&mode=about$`));
});

test('returning to the current story by hash cancels a pending environment load', async () => {
  let releaseRecorded;
  const page = await open(`#env=${stories[0][0]}&mode=about`, {
    fetch: async url => {
      if (url === 'replays/E113.json') await new Promise(resolve => { releaseRecorded = resolve; });
      return { ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(site, url.split('?')[0]))) };
    }
  });
  await page.navigate('#env=E113&mode=about');
  assert.equal(typeof releaseRecorded, 'function');
  await page.navigate(`#env=${stories[0][0]}&mode=about`);
  releaseRecorded();
  await new Promise(setImmediate);
  await new Promise(setImmediate);
  assert.match(page.html, /id="story-video"/);
  assert.match(page.hash, new RegExp(`#env=${stories[0][0]}&mode=about$`));
});
