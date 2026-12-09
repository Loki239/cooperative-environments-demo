const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../skills/data/skills.json')));
const file = path.join(__dirname, '../skills/canvas.js');
assert.ok(fs.existsSync(file), 'pan/zoom geometry is not implemented yet');
const { fitView, zoomAt, layoutNodes, routeEdge, routeEdges, pathWithBridges } = require(file);

for (const [vw, vh, ww, wh] of [[1200, 500, 1080, 620], [325, 420, 1080, 620], [800, 500, 260, 140]]) {
  const view = fitView(vw, vh, ww, wh);
  assert.ok(view.x >= 15 && view.y >= 15, 'fit leaves a visible margin');
  assert.ok(view.x + ww * view.scale <= vw - 15.9);
  assert.ok(view.y + wh * view.scale <= vh - 15.9);
  assert.ok(view.scale <= 1, 'fit does not enlarge small graphs');
}
const start = {x: 30, y: -80, scale: .5};
const point = {x: 260, y: 180};
for (const desired of [.01, .8, 10]) {
  const next = zoomAt(start, desired, point);
  assert.ok(next.scale >= .15 && next.scale <= 2);
  assert.ok(Math.abs((point.x - start.x) / start.scale - (point.x - next.x) / next.scale) < 1e-8);
  assert.ok(Math.abs((point.y - start.y) / start.scale - (point.y - next.y) / next.scale) < 1e-8);
}
const nodes = Array.from({length: 11}, (_, row) => ({id: `stage-${row}`, row, col: 0}));
nodes.push({id:'repair', row:4, col:1});
const layout = layoutNodes(nodes);
assert.equal(layout.columns, 4);
assert.equal(layout.rows, 3, 'eleven stages and a branch fit three compact rows');
assert.equal(new Set([...layout.positions.values()].map(p => `${p.col}:${p.row}`)).size, nodes.length);
assert.equal(layout.positions.get('stage-3').col, layout.positions.get('stage-4').col, 'snake turns down without crossing the graph');
assert.equal(layout.positions.get('stage-7').col, layout.positions.get('stage-8').col);
assert.deepEqual(layout.positions.get('repair'), {col:3, row:2});
const generatorMode1 = data.skills.find(skill => skill.id === 'mikhail').modes.find(mode => mode.id === 'mode1');
assert.equal(generatorMode1.nodes.length, 14, 'mode 1 has two scoped timeout reviewers');
const compactMode1 = layoutNodes(generatorMode1.nodes);
assert.equal(compactMode1.columns, 5, 'the 14-stage mode 1 map uses five columns');
assert.equal(compactMode1.rows, 3, 'five columns keep the mode 1 map to three rows');
assert.equal(typeof routeEdge, 'function', 'arrows must route around unrelated cards');
function sampleSvg(d) {
  const tokens=d.match(/[MLQ]|-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi), samples=[];
  let index=0, current;
  const point=()=>({x:Number(tokens[index++]), y:Number(tokens[index++])});
  while(index<tokens.length){
    const command=tokens[index++];
    if(command==='M'){current=point();samples.push(current);continue;}
    const a=current, control=command==='Q'?point():null, end=point();
    assert.ok(command==='L'||command==='Q', 'supported SVG path command');
    for(let step=1;step<=40;step++){
      const t=step/40, u=1-t;
      samples.push(control?{x:u*u*a.x+2*u*t*control.x+t*t*end.x,y:u*u*a.y+2*u*t*control.y+t*t*end.y}:{x:u*a.x+t*end.x,y:u*a.y+t*end.y});
    }
    current=end;
  }
  return samples;
}
let checkedEdges = 0;
let globalEdges = 0;
let timeoutReviewEdges = 0;
let transverseCrossings = 0;
let nonBridgeableCrossings = 0;
const routingStarted = performance.now();
function routeSegments(points) {
  return points.slice(1).map((b, i) => {
    const a = points[i];
    return a.x === b.x
      ? { axis:'v', fixed:a.x, lo:Math.min(a.y,b.y), hi:Math.max(a.y,b.y), a, b }
      : { axis:'h', fixed:a.y, lo:Math.min(a.x,b.x), hi:Math.max(a.x,b.x), a, b };
  });
}
function onBoundary(point, box) {
  return ((point.x === box.left || point.x === box.left + box.width) && point.y >= box.top && point.y <= box.top + box.height)
    || ((point.y === box.top || point.y === box.top + box.height) && point.x >= box.left && point.x <= box.left + box.width);
}
function hitsBox(a, b, box) {
  return a.x === b.x
    ? a.x > box.left && a.x < box.left + box.width && Math.max(a.y,b.y) > box.top && Math.min(a.y,b.y) < box.top + box.height
    : a.y > box.top && a.y < box.top + box.height && Math.max(a.x,b.x) > box.left && Math.min(a.x,b.x) < box.left + box.width;
}
assert.equal(typeof routeEdges, 'function', 'all links need a graph-wide routeEdges planner');
for (const skill of data.skills) for (const graph of skill.modes || [skill]) {
  const layout = layoutNodes(graph.nodes);
  const boxes = graph.nodes.map(n => {
    const p = layout.positions.get(n.id);
    return {id:n.id, left:64+p.col*310, top:64+p.row*192, width:230, height:112};
  });
  const worldWidth=layout.columns*230+(layout.columns-1)*80+128, worldHeight=layout.rows*112+(layout.rows-1)*80+128;
  for (const edge of graph.edges) {
    const from = boxes.find(b => b.id===edge.from), to = boxes.find(b => b.id===edge.to);
    const points = routeEdge(from, to, boxes);
    assert.ok(points.length >= 2, `${skill.id}/${edge.from}: route exists`);
    if (edge.from.endsWith('-timeout-critic') || edge.to.endsWith('-timeout-critic')) timeoutReviewEdges++;
    for (let i=1; i<points.length; i++) {
      const a=points[i-1], b=points[i];
      assert.ok(a.x===b.x || a.y===b.y, 'orthogonal connectors');
      for (const box of boxes.filter(box=>box!==from && box!==to)) {
        const hit = a.x===b.x
          ? a.x>box.left && a.x<box.left+box.width && Math.max(a.y,b.y)>box.top && Math.min(a.y,b.y)<box.top+box.height
          : a.y>box.top && a.y<box.top+box.height && Math.max(a.x,b.x)>box.left && Math.min(a.x,b.x)<box.left+box.width;
        assert.ok(!hit, `${skill.id}/${graph.id} ${edge.from}→${edge.to} crosses ${box.id}`);
      }
    }
    checkedEdges++;
  }
  const routes = routeEdges(boxes, graph.edges);
  assert.equal(routes.length, graph.edges.length, `${skill.id}/${graph.id} retains every edge`);
  assert.deepEqual(routes.map(route => route.edge), graph.edges, `${skill.id}/${graph.id} preserves edge order and direction`);
  const repeated = routeEdges(boxes, graph.edges);
  assert.deepEqual(routes.map(route => route.points), repeated.map(route => route.points), `${skill.id}/${graph.id} routes deterministically`);
  const sourcePorts = new Map(), targetPorts = new Map(), segments = routes.map(route => routeSegments(route.points));
  for (let r=0; r<routes.length; r++) {
    const {edge, points} = routes[r], from = boxes.find(box=>box.id===edge.from), to = boxes.find(box=>box.id===edge.to);
    assert.ok(points.length >= 2, `${skill.id}/${graph.id} ${edge.from}→${edge.to}: route exists`);
    assert.ok(onBoundary(points[0], from), `${skill.id}/${graph.id} ${edge.from}→${edge.to}: starts at source`);
    assert.ok(onBoundary(points.at(-1), to), `${skill.id}/${graph.id} ${edge.from}→${edge.to}: ends at destination`);
    const sourceKey = `${points[0].x}:${points[0].y}`, targetKey = `${points.at(-1).x}:${points.at(-1).y}`;
    assert.ok(!sourcePorts.has(`${edge.from}:${sourceKey}`), `${skill.id}/${graph.id} source ports are distinct`);
    assert.ok(!targetPorts.has(`${edge.to}:${targetKey}`), `${skill.id}/${graph.id} destination ports are distinct`);
    sourcePorts.set(`${edge.from}:${sourceKey}`, true); targetPorts.set(`${edge.to}:${targetKey}`, true);
    for (let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i];
      assert.ok((a.x===b.x) !== (a.y===b.y), `${skill.id}/${graph.id} ${edge.from}→${edge.to}: nonzero orthogonal segment`);
      for (const point of [a,b]) assert.ok(point.x>=0&&point.y>=0&&point.x<=worldWidth&&point.y<=worldHeight, `${skill.id}/${graph.id} ${edge.from}→${edge.to}: stays within canvas bounds`);
      for (const box of boxes.filter(box=>box!==from && box!==to)) {
        assert.ok(!hitsBox(a,b,box), `${skill.id}/${graph.id} ${edge.from}→${edge.to} crosses unrelated card ${box.id}`);
      }
    }
    globalEdges++;
  }
  for(let i=0;i<routes.length;i++) {
    const rendered=sampleSvg(pathWithBridges(routes[i].points,routes.slice(0,i)));
    assert.deepEqual(rendered[0],routes[i].points[0]);
    assert.deepEqual(rendered.at(-1),routes[i].points.at(-1));
    for(const point of rendered) {
      assert.ok(Number.isFinite(point.x)&&Number.isFinite(point.y),'finite rendered curve');
      for(const box of boxes) assert.ok(!(point.x>box.left+.01&&point.x<box.left+box.width-.01&&point.y>box.top+.01&&point.y<box.top+box.height-.01),`${skill.id}/${graph.id} rendered curve ${routes[i].edge.from}→${routes[i].edge.to} enters ${box.id}`);
    }
  }
  const crossingPoints=new Map();
  for(let i=0;i<routes.length;i++) for(let j=i+1;j<routes.length;j++) {
    for(const a of segments[i]) for(const b of segments[j]) {
      if(a.axis===b.axis && Math.min(a.hi,b.hi)>Math.max(a.lo,b.lo)) assert.ok(Math.abs(a.fixed-b.fixed)>=10, `${skill.id}/${graph.id} parallel routes ${i}/${j} are too close to distinguish`);
      if(a.axis===b.axis && a.fixed===b.fixed) {
        assert.ok(Math.min(a.hi,b.hi)-Math.max(a.lo,b.lo) <= 0, `${skill.id}/${graph.id} routes ${i} and ${j} share a segment`);
      } else if(a.axis!==b.axis) {
        const horizontal=a.axis==='h'?a:b, vertical=a.axis==='v'?a:b;
        const x=vertical.fixed, y=horizontal.fixed;
        if(x>=horizontal.lo&&x<=horizontal.hi&&y>=vertical.lo&&y<=vertical.hi){
          const key=`${i}:${j}:${x}:${y}`, proper=x>horizontal.lo&&x<horizontal.hi&&y>vertical.lo&&y<vertical.hi;
          const near=routes[i].points.some(p=>Math.hypot(p.x-x,p.y-y)<=5)||routes[j].points.some(p=>Math.hypot(p.x-x,p.y-y)<=5);
          const previous=crossingPoints.get(key);
          crossingPoints.set(key,{i,j,x,y,proper:proper||Boolean(previous?.proper),near:near||Boolean(previous?.near)});
        }
      }
    }
  }
  const nonBridgeable = [];
  for(const crossing of crossingPoints.values()){
    if(crossing.proper&&!crossing.near) transverseCrossings++;
    else {
      nonBridgeableCrossings++;
      nonBridgeable.push({point:{x:crossing.x,y:crossing.y},edges:[routes[crossing.i].edge,routes[crossing.j].edge]});
    }
  }
  if(nonBridgeable.length) console.error(`${skill.id}/${graph.id} non-bridgeable crossings: ${JSON.stringify(nonBridgeable)}`);
}
const routingMs = performance.now() - routingStarted;
assert.equal(nonBridgeableCrossings,0, 'real graphs avoid crossings at corners and ports');
assert.equal(timeoutReviewEdges, 12, 'all four scoped timeout-review routes are included in geometry checks');
console.log(`PASS: fit, zoom anchor/limits, compact layout, ${checkedEdges} routes avoid unrelated cards; ${globalEdges} global routes (including ${timeoutReviewEdges} timeout-review routes) have no shared segments or card hits; ${transverseCrossings} bridgeable transverse crossings, ${nonBridgeableCrossings} corner/near-bend crossings, in ${routingMs.toFixed(1)} ms`);
