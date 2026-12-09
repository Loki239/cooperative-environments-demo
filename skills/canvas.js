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
    const columns = Math.min(4, Math.max(1, nodes.length));
    const positions = new Map(ordered.map((node, index) => {
      const row = Math.floor(index / columns), column = index % columns;
      return [node.id, {col:row % 2 ? columns - 1 - column : column, row}];
    }));
    return { positions, rows:Math.ceil(nodes.length / columns), columns };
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
  const api = {fitView, zoomAt, layoutNodes, routeEdge, Camera};
  if (typeof module !== "undefined") module.exports = api;
  if (typeof window !== "undefined") window.SkillCanvas = api;
})();
