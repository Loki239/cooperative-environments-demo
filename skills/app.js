(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const NS = "http://www.w3.org/2000/svg";
  const state = { data: null, sources: new Map(), route: null, selectedSource: null, request: 0, inspectorOpen: false, graphKey: null };
  let overviewCamera, processCamera;
  const projectSkillSources = ["generate-environment-skill", "generate-environment-procedure", "generate-environment-subject-checks", "generate-environment-installation"];
  const sourceNames = {
    "generate-environment-skill": "Skill",
    "generate-environment-procedure": "Full procedure",
    "generate-environment-subject-checks": "Subject checks",
    "generate-environment-installation": "Runtime setup",
    "mikhail-repair-instruction": "Repair instruction template",
    "enrich-skill": "Card enrichment skill",
    "enrich-critic-template": "Critic template",
    "enrich-editor-template": "Editor template",
    "enrich-card-contract": "Shared input contract",
    "pump-source-card": "Original pump card",
    "pump-constraints": "Saved example constraints",
    "pump-critic-request": "Sent critic request · pump",
    "pump-critic-result": "Critic response · pump",
    "pump-editor-request": "Sent editor request · pump",
    "pump-enriched-card": "Enriched card · pump",
    "pump-change-log": "Changes · pump",
    "pump-checks": "Saved example checks",
    "mode1-base-system": "Mode 1 · base world · system instruction",
    "mode1-base-table-rows": "Mode 1 · base world · table instruction",
    "mode1-base-reward": "Mode 1 · base world · reward instruction",
    "mode1-concept-system": "Mode 1 · system instruction",
    "mode1-concept-instruction": "Mode 1 · concept · fixed instruction",
    "mode1-contract-instruction": "Mode 1 · contract · fixed instruction",
    "mode1-executable-instruction": "Mode 1 · rules · fixed instruction",
    "mode2-source-fixed-instructions": "Mode 2 · source world · fixed instructions",
    "mode2-allocation-instructions": "Mode 2 · roles and access · fixed instructions",
    "variants-skill": "Procedural variants skill",
    "gif-skill": "GIF visualization skill",
    "gif-wide-template": "Wide replay template",
    "gif-starter-visualize": "Starter · visualize-environment",
    "gif-starter-player": "Starter · episode-player",
    "gif-starter-design": "Starter · visualization-design"
  };

  function setStatus(message) { $("#app-status").textContent = message || ""; }
  function modelFor(node) {
    const models = state.data.models;
    if (node.modelId) return models.find((item) => item.id === node.modelId) || models.find((item) => item.id === "unspecified");
    if (node.kind === "cpu") return models.find((item) => item.id === "cpu");
    if (node.kind === "model" || /model not (?:pinned|specified|fixed)/i.test(node.role || "")) return models.find((item) => item.id === "unspecified");
    return models.find((item) => item.id === "none");
  }
  function text(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = String(value);
    return node;
  }
  function safeText(value) { return value === null || value === undefined ? "" : String(value); }
  function selectedSkill() { return state.route ? state.data.skills.find((item) => item.id === state.route.skill) || null : null; }
  function activeMode(skill) {
    if (!skill.modes || !skill.modes.length) return null;
    return skill.modes.find((mode) => mode.id === state.route.mode) || skill.modes[0];
  }
  function activeGraph(skill) {
    const mode = activeMode(skill);
    return mode || skill;
  }
  function allSources(node) {
    return (node.sources || []).map((id) => state.sources.get(id)).filter(Boolean);
  }
  function routeHash(route) {
    if (!route || !route.skill) return "";
    const params = new URLSearchParams();
    params.set("skill", route.skill === "mikhail" ? "generate-environment" : route.skill);
    if (route.mode) params.set("mode", route.mode);
    if (route.stage) params.set("stage", route.stage);
    if (route.tab) params.set("tab", route.tab);
    if (route.source) params.set("source", route.source);
    return `#${params.toString()}`;
  }
  function navigate(route, options = {}) {
    if (options.focusDetails) state.inspectorOpen = true;
    const next = routeHash(route);
    if (window.location.hash === next) {
      readRoute();
      render();
      if (options.focusDetails) focusDetailsOnNarrow();
      return;
    }
    window.history.pushState(null, "", `${window.location.pathname}${window.location.search}${next}`);
    readRoute();
    render();
    if (options.focusDetails) focusDetailsOnNarrow();
  }
  function focusDetailsOnNarrow() {
    requestAnimationFrame(() => {
      $("#details-panel").focus({ preventScroll: true });
    });
  }
  function readRoute() {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const skillId = params.get("skill") === "generate-environment" ? "mikhail" : params.get("skill");
    const skill = state.data.skills.find((item) => item.id === skillId);
    if (!skill) {
      state.route = null;
      state.selectedSource = null;
      return;
    }
    const mode = skill.modes && skill.modes.some((item) => item.id === params.get("mode")) ? params.get("mode") : (skill.modes ? skill.modes[0].id : null);
    const graph = mode ? skill.modes.find((item) => item.id === mode) : skill;
    const nodes = graph.nodes || [];
    const stage = nodes.some((item) => item.id === params.get("stage")) ? params.get("stage") : (nodes[0] && nodes[0].id);
    let tab = ["description", "prompt", "skill", "flow"].includes(params.get("tab")) ? params.get("tab") : "description";
    const currentNode = nodes.find((item) => item.id === stage);
    if (skill.id !== "mikhail" && tab === "skill") tab = "description";
    if (skill.id === "mikhail" && tab === "prompt" && (currentNode?.kind !== "model" || ["mikhail-local-skill", "mikhail-upstream-skill", "mikhail-skill-sol-five", ...projectSkillSources].includes(params.get("source")))) tab = "skill";
    const sourceIds = tab === "skill" ? projectSkillSources : currentNode ? currentNode.sources || [] : [];
    const source = sourceIds.includes(params.get("source")) ? params.get("source") : sourceIds[0] || null;
    state.route = { skill: skill.id, mode, stage, tab, source };
    state.selectedSource = source;
  }
  function openSkill(id) {
    const skill = state.data.skills.find((item) => item.id === id);
    if (!skill) return;
    const mode = skill.modes && skill.modes.length ? skill.modes[0].id : null;
    const graph = mode ? skill.modes[0] : skill;
    state.inspectorOpen = false;
    navigate({ skill: id, mode, stage: graph.nodes[0] && graph.nodes[0].id, tab: "description" });
  }
  function nodeFor(skill) {
    const graph = activeGraph(skill);
    return graph.nodes.find((item) => item.id === state.route.stage) || graph.nodes[0];
  }

  function renderLegend() {
    const host = $("#model-legend");
    host.replaceChildren();
    for (const model of state.data.models.filter((item) => item.id !== "none")) {
      const chip = text("span", "legend-chip");
      chip.style.setProperty("--model-color", model.color);
      chip.append(text("span", "legend-dot"), text("span", "", model.label));
      host.append(chip);
    }
  }
  function renderOverview() {
    const host = $("#overview-grid");
    const ordered = [...state.data.skills].sort((a, b) => Number(Boolean(b.central)) - Number(Boolean(a.central)));
    host.replaceChildren();
    for (const skill of ordered) {
      const button = text("button", "overview-card", "");
      button.type = "button";
      button.dataset.skill = skill.id;
      button.dataset.position = skill.position || "";
      button.setAttribute("aria-label", `${skill.title}. ${skill.summary} Open workflow.`);
      button.append(text("span", "card-kicker", skill.role));
      button.append(text("h3", "card-title", skill.title));
      if (["enrich", "mikhail"].includes(skill.id)) button.append(text("span", "skill-model", "gpt-6.2-sol"));
      if (skill.status === "not-found") button.append(text("span", "card-status", "Source not confirmed"));
      button.append(text("p", "card-summary", skill.summary));
      button.append(text("span", "card-open", "Open workflow"));
      button.addEventListener("click", () => openSkill(skill.id));
      host.append(button);
    }
    const notes = $("#relationship-notes");
    notes.replaceChildren();
    notes.append(text("p", "", "Enrichment → generator: pass enriched_card.json to a separate run with --card; loading the original card discards the additions."));
    notes.append(text("p", "", "Variants → generator: return only when useful variants are insufficient and a new mechanic or role is needed."));
    drawOverviewEdges();
  }
  function drawOverviewEdges() {
    const svg = $("#overview-edges");
    const canvas = $("#overview-canvas");
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width) return;
    const ratio = canvas.offsetWidth / bounds.width;
    svg.setAttribute("viewBox", `0 0 ${canvas.offsetWidth} ${canvas.offsetHeight}`);
    svg.replaceChildren();
    addArrowheads(svg, "overview");
    const central = $('[data-skill="mikhail"]', canvas);
    const relationships = [
      { from: $('[data-skill="enrich"]', canvas), to: central, type: "normal" },
      { from: $('[data-skill="variants"]', canvas), to: central, type: "conditional" }
    ];
    for (const row of relationships) {
      if (!row.from || !row.to) continue;
      const a = row.from.getBoundingClientRect();
      const b = row.to.getBoundingClientRect();
      const vertical = Math.abs(a.top - b.top) > Math.abs(a.left - b.left);
      const x1 = ((vertical ? a.left + a.width / 2 : a.left > b.left ? a.left : a.right) - bounds.left) * ratio;
      const y1 = ((vertical ? a.top > b.top ? a.top : a.bottom : a.top + a.height / 2) - bounds.top) * ratio;
      const x2 = ((vertical ? b.left + b.width / 2 : a.left > b.left ? b.right : b.left) - bounds.left) * ratio;
      const y2 = ((vertical ? a.top > b.top ? b.bottom : b.top : b.top + b.height / 2) - bounds.top) * ratio;
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", `M ${x1} ${y1} C ${x1 + (x2-x1)*.35} ${y1}, ${x1 + (x2-x1)*.65} ${y2}, ${x2} ${y2}`);
      path.setAttribute("class", `overview-edge ${row.type === "conditional" ? "conditional" : ""}`);
      path.setAttribute("marker-end", `url(#overview-arrow-${row.type})`);
      svg.append(path);
    }
  }
  function renderModeSwitch(skill) {
    const host = $("#mode-switch");
    host.replaceChildren();
    const modes = skill.modes || [];
    host.hidden = modes.length < 2;
    for (const mode of modes) {
      const button = text("button", "mode-button", mode.label);
      button.type = "button";
      button.setAttribute("aria-pressed", String(mode.id === state.route.mode));
      button.addEventListener("click", () => navigate({ ...state.route, mode: mode.id, stage: mode.nodes[0] && mode.nodes[0].id, source: null }));
      host.append(button);
    }
  }
  function renderBudget(skill) {
    const box = $("#budget-note");
    box.replaceChildren();
    if (!skill.budget) { box.hidden = true; return; }
    box.hidden = false;
    const note = document.createElement("span");
    note.append(text("strong", "", `Model: gpt-6.2-sol. Up to ${skill.budget.local} global repairs.`));
    note.append(text("span", "", ` ${skill.budget.explanation}`));
    box.append(note);
    const button = text("button", "", "Open our skill · Sol · 5 repairs");
    button.type = "button";
    button.addEventListener("click", () => {
      navigate({ ...state.route, tab: "skill", source: "generate-environment-skill" }, {focusDetails:true});
    });
    box.append(button);
  }
  function renderProcess() {
    const skill = selectedSkill();
    document.body.classList.toggle("is-process", Boolean(skill));
    document.body.classList.toggle("inspector-closed", !state.inspectorOpen);
    $("#toggle-inspector").setAttribute("aria-expanded", String(state.inspectorOpen));
    $("#overview-view").hidden = Boolean(skill);
    $("#process-view").hidden = !skill;
    if (!skill) { state.graphKey = null; requestAnimationFrame(() => overviewCamera?.refresh()); return; }
    const graph = activeGraph(skill);
    const selected = nodeFor(skill);
    $("#breadcrumb").textContent = `Skills map / ${skill.title}${graph.label ? ` / ${graph.label}` : ""}`;
    $("#process-role").textContent = skill.role;
    $("#process-title").textContent = skill.title;
    $("#process-summary").textContent = skill.detail || skill.summary;
    $("#model-note").textContent = skill.modelNote || "";
    $("#model-note").hidden = !skill.modelNote;
    $("#process-input").textContent = skill.id === "mikhail" && state.route.mode === "mode2" ? "Frozen source world + source contract" : skill.input;
    $("#process-output").textContent = skill.output;
    $("#mode-description").textContent = graph.description || "Select a stage; connections show verified artifacts and conditions.";
    renderModeSwitch(skill);
    renderBudget(skill);
    renderStages(graph, selected);
    renderDetails(skill, graph, selected);
    renderEdgeLegend(graph.edges || []);
    const key = `${skill.id}/${state.route.mode || ""}`;
    const changed = key !== state.graphKey;
    state.graphKey = key;
    requestAnimationFrame(() => { drawProcessEdges(); processCamera?.refresh({fit:changed}); });
  }
  function renderStages(graph, selected) {
    const host = $("#stage-grid");
    host.replaceChildren();
    const layout = SkillCanvas.layoutNodes(graph.nodes || []);
    host.style.gridTemplateColumns = `repeat(${layout.columns}, 230px)`;
    $("#process-canvas").style.width = `${layout.columns * 230 + (layout.columns - 1) * 80 + 128}px`;
    for (const node of graph.nodes || []) {
      const model = modelFor(node);
      const button = text("button", "stage-button", "");
      button.type = "button";
      button.dataset.stageId = node.id;
      button.style.setProperty("--model-color", model.color);
      button.style.setProperty("--model-fill", model.fill);
      button.setAttribute("aria-current", String(node.id === (selected && selected.id)));
      button.setAttribute("aria-label", `${node.title}. ${node.role}. ${node.summary}`);
      const position = layout.positions.get(node.id);
      button.style.gridColumn = String(position.col + 1);
      button.style.gridRow = String(position.row + 1);
      const meta = text("span", "stage-meta", "");
      meta.append(text("span", "", node.role));
      if (node.modelId || node.kind === "model") meta.append(text("span", "", model.label));
      else if (node.kind === "cpu") meta.append(text("span", "", model.label));
      else if (node.role && /model not (?:pinned|specified|fixed)/i.test(node.role)) meta.append(text("span", "", "Model not pinned"));
      else if (node.kind === "agent" || node.kind === "mixed") meta.append(text("span", "", "Semantic review"));
      const highlight = node.promptHighlights?.[0] || node.summary;
      button.append(meta, text("span", "stage-title", node.title), text("span", "stage-summary", highlight));
      button.title = [node.title, ...(node.promptHighlights || [node.summary])].join("\n");
      button.addEventListener("click", () => navigate({ ...state.route, stage: node.id, tab: state.route.tab || "description", source: null }, { focusDetails: true }));
      button.addEventListener("pointerenter", () => traceConnections(node.id));
      button.addEventListener("pointerleave", () => traceConnections(state.inspectorOpen ? state.route.stage : null));
      button.addEventListener("focus", () => traceConnections(node.id));
      button.addEventListener("blur", () => traceConnections(state.inspectorOpen ? state.route.stage : null));
      host.append(button);
    }
  }
  function edgeClass(kind) {
    if (kind === "repair") return "edge-repair";
    if (kind === "conditional") return "edge-conditional";
    if (kind === "waiting") return "edge-waiting";
    if (kind === "success") return "edge-success";
    return "";
  }
  function addArrowheads(svg, prefix) {
    const defs = document.createElementNS(NS, "defs");
    for (const kind of ["normal", "repair", "conditional", "waiting", "success"]) {
      const marker = document.createElementNS(NS, "marker");
      marker.id = `${prefix}-arrow-${kind}`;
      for (const [name, value] of Object.entries({viewBox:"0 0 10 10", markerWidth:"4", markerHeight:"4", refX:"10", refY:"5", orient:"auto", markerUnits:"strokeWidth"})) marker.setAttribute(name, value);
      const tip = document.createElementNS(NS, "path");
      tip.setAttribute("d", "M 0 0 L 10 5 L 0 10 L 2.5 5 z");
      tip.setAttribute("fill", `var(--edge-${kind})`);
      marker.append(tip); defs.append(marker);
    }
    svg.append(defs);
  }
  function traceConnections(stageId) {
    if (state.inspectorOpen) stageId = state.route?.stage;
    const svg = $("#process-edges"), neighbours = new Set([stageId]);
    svg.classList.toggle("is-tracing", Boolean(stageId));
    for (const group of svg.querySelectorAll(".edge-connection")) {
      const connected = group.dataset.from === stageId || group.dataset.to === stageId;
      group.classList.toggle("is-connected", connected);
      if (connected) { neighbours.add(group.dataset.from); neighbours.add(group.dataset.to); }
    }
    for (const node of $("#stage-grid").children) node.classList.toggle("is-unrelated", Boolean(stageId) && !neighbours.has(node.dataset.stageId));
  }
  function drawProcessEdges() {
    const skill = selectedSkill();
    if (!skill) return;
    const graph = activeGraph(skill);
    const canvas = $("#process-canvas");
    const svg = $("#process-edges");
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width) return;
    svg.setAttribute("viewBox", `0 0 ${canvas.offsetWidth} ${canvas.offsetHeight}`);
    svg.replaceChildren();
    addArrowheads(svg, "process");
    const grid = $("#stage-grid");
    const boxes = [...grid.querySelectorAll("[data-stage-id]")].map(item => ({
      id:item.dataset.stageId, left:grid.offsetLeft+item.offsetLeft, top:grid.offsetTop+item.offsetTop,
      width:item.offsetWidth, height:item.offsetHeight
    }));
    const previousRoutes = [];
    for (const route of SkillCanvas.routeEdges(boxes, graph.edges || [])) {
      const {edge, points} = route;
      if (!points.length) continue;
      const d = SkillCanvas.pathWithBridges(points, previousRoutes);
      const group = document.createElementNS(NS, "g");
      group.setAttribute("class", "edge-connection");
      group.dataset.from = edge.from; group.dataset.to = edge.to;
      const halo = document.createElementNS(NS, "path");
      halo.setAttribute("d", d); halo.setAttribute("class", "edge-halo");
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", d);
      path.setAttribute("class", `process-edge ${edgeClass(edge.kind)}`);
      path.setAttribute("marker-end", `url(#process-arrow-${edge.kind || "normal"})`);
      const title = document.createElementNS(NS, "title");
      title.textContent = edge.label;
      path.append(title);
      group.append(halo, path); svg.append(group); previousRoutes.push(route);
    }
    traceConnections(state.inspectorOpen ? state.route.stage : null);
  }
  function renderEdgeLegend(edges) {
    const host = $("#edge-legend");
    host.replaceChildren();
    const kinds = new Set(edges.map((item) => item.kind));
    const rows = [
      ["normal", "Main flow"], ["conditional", "Condition"], ["repair", "Repair return"], ["waiting", "Waiting / UNKNOWN"]
    ];
    for (const [kind, label] of rows) {
      if (!kinds.has(kind)) continue;
      const item = text("span", "edge-key", "");
      item.append(text("span", `edge-line ${kind === "normal" ? "" : kind}`), text("span", "", label));
      host.append(item);
    }
    if (edges.length) host.append(text("span", "edge-reading-hint", "Bridge = crossing without a connection · Select a stage to highlight its links"));
  }
  function tabButton(name, label) {
    const button = $(`.detail-tab[data-tab="${name}"]`);
    button.setAttribute("aria-selected", String(state.route.tab === name));
    button.setAttribute("tabindex", state.route.tab === name ? "0" : "-1");
    return button;
  }
  function renderDetails(skill, graph, node) {
    const panel = $("#detail-content");
    if (!node) {
      $("#detail-role").textContent = "";
      $("#detail-title").textContent = "Select a stage";
      $("#detail-summary").textContent = "";
      panel.replaceChildren(text("p", "source-empty", "This workflow has no stages yet."));
      return;
    }
    const model = modelFor(node);
    $("#detail-role").textContent = `${node.role}${node.modelId ? ` · ${model.label}` : ""}${node.effort ? ` · ${node.effort}` : ""}`;
    $("#detail-title").textContent = node.title;
    $("#detail-summary").textContent = node.summary;
    $(".detail-tab[data-tab='skill']").hidden = skill.id !== "mikhail";
    $(".detail-tab[data-tab='prompt']").hidden = skill.id === "mikhail" && node.kind !== "model";
    for (const name of ["description", "prompt", "skill", "flow"]) tabButton(name, name);
    panel.replaceChildren();
    if (state.route.tab === "skill") renderPromptTab(panel, {...node, sources:projectSkillSources}, false);
    else if (state.route.tab === "prompt") renderPromptTab(panel, node);
    else if (state.route.tab === "flow") renderFlowTab(panel, graph, node);
    else renderDescriptionTab(panel, node);
  }
  function appendList(panel, title, values) {
    const section = text("section", "detail-list", "");
    section.append(text("h4", "", title));
    const list = document.createElement("ul");
    for (const value of values || []) list.append(text("li", "", value));
    section.append(list); panel.append(section);
  }
  function renderDescriptionTab(panel, node) {
    appendList(panel, node.kind === "model" ? "Prompt essentials" : "Key requirements", node.promptHighlights);
    const detail = text("p", "", node.note || node.summary);
    panel.append(detail);
    if (node.context) panel.append(text("p", "detail-callout", `Context: ${node.context}`));
    appendList(panel, "Inputs", node.inputs);
    appendList(panel, "Outputs", node.outputs);
    if (node.promptStatus) panel.append(text("p", "detail-callout warning", node.promptStatus));
    if (!node.sources || !node.sources.length) panel.append(text("p", "source-empty", "No verified prompt or instruction is available for this stage."));
  }
  function statusDescription(source) {
    if (source.translation) return source.translation.note || "English project edition; the original is preserved in the archive.";
    if (source.sourceKind === "project-skill") return "Our maintained project skill: gpt-6.2-sol and five global repairs. The complete English procedure and references are included here.";
    if (source.status === "sent-example") return "A sent request from the saved pump-card example. This is a historical example.";
    if (source.status === "current-unsent") return "Current starter instruction; it has not been sent as a request.";
    if (source.sourceKind === "builder-instruction-excerpt") return "Exact fixed text from the request builder. The full request includes run-specific data; this excerpt is not a saved sent request.";
    if (source.sourceKind === "prompt-template") return "Current project prompt template. It differs from the sent request in the saved example.";
    if (source.sourceKind === "skill-instruction") return "Skill instructions, not a sent model request.";
    const kinds = { "shared-input-contract":"Shared file contract", "example-input":"Saved example input", "prepared-request":"Prepared request", "model-response":"Model response", "verification-summary":"Verification summary", "workflow-template":"Workflow template", "starter-prompt":"Starter instruction" };
    return kinds[source.sourceKind] || source.sourceKind;
  }
  function renderPromptTab(panel, node, showHighlights = true) {
    const highlights = text("details", "prompt-highlights");
    highlights.append(text("summary", "", "Key details of this stage"));
    appendList(highlights, "What to preserve", node.promptHighlights);
    if (showHighlights) panel.append(highlights);
    const sources = allSources(node);
    if (!sources.length) {
      panel.append(text("p", "source-empty", "No separate verified prompt or exact instruction is available for this stage. No prompt has been reconstructed."));
      return;
    }
    const list = text("div", "source-list");
    for (const source of sources) {
      const button = text("button", "source-choice", sourceNames[source.id] || source.id);
      button.type = "button";
      button.setAttribute("aria-pressed", String(source.id === state.selectedSource));
      button.addEventListener("click", () => navigate({ ...state.route, tab: state.route.tab, source: source.id }));
      list.append(button);
    }
    panel.append(list);
    const source = sources.find((item) => item.id === state.selectedSource) || sources[0];
    if (!source) return;
    const requestId = ++state.request;
    const meta = text("div", "source-meta");
    meta.append(text("strong", "", statusDescription(source)));
    meta.append(text("span", "", `Source: ${source.provenance} · ${source.revision}`));
    meta.append(text("span", "", `Source SHA-256: ${source.sourceSha256}`));
    meta.append(text("span", "", `Displayed file SHA-256: ${source.publishedSha256}`));
    if (source.extraction) meta.append(text("span", "", `Excerpt: ${source.extraction}`));
    if (source.redaction) meta.append(text("span", "", source.redaction));
    panel.append(meta);
    const actions = text("div", "source-actions");
    const copy = text("button", "source-action", "Copy text");
    copy.type = "button";
    const download = text("button", "source-action", "Download file");
    download.type = "button";
    actions.append(copy, download); panel.append(actions);
    const block = text("pre", "source-loading", "Loading source text…");
    block.setAttribute("aria-live", "polite");
    panel.append(block);
    const safePath = String(source.path || "");
    if (safePath.startsWith("/") || safePath.split("/").includes("..")) {
      block.className = "source-error"; block.textContent = "Invalid source file path."; return;
    }
    const url = `sources/${safePath.split("/").map(encodeURIComponent).join("/")}`;
    fetch(url, {cache:"no-cache"}).then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.text();
    }).then((content) => {
      if (requestId !== state.request) return;
      block.className = "source-text";
      block.textContent = content;
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(content);
          setStatus("Text copied.");
        } catch (_) {
          const box = document.createElement("textarea");
          box.value = content; box.setAttribute("readonly", "");
          box.style.position = "fixed"; box.style.opacity = "0";
          document.body.append(box); box.select();
          const ok = document.execCommand("copy"); box.remove();
          setStatus(ok ? "Text copied." : "The browser blocked copying. Select the text manually.");
        }
      });
      download.addEventListener("click", () => {
        const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = safePath.split("/").pop() || `${source.id}.txt`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 500);
      });
    }).catch((error) => {
      if (requestId !== state.request) return;
      block.className = "source-error";
      block.textContent = `Could not load the source text (${error.message}). Check the published source file.`;
    });
  }
  function renderFlowTab(panel, graph, node) {
    appendList(panel, "Inputs", node.inputs);
    appendList(panel, "Outputs", node.outputs);
    const title = text("p", "relationship-heading", "Connections for this stage");
    panel.append(title);
    const edges = (graph.edges || []).filter((item) => item.from === node.id || item.to === node.id);
    if (!edges.length) { panel.append(text("p", "source-empty", "No separate connections are recorded for this stage.")); return; }
    const list = text("ul", "transition-list");
    for (const edge of edges) {
      const from = graph.nodes.find((item) => item.id === edge.from)?.title || edge.from;
      const to = graph.nodes.find((item) => item.id === edge.to)?.title || edge.to;
      const item = text("li", `transition-card ${edge.kind || ""}`);
      item.append(text("strong", "", `${from} → ${to}`), text("span", "", edge.label));
      list.append(item);
    }
    panel.append(list);
  }
  function render() {
    if (!state.data) return;
    $("#page-intro").textContent = state.data.intro;
    $("#scope-note").textContent = state.data.scopeNote;
    renderProcess();
    requestAnimationFrame(drawOverviewEdges);
  }
  function bindEvents() {
    function toolbar(id) {
      const host = $(id);
      host.append(text("span", "canvas-hint", "Drag to pan · Ctrl/⌘ + wheel to zoom"));
      for (const [action, label, title] of [["out", "−", "Zoom out"], ["in", "+", "Zoom in"], ["actual", "100%", "Actual size"], ["fit", "Fit", "Fit the full diagram"]]) {
        const button = text("button", "camera-button", label);
        button.type = "button"; button.dataset.camera = action; button.setAttribute("aria-label", title); host.append(button);
        if (action === "out") { const value = text("output", "camera-scale", "100%"); value.dataset.cameraScale = ""; value.setAttribute("aria-label", "Current zoom"); host.append(value); }
      }
      return host;
    }
    overviewCamera = new SkillCanvas.Camera($("#overview-viewport"), $("#overview-canvas"), toolbar("#overview-toolbar"));
    processCamera = new SkillCanvas.Camera($("#process-scroll"), $("#process-canvas"), toolbar("#process-toolbar"));
    const closeInspector = () => {
      state.inspectorOpen = false; render();
      const selected = $(".stage-button[aria-current='true']");
      selected?.focus({preventScroll:true});
    };
    $("#toggle-inspector").addEventListener("click", () => { state.inspectorOpen = !state.inspectorOpen; render(); if (state.inspectorOpen) focusDetailsOnNarrow(); });
    $("#close-inspector").addEventListener("click", closeInspector);
    $("#details-panel").addEventListener("keydown", event => { if (event.key === "Escape") { event.preventDefault(); closeInspector(); } });
    $(".skip-link").addEventListener("click", (event) => {
      event.preventDefault();
      const target = $("#workspace");
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
    });
    $("#back-to-map").addEventListener("click", () => navigate(null));
    for (const button of document.querySelectorAll(".detail-tab")) {
      button.addEventListener("click", () => navigate({ ...state.route, tab: button.dataset.tab, source: null }));
      button.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const tabs = [...document.querySelectorAll(".detail-tab")].filter(tab => !tab.hidden);
        const index = tabs.indexOf(button);
        const next = tabs[(index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
        next.focus(); next.click();
      });
    }
    const restoreRoute = () => { readRoute(); state.inspectorOpen = Boolean(state.route && new URLSearchParams(location.hash.slice(1)).has("stage")); render(); };
    window.addEventListener("popstate", restoreRoute);
    window.addEventListener("hashchange", restoreRoute);
    window.addEventListener("resize", () => { drawOverviewEdges(); drawProcessEdges(); });
    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(() => { drawOverviewEdges(); drawProcessEdges(); });
      observer.observe($("#overview-canvas"));
      observer.observe($("#process-canvas"));
    }
  }
  async function load() {
    try {
      const [dataResponse, manifestResponse] = await Promise.all([fetch("data/skills.json", {cache:"no-cache"}), fetch("sources/manifest.json", {cache:"no-cache"})]);
      if (!dataResponse.ok || !manifestResponse.ok) throw new Error("Static data is unavailable.");
      state.data = await dataResponse.json();
      const manifest = await manifestResponse.json();
      for (const source of manifest.sources || []) state.sources.set(source.id, source);
      bindEvents();
      renderLegend();
      renderOverview();
      readRoute();
      state.inspectorOpen = Boolean(state.route && new URLSearchParams(location.hash.slice(1)).has("stage"));
      render();
    } catch (error) {
      setStatus(`Could not open the map: ${error.message}`);
    }
  }
  load();
})();
