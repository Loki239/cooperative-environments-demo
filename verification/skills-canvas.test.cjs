const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, '../skills/canvas.js');
assert.ok(fs.existsSync(file), 'pan/zoom geometry is not implemented yet');
const { fitView, zoomAt, layoutNodes, routeEdge } = require(file);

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
assert.equal(typeof routeEdge, 'function', 'arrows must route around unrelated cards');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../skills/data/skills.json')));
let checkedEdges = 0;
for (const skill of data.skills) for (const graph of skill.modes || [skill]) {
  const layout = layoutNodes(graph.nodes);
  const boxes = graph.nodes.map(n => {
    const p = layout.positions.get(n.id);
    return {id:n.id, left:32+p.col*268, top:32+p.row*156, width:230, height:112};
  });
  for (const edge of graph.edges) {
    const from = boxes.find(b => b.id===edge.from), to = boxes.find(b => b.id===edge.to);
    const points = routeEdge(from, to, boxes);
    assert.ok(points.length >= 2, `${skill.id}/${edge.from}: route exists`);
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
}
console.log(`PASS: fit, zoom anchor/limits, compact layout, ${checkedEdges} routes avoid unrelated cards`);
