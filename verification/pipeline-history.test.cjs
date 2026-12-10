const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.join(__dirname, '../pipeline-history');
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/pipelines.json')));
const sources = new Map(data.sources.map(s=>[s.id,s]));
assert.equal(data.families.length,7);
assert.equal(data.families.reduce((n,f)=>n+f.variants.length,0),14);
for(const s of sources.values()) {
  assert.ok(!s.path.includes('..'));
  const raw=fs.readFileSync(path.join(root,s.path));
  assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),s.displayedSha256);
  assert.ok(!raw.toString().includes('/Users/'),s.id+' leaks a host path');
  assert.match(s.originalSha256,/^[a-f0-9]{64}$/);
}
for(const f of data.families) for(const g of f.variants) {
  const ids=new Set(g.nodes.map(n=>n.id));assert.equal(ids.size,g.nodes.length);
  assert.equal(new Set(g.edges.map(e=>e.id)).size,g.edges.length);
  assert.ok(g.sources.length>0);for(const id of g.sources)assert.ok(sources.has(id));
  const models=g.nodes.filter(n=>n.model);
  assert.equal(new Set(models.map(n=>n.context)).size,models.length,`${f.id}/${g.id} contexts collide`);
  assert.equal(new Set(models.map(n=>n.color)).size,models.length,`${f.id}/${g.id} colors collide`);
  for(const n of g.nodes){if(n.prompt)assert.equal(sources.get(n.prompt)?.kind,'prompt');if(!n.model)assert.ok(!n.context);}
  for(const e of g.edges){assert.ok(ids.has(e.fromId));assert.ok(ids.has(e.toId));}
  const seen=new Set([g.nodes[0].id]);let added=true;while(added){added=false;for(const e of g.edges)if(seen.has(e.fromId)&&!seen.has(e.toId)){seen.add(e.toId);added=true;}}
  assert.equal(seen.size,ids.size,`${f.id}/${g.id} unreachable nodes`);
}
const graph=(f,g)=>data.families.find(x=>x.id===f).variants.find(x=>x.id===g);
assert.ok(!graph('formal','a2').nodes.some(n=>n.id==='executable'));
assert.equal(graph('formal','a2').nodes.find(n=>n.id==='compile').model,null);
assert.ok(graph('bundle','v8').nodes.some(n=>n.id==='source-review'));
assert.ok(!graph('sol','direct').edges.some(e=>e.fromId==='timeout'&&e.toId==='result'));
assert.ok(!graph('sol','stages').edges.some(e=>e.fromId==='audit'&&e.toId==='repair'));
assert.ok(graph('deep','pilot').nodes.filter(n=>n.model&&n.id!=='base').every(n=>n.unreached));
assert.ok(graph('deep','pilot').edges.some(e=>e.fromId==='base-cpu'&&e.toId==='unsupported'));
for(const file of ['../index.html','../skills/index.html','../generation/index.html'])assert.ok(fs.readFileSync(path.join(root,file),'utf8').includes('pipeline-history/'));
console.log(`PASS: 14 graphs, ${sources.size} evidence hashes, contexts, provenance, admission routes and navigation`);
