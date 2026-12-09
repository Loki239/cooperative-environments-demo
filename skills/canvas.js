(() => {
  "use strict";
  function fitView(width, height, worldWidth, worldHeight, padding = 16) {
    const scale = Math.min(1, Math.max(1, width - padding * 2) / Math.max(1, worldWidth), Math.max(1, height - padding * 2) / Math.max(1, worldHeight));
    return { scale, x: (width - worldWidth * scale) / 2, y: (height - worldHeight * scale) / 2 };
  }
  function zoomAt(view, requestedScale, point) {
    const scale = Math.max(.15, Math.min(2, requestedScale));
    const ratio = scale / view.scale;
    return { scale, x: point.x - (point.x - view.x) * ratio, y: point.y - (point.y - view.y) * ratio };
  }
  function layoutNodes(nodes) {
    // Keep the main chain together; branch nodes use the remaining slots.
    const ordered = [...nodes].sort((a, b) => Number(Boolean(a.col)) - Number(Boolean(b.col)) || (a.row || 0) - (b.row || 0));
    const columns = Math.min(nodes.length > 12 ? 5 : 4, Math.max(1, nodes.length));
    const positions = new Map(ordered.map((node, index) => {
      const row = Math.floor(index / columns), column = index % columns;
      return [node.id, {col:row % 2 ? columns - 1 - column : column, row}];
    }));
    return { positions, rows:Math.ceil(nodes.length / columns), columns };
  }
  function projectGeneratorGraph(graph) {
    const configs = {
      mode1: {
        headers:["База", "Концепт", "Контракт", "Исполнимые правила", "Смысл / итог"],
        phases:[
          {id:"base", target:"base", title:"Ремонт базы", triggers:["base-check", "base-check-timeout-critic"]},
          {id:"concept", target:"concept", title:"Ремонт концепта", triggers:["concept-check"]},
          {id:"contract", target:"contract", title:"Ремонт контракта", triggers:["contract-check"]},
          {id:"executable", target:"executable", title:"Ремонт правил", triggers:["final-check", "final-check-timeout-critic", "semantic-review"]}
        ],
        rows:{"subject-contract":[0,48,172,48], base:[0,112,172,96], "base-check":[0,224,172,96], "base-check-timeout-critic":[0,352,172,96], concept:[1,112,172,96], "concept-check":[1,224,172,96], contract:[2,112,172,96], "contract-check":[2,224,172,96], executable:[3,112,172,96], "final-check":[3,224,172,96], "final-check-timeout-critic":[3,352,172,96], "semantic-review":[4,112,172,96], "mode1-result":[4,224,172,96]}
      },
      mode2: {
        headers:["Исходный мир", "Роли и доступ", "Смысл / итог"],
        phases:[
          {id:"source", target:"source", title:"Ремонт исходника", triggers:["source-check", "source-check-timeout-critic"]},
          {id:"allocation", target:"allocation", title:"Ремонт распределения", triggers:["allocation-check", "allocation-check-timeout-critic", "semantic-review"]}
        ],
        rows:{"subject-contract":[0,48,172,48], source:[0,112,172,96], "source-check":[0,224,172,96], "source-check-timeout-critic":[0,352,172,96], allocation:[1,112,172,96], "allocation-check":[1,224,172,96], "allocation-check-timeout-critic":[1,352,172,96], "semantic-review":[2,112,172,96], "mode2-result":[2,224,172,96]}
      }
    };
    const config = configs[graph.id];
    if (!config) throw new Error(`Unknown generator mode: ${graph.id}`);
    const phaseWidth = 298, phaseGap = 22, originX = 20, mainWidth = 172, repairWidth = 90, repairGap = 36;
    const positions = new Map(), phaseX = column => originX + column * (phaseWidth + phaseGap);
    const headers = config.headers.map((label, column) => ({label, x:phaseX(column), y:12, width:column === config.headers.length - 1 ? mainWidth : phaseWidth, height:24}));
    const place = (id, column, y, width, height, x = phaseX(column)) => positions.set(id, {x, y, width, height, col:column});
    for (const [id, [column, y, width, height]] of Object.entries(config.rows)) place(id, column, y, width, height);
    const canonicalRepair = graph.nodes.find(node => node.id === "repair");
    if (!canonicalRepair) throw new Error(`Generator mode ${graph.id} has no canonical repair stage`);
    const aliasForTrigger = new Map(), aliasForTarget = new Map();
    const aliases = config.phases.map(phase => {
      const target = graph.nodes.find(node => node.id === phase.target);
      const targetPosition = positions.get(phase.target);
      if (!target || !targetPosition) throw new Error(`Missing repair target in ${graph.id}: ${phase.target}`);
      const checkPosition = positions.get(phase.triggers.find(id => !id.endsWith("-timeout-critic")));
      const id = `repair-${phase.id}`;
      for (const trigger of phase.triggers) aliasForTrigger.set(trigger, id);
      aliasForTarget.set(phase.target, id);
      place(id, targetPosition.col, checkPosition.y + 40, repairWidth, 74, phaseX(targetPosition.col) + mainWidth + repairGap);
      return {
        ...canonicalRepair,
        id,
        canonicalId:"repair",
        title:phase.title,
        role:"Ремонт Sol",
        summary:"Фидбек только этого этапа.",
        repairTarget:phase.target,
        repairTriggers:[...phase.triggers]
      };
    });
    const nodes = [
      ...graph.nodes.filter(node => node.id !== "repair"),
      ...aliases
    ].sort((a,b) => positions.get(a.id).y - positions.get(b.id).y || positions.get(a.id).x - positions.get(b.id).x);
    const edges = graph.edges.map(edge => ({
      ...edge,
      from:edge.from === "repair" ? aliasForTarget.get(edge.to) : edge.from,
      to:edge.to === "repair" ? aliasForTrigger.get(edge.from) : edge.to
    }));
    if (edges.some(edge => !edge.from || !edge.to)) throw new Error(`Unmapped repair edge in ${graph.id}`);
    const columns = config.headers.length;
    const width = originX * 2 + (columns - 1) * (phaseWidth + phaseGap) + mainWidth;
    return {
      ...graph,
      nodes,
      edges,
      generatorDisplay:true,
      layout:{positions, headers, columns, rows:4, width, height:470}
    };
  }
  // The phase layout has fixed local lanes: advance, feedback, retry, timeout.
  // Keep them explicit so adding a nearby repair cannot crowd the main route.
  function routeGeneratorEdges(graph) {
    const positions = graph.layout.positions;
    const point = (x, y) => ({x, y});
    return graph.edges.map(edge => {
      const a = positions.get(edge.from), b = positions.get(edge.to);
      let points;
      if (edge.from === "semantic-review" && edge.kind === "repair") {
        points = [point(a.x + 86, a.y), point(a.x + 86, 72), point(b.x + 70, 72), point(b.x + 70, b.y)];
      } else if (edge.from.startsWith("repair-")) {
        points = [point(a.x + 30, a.y), point(a.x + 30, b.y + 68), point(b.x + b.width, b.y + 68)];
      } else if (edge.to.startsWith("repair-")) {
        if (edge.from.endsWith("-timeout-critic")) {
          points = [point(a.x + a.width, a.y + 48), point(b.x + 48, a.y + 48), point(b.x + 48, b.y + b.height)];
        } else {
          points = [point(a.x + a.width, a.y + 64), point(a.x + 192, a.y + 64), point(a.x + 192, b.y + 31), point(b.x, b.y + 31)];
        }
      } else if (edge.to.endsWith("-timeout-critic")) {
        points = [point(a.x + 62, a.y + a.height), point(b.x + 62, b.y)];
      } else if (edge.from.endsWith("-timeout-critic")) {
        points = [point(a.x + 110, a.y), point(b.x + 110, b.y + b.height)];
      } else if (a.col !== b.col) {
        points = [point(a.x + a.width, a.y + 12), point(a.x + 306, a.y + 12), point(a.x + 306, b.y + 32), point(b.x, b.y + 32)];
      } else {
        points = [point(a.x + 86, a.y + a.height), point(b.x + 86, b.y)];
      }
      return {edge, points};
    });
  }
  function routeEdge(from, to, boxes) {
    const ports = box => {
      const x = box.left + box.width/2, y = box.top + box.height/2, right = box.left + box.width, bottom = box.top + box.height;
      return [
        [{x:box.left,y}, {x:box.left-14,y}], [{x:right,y}, {x:right+14,y}],
        [{x,y:box.top}, {x,y:box.top-14}], [{x,y:bottom}, {x,y:bottom+14}]
      ];
    };
    const xs = [...new Set(boxes.flatMap(b => [b.left-18, b.left+b.width+18]))];
    const ys = [...new Set(boxes.flatMap(b => [b.top-20, b.top+b.height+20]))];
    let best = null, bestCost = Infinity;
    function consider(raw) {
      const points = raw.filter((p, i) => !i || p.x!==raw[i-1].x || p.y!==raw[i-1].y);
      let cost = 0;
      for (let i=1; i<points.length; i++) {
        const a = points[i-1], b = points[i];
        if (a.x!==b.x && a.y!==b.y) return;
        cost += Math.abs(a.x-b.x) + Math.abs(a.y-b.y);
        if (i>1 && (points[i-2].x===a.x)!==(a.x===b.x)) cost += 12;
        for (const box of boxes) {
          if ((i===1 && box===from) || (i===points.length-1 && box===to)) continue;
          const left=box.left-4, right=box.left+box.width+4, top=box.top-4, bottom=box.top+box.height+4;
          const hit = a.x===b.x
            ? a.x>left && a.x<right && Math.max(a.y,b.y)>top && Math.min(a.y,b.y)<bottom
            : a.y>top && a.y<bottom && Math.max(a.x,b.x)>left && Math.min(a.x,b.x)<right;
          if (hit) return;
        }
      }
      if (cost < bestCost) { best = points; bestCost = cost; }
    }
    for (const [start, exit] of ports(from)) for (const [end, entry] of ports(to)) {
      consider([start, exit, entry, end]);
      consider([start, exit, {x:exit.x,y:entry.y}, entry, end]);
      consider([start, exit, {x:entry.x,y:exit.y}, entry, end]);
      // Free rails between/outside rows and columns avoid implying a visit to another card.
      for (const x of xs) consider([start, exit, {x,y:exit.y}, {x,y:entry.y}, entry, end]);
      for (const y of ys) consider([start, exit, {x:exit.x,y}, {x:entry.x,y}, entry, end]);
    }
    return best || [];
  }
  function routeEdges(boxes, edges) {
    if (!edges.length) return [];
    const byId = new Map(boxes.map(box => [box.id, box]));
    const clearance = 12, stub = 14, pitch = 12;
    const center = box => ({x:box.left + box.width/2, y:box.top + box.height/2});
    const preferredSide = (box, other) => {
      const a = center(box), b = center(other), dx = b.x-a.x, dy = b.y-a.y;
      return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "right" : "left") : (dy >= 0 ? "bottom" : "top");
    };
    const slots = new Map(boxes.map(box => {
      const values = [];
      for (let x=box.left+pitch; x<=box.left+box.width-pitch; x+=pitch) {
        values.push({side:"top", x, y:box.top, along:x-box.left}, {side:"bottom", x, y:box.top+box.height, along:x-box.left});
      }
      for (let y=box.top+pitch; y<=box.top+box.height-pitch; y+=pitch) {
        values.push({side:"left", x:box.left, y, along:y-box.top}, {side:"right", x:box.left+box.width, y, along:y-box.top});
      }
      return [box.id, values];
    }));
    const endpointEvents = [];
    edges.forEach((edge, index) => {
      const from=byId.get(edge.from), to=byId.get(edge.to);
      if (!from || !to) throw new Error(`Unknown route endpoint: ${edge.from} → ${edge.to}`);
      const fromSide=preferredSide(from,to), toSide=preferredSide(to,from), fc=center(from), tc=center(to);
      endpointEvents.push({index,end:"from",node:from,other:to,side:fromSide,ideal:fromSide==="left"||fromSide==="right"?tc.y-from.top:tc.x-from.left});
      endpointEvents.push({index,end:"to",node:to,other:from,side:toSide,ideal:toSide==="left"||toSide==="right"?fc.y-to.top:fc.x-to.left});
    });
    endpointEvents.sort((a,b) => slots.get(a.node.id).filter(p=>p.side===a.side).length - slots.get(b.node.id).filter(p=>p.side===b.side).length || a.index-b.index || (a.end===b.end?0:a.end==="from"?-1:1));
    const assigned = new Map(), occupied = new Map(boxes.map(box => [box.id, new Set()]));
    for (const event of endpointEvents) {
      const options=slots.get(event.node.id).filter(port=>!occupied.get(event.node.id).has(port));
      options.sort((a,b) => {
        const score=port => (port.side===event.side?0:(port.side===(event.side==="left"?"right":event.side==="right"?"left":event.side==="top"?"bottom":"top")?2:1))*1000 + Math.abs(port.along-event.ideal);
        return score(a)-score(b);
      });
      const port=options[0];
      if (!port) throw new Error(`No free connector port on ${event.node.id}`);
      occupied.get(event.node.id).add(port);
      const vector={left:[-1,0],right:[1,0],top:[0,-1],bottom:[0,1]}[port.side];
      assigned.set(`${event.index}:${event.end}`, {point:{x:port.x,y:port.y}, outside:{x:port.x+vector[0]*stub,y:port.y+vector[1]*stub}});
    }
    const xs=new Set(), ys=new Set();
    const addPoint=point => { xs.add(point.x); ys.add(point.y); };
    for (const box of boxes) {
      xs.add(box.left-clearance); xs.add(box.left+box.width+clearance);
      ys.add(box.top-clearance); ys.add(box.top+box.height+clearance);
      for (const offset of [24,36,48]) {
        xs.add(box.left-offset); xs.add(box.left+box.width+offset);
        ys.add(box.top-offset); ys.add(box.top+box.height+offset);
      }
    }
    for (const port of assigned.values()) { addPoint(port.point); addPoint(port.outside); }
    xs.add(Math.min(...boxes.map(box=>box.left))-16); xs.add(Math.max(...boxes.map(box=>box.left+box.width))+16);
    ys.add(Math.min(...boxes.map(box=>box.top))-16); ys.add(Math.max(...boxes.map(box=>box.top+box.height))+16);
    const xValues=[...xs].sort((a,b)=>a-b), yValues=[...ys].sort((a,b)=>a-b);
    const xIndex=new Map(xValues.map((x,i)=>[x,i])), yIndex=new Map(yValues.map((y,i)=>[y,i]));
    const obstacleHit=(a,b) => boxes.some(box => {
      const left=box.left-clearance, right=box.left+box.width+clearance, top=box.top-clearance, bottom=box.top+box.height+clearance;
      return a.x===b.x
        ? a.x>left && a.x<right && Math.max(a.y,b.y)>top && Math.min(a.y,b.y)<bottom
        : a.y>top && a.y<bottom && Math.max(a.x,b.x)>left && Math.min(a.x,b.x)<right;
    });
    const pathSegments=points => points.slice(1).map((b,i) => {
      const a=points[i];
      return a.x===b.x ? {axis:"v",fixed:a.x,lo:Math.min(a.y,b.y),hi:Math.max(a.y,b.y),a,b} : {axis:"h",fixed:a.y,lo:Math.min(a.x,b.x),hi:Math.max(a.x,b.x),a,b};
    });
    const interactionCost=(a,b,previousAxis,nextAxis,target,routeIndex,startClearance,used) => {
      const horizontal=a.y===b.y, axis=horizontal?"h":"v", lo=horizontal?Math.min(a.x,b.x):Math.min(a.y,b.y), hi=horizontal?Math.max(a.x,b.x):Math.max(a.y,b.y), fixed=horizontal?a.y:a.x;
      let cost=0;
      const intersections=new Map();
      for (const route of used) {
        if(route.index===routeIndex) continue;
        for (const segment of route) {
        if (segment.axis===axis && segment.fixed===fixed) {
          if (Math.min(hi,segment.hi)-Math.max(lo,segment.lo)>0) return Infinity;
          continue;
        }
        if (segment.axis===axis) {
          if (Math.abs(segment.fixed-fixed)<10 && Math.min(hi,segment.hi)>Math.max(lo,segment.lo)) return Infinity;
          continue;
        }
        const x=horizontal?segment.fixed:fixed, y=horizontal?fixed:segment.fixed;
        const insideCandidate=horizontal ? x>=lo && x<=hi : y>=lo && y<=hi;
        const insideExisting=horizontal ? y>=segment.lo && y<=segment.hi : x>=segment.lo && x<=segment.hi;
        if (!insideCandidate || !insideExisting) continue;
        const key=`${route.index}:${x}:${y}`;
        const existingEnd=(x===segment.a.x&&y===segment.a.y)||(x===segment.b.x&&y===segment.b.y);
        const nearBend=Math.min(Math.abs(x-segment.a.x)+Math.abs(y-segment.a.y),Math.abs(x-segment.b.x)+Math.abs(y-segment.b.y))<=5;
        const atStart=x===a.x&&y===a.y, atEnd=x===b.x&&y===b.y;
        const interiorCandidate=horizontal ? x>lo&&x<hi : y>lo&&y<hi;
        const straightThrough=atStart&&previousAxis===axis&&nextAxis===axis&&startClearance>5;
        const proper=(interiorCandidate || straightThrough)&&!existingEnd&&!nearBend&&!segment.port;
        if(atEnd&&!target) continue;
        intersections.set(key, Math.max(intersections.get(key)||0,proper?250:14000));
        }
      }
      for (const value of intersections.values()) cost+=value;
      return cost;
    };
    class Heap {
      constructor(){this.items=[];}
      push(item){let i=this.items.length;this.items.push(item);while(i){const p=(i-1)>>1;if(this.items[p].f<=item.f)break;this.items[i]=this.items[p];i=p;this.items[i]=item;}}
      pop(){const first=this.items[0],last=this.items.pop();if(this.items.length){let i=0;this.items[0]=last;while(true){let c=i*2+1;if(c>=this.items.length)break;if(c+1<this.items.length&&this.items[c+1].f<this.items[c].f)c++;if(this.items[i].f<=this.items[c].f)break;[this.items[i],this.items[c]]=[this.items[c],this.items[i]];i=c;}}return first;}
    }
    const plan=new Array(edges.length), order=edges.map((edge,index)=>({edge,index}));
    order.sort((a,b) => {
      const ac=center(byId.get(a.edge.from)), at=center(byId.get(a.edge.to)), bc=center(byId.get(b.edge.from)), bt=center(byId.get(b.edge.to));
      return Math.abs(bt.x-bc.x)+Math.abs(bt.y-bc.y)-Math.abs(at.x-ac.x)-Math.abs(at.y-ac.y) || a.index-b.index;
    });
    const used=edges.map((edge,index) => {
      const from=assigned.get(`${index}:from`), to=assigned.get(`${index}:to`), reserved=pathSegments([from.point,from.outside]).concat(pathSegments([to.outside,to.point]));
      reserved.index=index;
      for(const segment of reserved) segment.port=true;
      return reserved;
    });
    for (const {edge,index} of order) {
      const start=assigned.get(`${index}:from`), end=assigned.get(`${index}:to`), sx=xIndex.get(start.outside.x), sy=yIndex.get(start.outside.y), ex=xIndex.get(end.outside.x), ey=yIndex.get(end.outside.y);
      const width=yValues.length, count=xValues.length*width*4, distance=new Float64Array(count), previous=new Int32Array(count); distance.fill(Infinity); previous.fill(-1);
      const encode=(x,y,d)=>((x*width+y)*4+d), startState=encode(sx,sy,0), heap=new Heap(); distance[startState]=0;
      const heuristic=(x,y)=>Math.abs(xValues[x]-end.outside.x)+Math.abs(yValues[y]-end.outside.y);
      const startClearance=state=>{
        let current=state, axis=state%4, travelled=0;
        while(previous[current]>=0){
          const before=previous[current], cell=Math.floor(current/4), beforeCell=Math.floor(before/4), x=Math.floor(cell/width), y=cell%width, px=Math.floor(beforeCell/width), py=beforeCell%width;
          travelled+=Math.abs(xValues[x]-xValues[px])+Math.abs(yValues[y]-yValues[py]);
          const beforeAxis=before%4;
          if(!beforeAxis||beforeAxis!==axis) return travelled;
          current=before; axis=beforeAxis;
        }
        return travelled;
      };
      heap.push({state:startState,g:0,f:heuristic(sx,sy)});
      let goal=-1;
      while(heap.items.length){
        const current=heap.pop(), cell=Math.floor(current.state/4), direction=current.state%4, x=Math.floor(cell/width), y=cell%width;
        if(current.g!==distance[current.state]) continue;
        if(x===ex&&y===ey){goal=current.state;break;}
        for(const [nx,ny,nextDirection] of [[x+1,y,1],[x-1,y,1],[x,y+1,2],[x,y-1,2]]){
          if(nx<0||nx>=xValues.length||ny<0||ny>=yValues.length) continue;
          const a={x:xValues[x],y:yValues[y]}, b={x:xValues[nx],y:yValues[ny]};
          if(obstacleHit(a,b)) continue;
          const extra=interactionCost(a,b,direction===1?"h":direction===2?"v":null,nextDirection===1?"h":"v",nx===ex&&ny===ey,index,startClearance(current.state),used);
          if(!Number.isFinite(extra)) continue;
          const turn=direction&&direction!==nextDirection?18:0, next=encode(nx,ny,nextDirection), g=current.g+Math.abs(a.x-b.x)+Math.abs(a.y-b.y)+turn+extra;
          if(g>=distance[next]) continue;
          distance[next]=g; previous[next]=current.state; heap.push({state:next,g,f:g+heuristic(nx,ny)});
        }
      }
      if(goal<0) throw new Error(`No collision-free route for ${edge.from} → ${edge.to}`);
      const path=[];
      for(let state=goal;state>=0;state=previous[state]){const cell=Math.floor(state/4),x=Math.floor(cell/width),y=cell%width;path.push({x:xValues[x],y:yValues[y]});if(state===startState)break;}
      path.reverse();
      const points=[start.point,...path,end.point], compact=[];
      for(const point of points){
        const last=compact[compact.length-1];
        if(last&&last.x===point.x&&last.y===point.y) continue;
        while(compact.length>=2){const a=compact[compact.length-2],b=compact[compact.length-1];if((a.x===b.x&&b.x===point.x)||(a.y===b.y&&b.y===point.y))compact.pop();else break;}
        compact.push(point);
      }
      plan[index]={edge,points:compact};
      const route=pathSegments(compact); route.index=index; used.push(route);
    }
    return plan;
  }
  function pathWithBridges(points, previousRoutes) {
    // Round bends as well as overpasses: a crossing at a bend must not look like a junction.
    const towards = (a, b, distance) => {
      const length = Math.abs(b.x-a.x)+Math.abs(b.y-a.y);
      const fraction = Math.min(distance, length/2)/length;
      return {x:a.x+(b.x-a.x)*fraction, y:a.y+(b.y-a.y)*fraction};
    };
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const corner = points[i];
      const a = i===1 ? points[i-1] : towards(points[i-1], corner, 6);
      const b = i===points.length-1 ? corner : towards(corner, points[i-1], 6);
      const horizontal = a.y === b.y;
      const start = horizontal ? a.x : a.y, end = horizontal ? b.x : b.y;
      const direction = Math.sign(end - start), crossings = [];
      for (const route of previousRoutes) for (let j = 1; j < route.points.length; j++) {
        const c = route.points[j-1], e = route.points[j];
        if (horizontal === (c.y === e.y)) continue;
        const position = horizontal ? c.x : c.y, across = horizontal ? a.y : a.x;
        const otherStart = horizontal ? c.y : c.x, otherEnd = horizontal ? e.y : e.x;
        if (position > Math.min(start,end)+1 && position < Math.max(start,end)-1 && across >= Math.min(otherStart,otherEnd) && across <= Math.max(otherStart,otherEnd)) crossings.push(position);
      }
      let previous = -Infinity;
      for (const position of [...new Set(crossings)].sort((x,y) => direction*(x-y))) {
        const radius = Math.min(5, Math.abs(position-start)-.5, Math.abs(end-position)-.5);
        if (Math.abs(position-previous) < radius*2) continue;
        if (horizontal) d += ` L ${position-direction*radius} ${a.y} Q ${position} ${a.y-radius*2} ${position+direction*radius} ${a.y}`;
        else d += ` L ${a.x} ${position-direction*radius} Q ${a.x+radius*2} ${position} ${a.x} ${position+direction*radius}`;
        previous = position;
      }
      d += ` L ${b.x} ${b.y}`;
      if (i<points.length-1) {
        const next = towards(corner, points[i+1], 6);
        d += ` Q ${corner.x} ${corner.y} ${next.x} ${next.y}`;
      }
    }
    return d;
  }
  class Camera {
    constructor(viewport, world, toolbar) {
      this.viewport = viewport; this.world = world; this.toolbar = toolbar;
      this.view = { x: 0, y: 0, scale: 1 }; this.fitted = true; this.drag = null; this.suppressClick = false;
      toolbar.addEventListener("click", event => {
        const action = event.target.closest("[data-camera]")?.dataset.camera;
        if (action === "fit") this.fit();
        if (action === "in") this.zoom(this.view.scale * 1.25);
        if (action === "out") this.zoom(this.view.scale / 1.25);
        if (action === "actual") this.zoom(1);
      });
      viewport.addEventListener("wheel", event => {
        event.preventDefault();
        const rect = viewport.getBoundingClientRect();
        if (event.ctrlKey || event.metaKey) this.zoom(this.view.scale * Math.exp(-event.deltaY * .006), {x:event.clientX - rect.left, y:event.clientY - rect.top});
        else {
          const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
          this.pan(-(event.shiftKey ? event.deltaY : event.deltaX) * unit, -(event.shiftKey ? event.deltaX : event.deltaY) * unit);
        }
      }, {passive:false});
      viewport.addEventListener("pointerdown", event => {
        if (event.button !== 0 || !event.isPrimary) return;
        this.suppressClick = false;
        this.drag = {id:event.pointerId, startX:event.clientX, startY:event.clientY, x:event.clientX, y:event.clientY, moved:false};
      });
      viewport.addEventListener("pointermove", event => {
        const drag = this.drag;
        if (!drag || drag.id !== event.pointerId) return;
        if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5) return;
        if (!drag.moved) { viewport.setPointerCapture(event.pointerId); viewport.classList.add("is-dragging"); }
        drag.moved = true;
        this.pan(event.clientX - drag.x, event.clientY - drag.y);
        drag.x = event.clientX; drag.y = event.clientY;
      });
      const endDrag = event => {
        if (!this.drag || this.drag.id !== event.pointerId) return;
        this.suppressClick = this.drag.moved;
        this.drag = null; viewport.classList.remove("is-dragging");
        if (viewport.hasPointerCapture(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
      };
      viewport.addEventListener("pointerup", endDrag);
      viewport.addEventListener("pointercancel", endDrag);
      viewport.addEventListener("click", event => {
        if (this.suppressClick) { this.suppressClick = false; event.preventDefault(); event.stopImmediatePropagation(); }
      }, true);
      viewport.addEventListener("keydown", event => {
        if (event.target !== viewport) return;
        const directions = {ArrowLeft:[60,0], ArrowRight:[-60,0], ArrowUp:[0,60], ArrowDown:[0,-60]};
        if (directions[event.key]) { event.preventDefault(); this.pan(...directions[event.key]); }
        else if (["+", "=", "-", "0", "Home"].includes(event.key)) {
          event.preventDefault();
          if (event.key === "Home") this.fit();
          else this.zoom(event.key === "0" ? 1 : this.view.scale * (event.key === "-" ? .8 : 1.25));
        }
      });
      viewport.addEventListener("focusin", event => {
        if (event.target.matches(".stage-button, .overview-card")) this.reveal(event.target);
      });
      this.observer = new ResizeObserver(() => this.refresh());
      this.observer.observe(viewport); this.observer.observe(world);
    }
    center() { return {x:this.viewport.clientWidth / 2, y:this.viewport.clientHeight / 2}; }
    apply() {
      const {x, y, scale} = this.view;
      this.world.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
      this.world.style.setProperty("--edge-scale", String(1 / scale));
      const value = this.toolbar.querySelector("[data-camera-scale]");
      if (value) value.textContent = `${Math.round(scale * 100)}%`;
    }
    fit() {
      if (!this.viewport.clientWidth || !this.viewport.clientHeight) return;
      this.fitted = true;
      this.view = fitView(this.viewport.clientWidth, this.viewport.clientHeight, this.world.offsetWidth, this.world.offsetHeight);
      this.apply();
    }
    refresh({fit = false} = {}) { if (fit || this.fitted) this.fit(); else this.apply(); }
    zoom(scale, point = this.center()) { this.fitted = false; this.view = zoomAt(this.view, scale, point); this.apply(); }
    pan(dx, dy) { this.fitted = false; this.view.x += dx; this.view.y += dy; this.apply(); }
    reveal(element) {
      const a = element.getBoundingClientRect(), b = this.viewport.getBoundingClientRect();
      const dx = a.left < b.left + 12 ? b.left + 12 - a.left : a.right > b.right - 12 ? b.right - 12 - a.right : 0;
      const dy = a.top < b.top + 12 ? b.top + 12 - a.top : a.bottom > b.bottom - 12 ? b.bottom - 12 - a.bottom : 0;
      if (dx || dy) this.pan(dx, dy);
    }
  }
  const api = {fitView, zoomAt, layoutNodes, projectGeneratorGraph, routeGeneratorEdges, routeEdge, routeEdges, pathWithBridges, Camera};
  if (typeof module !== "undefined") module.exports = api;
  if (typeof window !== "undefined") window.SkillCanvas = api;
})();
