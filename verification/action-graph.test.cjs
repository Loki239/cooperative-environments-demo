const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');
const fixture = {type:'exact-order-union', scope:'Проверенный пример', nodes:[
  {id:'a',actor:'engineer',action:'open',optional:false},
  {id:'b',actor:'driver',action:'finish',optional:true}
],edges:[{source:'a',target:'b',conditional:false}]};
const window = {ACTION_GRAPH_DATA:{fixture,cycle:{...fixture,nodes:fixture.nodes.map((n,i)=>({...n,rank:i})),edges:[...fixture.edges,{source:'b',target:'a',kind:'repeat'}]}}};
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
});

test('all catalogue environments have valid source-owned cards and render every edge',()=>{
  const root=__dirname+'/..';
  vm.runInNewContext(fs.readFileSync(root+'/action-graph-data.js','utf8'),{window});
  const catalogue=JSON.parse(fs.readFileSync(root+'/catalogue.json','utf8')).environments;
  assert.equal(Object.keys(window.ACTION_GRAPH_DATA).length,catalogue.length);
  assert.equal(catalogue.length,37);
  for(const entry of catalogue){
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
  }
});
