const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');
const fixture = {type:'exact-order-union', scope:'Проверенный пример', nodes:[
  {id:'a',actor:'engineer',action:'open',optional:false},
  {id:'b',actor:'driver',action:'finish',optional:true}
],edges:[{source:'a',target:'b',conditional:false}]};
const window = {ACTION_GRAPH_DATA:{fixture,cycle:{...fixture,nodes:fixture.nodes.map((n,i)=>({...n,rank:i})),edges:[...fixture.edges,{source:'b',target:'a',kind:'repeat'}]},loop:{...fixture,edges:[...fixture.edges,{source:'a',target:'a',kind:'repeat'}]}}};
const document = {addEventListener(){},querySelector(){return null;},createElement(){return {getContext(){return {font:'',measureText(t){return {width:t.length*9};}};}};}};
const file = __dirname+'/../action-graph.js';
if(fs.existsSync(file))vm.runInNewContext(fs.readFileSync(file,'utf8'),{window,document});
const data={id:'fixture',world:{actors:['engineer','driver']}};
const options={roleName:a=>a==='engineer'?'Техник':'Водитель',color:a=>a==='engineer'?'#a96620':'#3266c9',actionName:a=>a.id==='open'?'Открыть окно':'Закрыть замок',fieldName:k=>k};

test('cards contain action names without actor names',()=>{
  assert.ok(window.ActionGraph,'shared renderer exists');
  const html=window.ActionGraph.render(data,options);
  const svg=html.match(/<svg[\s\S]*?<\/svg>/)[0];
  assert.match(svg,/Открыть окно/);assert.doesNotMatch(svg,/Техник|Водитель/);
  assert.match(html,/Техник/);assert.match(html,/#a96620/);
});
test('topology preference survives render and preserves card geometry',()=>{
  assert.ok(window.ActionGraph);
  const before=window.ActionGraph.render(data,options);
  window.ActionGraph.setLabels(false);
  const after=window.ActionGraph.render(data,options);
  assert.match(after,/action-graph no-labels/);
  assert.deepEqual([...before.matchAll(/data-node="[^"]+" transform="([^"]+)"/g)].map(m=>m[1]),[...after.matchAll(/data-node="[^"]+" transform="([^"]+)"/g)].map(m=>m[1]));
  assert.match(window.ActionGraph.render({...data,id:'cycle'},options),/action-graph no-labels/);
});
test('native cyclic protocol keeps finite coordinates and the repeat edge',()=>{
  assert.ok(window.ActionGraph);
  const html=window.ActionGraph.render({...data,id:'cycle'},options);
  assert.doesNotMatch(html,/NaN|Infinity|undefined/);assert.match(html,/graph-edge repeat/);
  assert.match(html,/class="graph-edge repeat" data-from="b" data-to="a" d="[^"]*Q/);
});

test('compact mini graph preserves required and optional nodes, actor colors, and edge types without labels',()=>{
  const html=window.ActionGraph.renderMini(data,options),svg=html.match(/<svg[\s\S]*?<\/svg>/)[0];
  assert.match(html,/class="action-mini"/);
  assert.match(html,/Граф действий/);
  assert.match(html,/data-mode="graph"[^>]*aria-label="Развернуть граф действий"/);
  assert.match(svg,/aria-label="[^"]+"/);
  assert.match(svg,/class="mini-node required" data-node="a" data-actor="engineer"[^>]*fill="#a96620"/);
  assert.match(svg,/class="mini-node optional" data-node="b" data-actor="driver"[^>]*fill="#fff"/);
  assert.match(svg,/data-node="b" data-actor="driver"[^>]*fill="#fff" stroke="#3266c9"/);
  assert.match(svg,/class="mini-edge order" data-from="a" data-to="b" data-kind="order"/);
  assert.doesNotMatch(svg,/<text|<title|reading-mark/);
});

test('ordinary and self-loop arrowheads stop outside their target circle',()=>{
  for(const [id,from,to] of [['cycle','b','a'],['loop','a','a']]){
    const svg=window.ActionGraph.renderMini({...data,id},options).match(/<svg[\s\S]*?<\/svg>/)[0];
    const edge=svg.match(new RegExp(`class="mini-edge repeat" data-from="${from}" data-to="${to}"[^>]* d="[^\"]*C[^\"]* ([\\d.]+) ([\\d.]+)"`));
    const node=svg.match(new RegExp(`<circle class="mini-node required" data-node="${to}"[^>]* cx="([\\d.]+)" cy="([\\d.]+)" r="([\\d.]+)"`));
    assert.ok(edge,`${id} repeat edge`);assert.ok(node,`${id} required node`);
    const [x,y]=edge.slice(1).map(Number),[cx,cy,r]=node.slice(1).map(Number),distance=Math.hypot(x-cx,y-cy);
    assert.ok(distance>r,`${id}: endpoint ${distance} should be outside radius ${r}`);
    assert.ok(Math.abs(distance-(r+1))<1e-8,`${id}: endpoint distance ${distance}`);
  }
});

test('all catalogue environments have valid source-owned cards and render every edge',()=>{
  const root=__dirname+'/..';
  vm.runInNewContext(fs.readFileSync(root+'/action-graph-data.js','utf8'),{window});
  const catalogue=JSON.parse(fs.readFileSync(root+'/catalogue.json','utf8')).environments;
  const executable=catalogue.filter(entry=>entry.kind!=='story');
  assert.equal(Object.keys(window.ACTION_GRAPH_DATA).length,executable.length);
  assert.equal(executable.length,37);
  for(const entry of executable){
    const env=JSON.parse(fs.readFileSync(root+'/'+entry.data,'utf8')),graph=window.ACTION_GRAPH_DATA[entry.id];
    assert.ok(graph?.nodes.length,entry.id);
    const ids=new Set(graph.nodes.map(n=>n.id));
    assert.equal(ids.size,graph.nodes.length,entry.id);
    for(const n of graph.nodes){
      assert.ok(env.world.actors.includes(n.actor),entry.id+': '+n.actor);
      if(!env.kind)assert.ok(env.world.actions.some(a=>a.id===n.action&&a.owners.includes(n.actor)),entry.id+': '+n.action);
    }
    for(const e of graph.edges)assert.ok(ids.has(e.source)&&ids.has(e.target),entry.id);
    const html=window.ActionGraph.render(env,{actionName:a=>a.id});
    assert.doesNotMatch(html,/NaN|Infinity|undefined/,entry.id);
    assert.equal([...html.matchAll(/class="graph-node /g)].length,graph.nodes.length,entry.id);
    assert.equal([...html.matchAll(/class="graph-edge /g)].length,graph.edges.length,entry.id);
    const mini=window.ActionGraph.renderMini(env,{color:actor=>actor==='Power'?'#123456':undefined}),miniSvg=mini.match(/<svg[\s\S]*?<\/svg>/)[0];
    assert.equal([...miniSvg.matchAll(/class="mini-node /g)].length,graph.nodes.length,entry.id);
    assert.equal([...miniSvg.matchAll(/class="mini-edge /g)].length,graph.edges.length,entry.id);
    assert.doesNotMatch(miniSvg,/<text|<title|reading-mark|NaN|Infinity|undefined/,entry.id);
    const miniNodes=[...miniSvg.matchAll(/<circle class="mini-node [^"]+" data-node="[^"]+" data-actor="[^"]+" cx="([^\"]+)" cy="([^\"]+)" r="([^\"]+)" fill="([^\"]+)" stroke="([^\"]+)"/g)];
    assert.equal(miniNodes.length,graph.nodes.length,entry.id);
    for(const node of miniNodes){
      const [x,y,r]=node.slice(1,4).map(Number);assert.ok([x,y,r].every(Number.isFinite),entry.id);assert.ok(x>=0&&x<=640&&y>=0&&y<=210&&r>0,entry.id);
    }
    if(graph.nodes.some(n=>n.actor==='Power'))assert.match(miniSvg,/data-actor="Power"[^>]*stroke="#123456"/,entry.id);
    const types=graph.edges.map(e=>e.kind||(e.conditional?'conditional':'order'));
    for(const type of new Set(types))assert.ok(miniSvg.includes(`data-kind="${type}"`),entry.id+': '+type);
  }
});
