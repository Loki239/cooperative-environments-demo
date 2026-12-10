(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const NS = "http://www.w3.org/2000/svg";
  const state = { data: null, sources: new Map(), route: null, selectedSource: null, request: 0, inspectorOpen: false, graphKey: null, displayGraph: null };
  let overviewCamera, processCamera;
  const projectSkillSources = ["generate-environment-skill", "generate-environment-procedure", "generate-environment-subject-checks", "generate-environment-installation", "generate-environment-timeout-review", "generate-environment-timeout-critic"];
  const sourceNames = {
    "generate-environment-skill": "Наш скилл",
    "generate-environment-procedure": "Полная процедура",
    "generate-environment-subject-checks": "Предметные проверки",
    "generate-environment-installation": "Настройка движка",
    "generate-environment-timeout-review": "Разбор таймаута CPU",
    "generate-environment-timeout-critic": "Шаблон Astra · таймаут CPU",
    "mikhail-repair-instruction": "Ремонт · шаблон инструкции",
    "enrich-skill": "Инструкция предобработки",
    "enrich-critic-template": "Финальный критик /7 · режим 1",
    "enrich-editor-template": "Шаблон редактора · режим 1",
    "enrich-card-contract": "Контракт карточки · режим 1",
    "enrich-mode2-critic-template": "Финальный критик /7 · режим 2",
    "enrich-mode2-editor-template": "Шаблон редактора · режим 2",
    "enrich-mode2-card-contract": "Контракт карточки · режим 2",
    "enrich-court-card-example": "Итоговая карточка · суд",
    "enrich-court-critic-example": "Реальная оценка 7/7 · суд",
    "enrich-pump-card-example": "Итоговая карточка · ремонт насоса",
    "enrich-pump-critic-example": "Реальная оценка 7/7 · ремонт насоса",
    "pump-source-card": "Исходная карточка насоса",
    "pump-constraints": "Условия сохранённого примера",
    "pump-critic-request": "Отправленный запрос критику · насос",
    "pump-critic-result": "Ответ критика · насос",
    "pump-editor-request": "Отправленный запрос редактору · насос",
    "pump-enriched-card": "Дополненная карточка · насос",
    "pump-change-log": "Список изменений · насос",
    "pump-checks": "Проверки сохранённого примера",
    "mode1-base-system": "Режим 1 · базовый мир · системная инструкция",
    "mode1-base-table-rows": "Режим 1 · базовый мир · табличная схема",
    "mode1-base-reward": "Режим 1 · базовый мир · награда",
    "mode1-concept-system": "Режим 1 · системная инструкция",
    "mode1-concept-instruction": "Режим 1 · идея механики",
    "mode1-contract-instruction": "Режим 1 · интерфейсный контракт",
    "mode1-executable-instruction": "Режим 1 · исполнимые правила",
    "mode2-source-fixed-instructions": "Режим 2 · исходный мир",
    "mode2-allocation-instructions": "Режим 2 · роли и доступ",
    "variants-skill": "Инструкция comm-env-variants",
    "gif-skill": "Инструкция визуализации GIF",
    "gif-wide-template": "Шаблон широкого повтора",
    "gif-starter-visualize": "Стартовая инструкция · visualize-environment",
    "gif-starter-player": "Стартовая инструкция · episode-player",
    "gif-starter-design": "Стартовая инструкция · visualization-design"
  };

  function setStatus(message) { $("#app-status").textContent = message || ""; }
  function modelFor(node) {
    const models = state.data.models;
    if (node.modelId) return models.find((item) => item.id === node.modelId) || models.find((item) => item.id === "unspecified");
    if (node.kind === "cpu") return models.find((item) => item.id === "cpu");
    if (node.kind === "model" || /модель не закреплена/i.test(node.role || "")) return models.find((item) => item.id === "unspecified");
    return models.find((item) => item.id === "none");
  }
  function contextFor(node, graph) {
    return (graph.contexts || []).find(item => item.id === node.contextId) || null;
  }
  function contextLabel(context) {
    const policy = {fresh:"новый контекст", current:"текущий контекст", shared:"тот же исполнитель", independent:"отдельный рецензент", repeat:"новый при каждом вызове"};
    return `${context.code} · ${policy[context.policy]}`;
  }
  function contextColors(context) {
    return context ? context.members || [context] : [];
  }
  function contextSwatches(context) {
    const row = text("span", "context-swatches");
    for (const member of contextColors(context)) {
      const chip = text("span", "context-chip", member.code);
      chip.style.setProperty("--context-color", member.color);
      chip.style.setProperty("--context-fill", member.fill);
      chip.title = member.id;
      row.append(chip);
    }
    if (context.code.endsWith(".n")) row.append(text("span", "", "…"));
    return row;
  }
  function renderContextLegend(graph) {
    const host = $("#context-legend-content");
    host.replaceChildren();
    host.append(text("p", "", "ID и цвета относятся к контекстам выбранной схемы, не к семейству модели и не к журналу запуска. Один контекст сохраняет цвет; новый вызов со свежей историей получает другой. Подготовленные файлы могут передаваться между ними."));
    for (const context of graph.contexts || []) {
      const row = text("div", "context-legend-row");
      row.append(contextSwatches(context), text("span", "", `${context.title} · ${contextLabel(context)}`));
      row.title = context.note;
      host.append(row);
    }
    host.append(text("p", "", "Серые блоки — программные операции, работа с файлами или шаги, для которых контекст не назначен. Многоцветная полоса — повторяемый блок с несколькими новыми контекстами. Подробности — по клику на этап."));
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
    if (route.stage === "repair" && route.phase) params.set("phase", route.phase);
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
    const requestedSource = params.get("source");
    const projectSkillSource = ["mikhail-local-skill", "mikhail-upstream-skill", "mikhail-skill-sol-five", ...projectSkillSources].includes(requestedSource);
    if (skill.id === "mikhail" && tab === "prompt" && (currentNode?.kind !== "model" || (projectSkillSource && !(currentNode?.sources || []).includes(requestedSource)))) tab = "skill";
    const sourceIds = tab === "skill" ? projectSkillSources : currentNode ? currentNode.sources || [] : [];
    const source = sourceIds.includes(params.get("source")) ? params.get("source") : sourceIds[0] || null;
    const phase = skill.id === "mikhail" && stage === "repair" && SkillCanvas.projectGeneratorGraph(graph).nodes.some(node => node.canonicalId === "repair" && node.repairTarget === params.get("phase")) ? params.get("phase") : null;
    state.route = { skill: skill.id, mode, stage, tab, source, phase };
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
    host.append(text("span", "legend-chip", "Внутри схем: цвет = контекст"), text("span", "legend-chip", "Sol / Astra = модель"));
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
      button.setAttribute("aria-label", `${skill.title}. ${skill.summary} Открыть маршрут.`);
      button.append(text("span", "card-kicker", skill.role));
      button.append(text("h3", "card-title", skill.title));
      if (skill.id === "enrich") {
        const calls = (skill.nodes || []).filter(node => node.kind === "model");
        const labels = [...new Set(calls.map(node => modelFor(node).label))];
        const badge = text("span", "skill-model", `${labels.join(" · ")} · ${calls.length} вызова`);
        button.append(badge);
      }
      if (skill.id === "mikhail") button.append(text("span", "skill-model", "gpt-6.2-sol · gpt-6.2-astra при таймауте CPU"));
      if (skill.status === "not-found") button.append(text("span", "card-status", "Источник не подтверждён"));
      button.append(text("p", "card-summary", skill.summary));
      button.append(text("span", "card-open", "Открыть процесс"));
      button.addEventListener("click", () => openSkill(skill.id));
      host.append(button);
    }
    const notes = $("#relationship-notes");
    notes.replaceChildren();
    notes.append(text("p", "", "Предобработка → генератор: enriched_card.json передаётся отдельным запуском через --card; загрузка исходной карточки теряет дополнения."));
    notes.append(text("p", "", "Варианты → генератор: условный возврат только если полезных вариантов не хватает и нужна новая механика или роль."));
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
    host.setAttribute("aria-label", skill.id === "enrich" ? "Режим предобработки карточки" : "Режим генератора");
    for (const mode of modes) {
      const button = text("button", "mode-button", mode.label);
      button.type = "button";
      button.setAttribute("aria-pressed", String(mode.id === state.route.mode));
      button.addEventListener("click", () => {
        const stage = skill.id === "enrich" && mode.nodes.some(node => node.id === state.route.stage)
          ? state.route.stage : mode.nodes[0] && mode.nodes[0].id;
        navigate({ ...state.route, mode: mode.id, stage, source: null });
      });
      host.append(button);
    }
  }
  function renderBudget(skill) {
    const box = $("#budget-note");
    box.replaceChildren();
    if (!skill.budget) { box.hidden = true; return; }
    box.hidden = false;
    const note = document.createElement("span");
    note.append(text("strong", "", `До ${skill.budget.local} ремонтов Sol на всю цепочку`));
    note.append(text("span", "", " · Все блоки ремонта используют один общий лимит."));
    box.append(note);
    const button = text("button", "", "Условия скилла");
    button.type = "button";
    button.addEventListener("click", () => {
      navigate({ ...state.route, tab: "skill", source: "generate-environment-skill" }, {focusDetails:true});
    });
    box.append(button);
  }
  function renderModeFocus(graph) {
    const host = $("#mode-focus");
    host.replaceChildren();
    host.hidden = !graph.focus;
    if (!graph.focus) return;
    for (const [label, value] of [["На входе", graph.focus.input], ["Задача редактора", graph.focus.editor], ["На выходе", graph.focus.result]]) {
      const item = text("div", "mode-focus-item");
      item.append(text("strong", "", label), text("span", "", value));
      host.append(item);
    }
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
    const display = skill.id === "mikhail" ? SkillCanvas.projectGeneratorGraph(graph) : graph;
    state.displayGraph = display;
    const localRepair = state.route.stage === "repair" && state.route.phase ? display.nodes.find(node => node.repairTarget === state.route.phase) : null;
    const displaySelected = localRepair ? {...localRepair, context: `Текущий этап: ${graph.nodes.find(node => node.id === localRepair.repairTarget).title}. Этот вызов расходует общий лимит пяти ремонтов. Изменение замороженной базы или контракта требует новой цепочки.`} : selected;
    $("#breadcrumb").textContent = `Карта навыков / ${skill.title}${graph.label ? ` / ${graph.label}` : ""}`;
    $("#process-role").textContent = skill.role;
    $("#process-title").textContent = skill.title;
    $("#process-summary").textContent = skill.id === "mikhail" ? "Sol создаёт и ремонтирует. Astra разбирает только CPU-таймаут своей проверки." : graph.processSummary || skill.detail || skill.summary;
    $("#model-note").textContent = skill.modelNote || "";
    $("#model-note").hidden = !skill.modelNote;
    $("#process-input").textContent = skill.id === "mikhail" && state.route.mode === "mode2" ? "Замороженный исходный мир + source contract" : graph.input || skill.input;
    $("#process-output").textContent = graph.output || skill.output;
    $("#mode-description").textContent = skill.id === "mikhail" ? "Слева направо — этапы. В колонке — создание, проверка и возвраты." : graph.description || "Выберите этап; переходы показывают подтверждённые артефакты и условия.";
    renderModeSwitch(skill);
    renderModeFocus(graph);
    renderContextLegend(graph);
    renderBudget(skill);
    renderStages(display, displaySelected);
    renderDetails(skill, selected.id === "repair" && !localRepair ? graph : display, displaySelected);
    renderEdgeLegend(graph.edges || []);
    const key = `${skill.id}/${state.route.mode || ""}`;
    const changed = key !== state.graphKey;
    state.graphKey = key;
    requestAnimationFrame(() => { drawProcessEdges(); processCamera?.refresh({fit:changed}); });
  }
  function renderStages(graph, selected) {
    const host = $("#stage-grid");
    host.replaceChildren();
    const canvas = $("#process-canvas"), columns = Boolean(graph.generatorDisplay);
    const layout = columns ? graph.layout : SkillCanvas.layoutNodes(graph.nodes || []);
    canvas.classList.toggle("phase-canvas", columns);
    host.style.gridTemplateColumns = columns ? "" : `repeat(${layout.columns}, 230px)`;
    canvas.style.width = `${columns ? layout.width : layout.columns * 230 + (layout.columns - 1) * 80 + 128}px`;
    canvas.style.height = columns ? `${layout.height}px` : "";
    if (columns) for (const [index, header] of layout.headers.entries()) {
      const label = text("div", "phase-heading", `${index + 1}. ${header.label}`);
      Object.assign(label.style, {left:`${header.x}px`, top:`${header.y}px`, width:`${header.width}px`, height:`${header.height}px`});
      host.append(label);
    }
    const compactCopy = {
      "subject-contract":["Предметные требования", ""],
      "base":["Базовый мир", "Карточка → физика мира"],
      "base-check":["Допуск базы", "Код + требования источника"],
      "concept":["Идея механики", "Причины и поздние сведения"],
      "concept-check":["Проверка идеи", "Структура и порядок ветвей"],
      "contract":["Интерфейсный контракт", "Поля, действия и видимость"],
      "contract-check":["Проверка контракта", "Соответствие идее и базе"],
      "executable":["Исполнимые правила", "Выражения поверх контракта"],
      "final-check":["Финальные проверки", "Физика, поведение, команда"],
      "source":["Исходный мир", "Формализовать исходную физику"],
      "source-check":["Допуск исходника", "Код + требования источника"],
      "allocation":["Роли и доступ", "Распределить действия и знания"],
      "allocation-check":["Поиск распределения", "CPU: команда и одиночка"],
      "semantic-review":["Смысловой разбор", "Цель, роли, поздняя информация"],
      "mode1-result":["Готовая среда", "Статусы проверок раздельно"],
      "mode2-result":["Готовая среда", "Исходная физика сохранена"]
    };
    for (const node of graph.nodes || []) {
      const model = modelFor(node);
      const context = contextFor(node, graph);
      const repeated = context?.policy === "repeat";
      const color = context && !repeated ? context.color : "#687580";
      const fill = context && !repeated ? context.fill : "#f2f4f5";
      const button = text("button", "stage-button", "");
      button.type = "button";
      button.dataset.stageId = node.id;
      button.dataset.canonicalId = node.canonicalId || node.id;
      button.style.setProperty("--context-color", color);
      button.style.setProperty("--context-fill", fill);
      if (context) button.dataset.contextId = context.id;
      button.classList.toggle("repeated-context", repeated);
      if (repeated) {
        const colors = contextColors(context);
        button.style.setProperty("--context-stripe", `linear-gradient(to bottom, ${colors.map((item, index) => `${item.color} ${index * 100 / colors.length}% ${(index + 1) * 100 / colors.length}%`).join(", ")})`);
      }
      button.setAttribute("aria-current", String(node.id === (selected && selected.id)));
      button.setAttribute("aria-label", `${node.title}. ${node.role}. ${context ? contextLabel(context) + ". " : ""}${node.summary}`);
      const position = layout.positions.get(node.id);
      if (columns) {
        Object.assign(button.style, {left:`${position.x}px`, top:`${position.y}px`, width:`${position.width}px`, height:`${position.height}px`});
        button.classList.toggle("repair-alias", Boolean(node.canonicalId));
        button.classList.toggle("subject-input", node.id === "subject-contract");
        button.classList.toggle("astra-stage", node.modelId === "gpt-6.2-astra");
      } else {
        button.style.gridColumn = String(position.col + 1);
        button.style.gridRow = String(position.row + 1);
      }
      const meta = text("span", "stage-meta", "");
      if (context) meta.append(text("span", "", `${context.code} · ${node.modelId === "gpt-6.2-sol" ? "Sol" : node.modelId === "gpt-6.2-astra" ? "Astra" : "модель не задана"}`));
      else if (columns) meta.append(text("span", "", node.kind === "cpu" ? "CPU / код" : node.role));
      else meta.append(text("span", "", node.role));
      if (!context && !columns && (node.modelId || node.kind === "model")) meta.append(text("span", "", model.label));
      else if (!columns && node.kind === "cpu") meta.append(text("span", "", model.label));
      else if (!context && !columns && node.role && /модель не закреплена/i.test(node.role)) meta.append(text("span", "", "Модель не закреплена"));
      else if (!context && !columns && (node.kind === "agent" || node.kind === "mixed")) meta.append(text("span", "", "Содержательная проверка"));
      const copy = columns ? node.canonicalId ? ["Ремонт", "По фидбеку"] : node.modelId === "gpt-6.2-astra" ? ["Разбор таймаута", "PASS шага / фидбек"] : compactCopy[node.id] : null;
      const highlight = repeated ? "Каждый раз новый" : context ? contextLabel(context) : copy ? copy[1] : node.promptHighlights?.[0] || node.summary;
      button.append(meta, text("span", "stage-title", copy ? copy[0] : node.title), text("span", "stage-summary", highlight));
      button.title = [node.title, ...(context ? [contextLabel(context), context.note] : []), ...(node.promptHighlights || [node.summary])].join("\n");
      button.addEventListener("click", () => navigate({ ...state.route, stage: node.canonicalId || node.id, phase:node.repairTarget || null, tab: state.route.tab || "description", source: null }, { focusDetails: true }));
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
    if (state.inspectorOpen) stageId = state.route?.stage === "repair" ? (state.route.phase ? `repair-${state.route.phase}` : null) : state.route?.stage;
    const svg = $("#process-edges"), neighbours = new Set([stageId]);
    svg.classList.toggle("is-tracing", Boolean(stageId));
    for (const group of svg.querySelectorAll(".edge-connection")) {
      const connected = group.dataset.from === stageId || group.dataset.to === stageId;
      group.classList.toggle("is-connected", connected);
      if (connected) { neighbours.add(group.dataset.from); neighbours.add(group.dataset.to); }
    }
    for (const node of $("#stage-grid").querySelectorAll("[data-stage-id]")) node.classList.toggle("is-unrelated", Boolean(stageId) && !neighbours.has(node.dataset.stageId));
  }
  function drawProcessEdges() {
    const skill = selectedSkill();
    if (!skill) return;
    const graph = state.displayGraph || activeGraph(skill);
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
    const routes = graph.generatorDisplay ? SkillCanvas.routeGeneratorEdges(graph) : SkillCanvas.routeEdges(boxes, graph.edges || []);
    for (const route of routes) {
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
      ["normal", "Основной переход"], ["conditional", "Условие"], ["repair", "Возврат с ремонтом"], ["waiting", "Ожидание / UNKNOWN"]
    ];
    for (const [kind, label] of rows) {
      if (!kinds.has(kind)) continue;
      const item = text("span", "edge-key", "");
      item.append(text("span", `edge-line ${kind === "normal" ? "" : kind}`), text("span", "", label));
      host.append(item);
    }
    if (edges.length) host.append(text("span", "edge-reading-hint", "Мостик — пересечение без связи · Клик по этапу выделяет его связи"));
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
      $("#detail-title").textContent = "Выберите этап";
      $("#detail-summary").textContent = "";
      panel.replaceChildren(text("p", "source-empty", "У этого маршрута пока нет этапов."));
      return;
    }
    const model = modelFor(node);
    const context = contextFor(node, graph);
    $("#detail-role").textContent = `${context ? context.code + " · " : ""}${node.role}${node.modelId ? ` · ${model.label}` : ""}${node.effort ? ` · ${node.effort}` : ""}`;
    $("#detail-title").textContent = node.title;
    $("#detail-summary").textContent = node.summary;
    $(".detail-tab[data-tab='skill']").hidden = skill.id !== "mikhail";
    $(".detail-tab[data-tab='prompt']").hidden = skill.id === "mikhail" && node.kind !== "model";
    for (const name of ["description", "prompt", "skill", "flow"]) tabButton(name, name);
    panel.replaceChildren();
    if (context) {
      const info = text("section", "context-info");
      info.append(contextSwatches(context), text("strong", "", contextLabel(context)), text("p", "", context.note));
      for (const id of context.sources || []) {
        const source = state.sources.get(id);
        if (!source) continue;
        const link = text("a", "", sourceNames[id] || "Инструкция о контексте");
        link.href = `sources/${source.path}`;
        link.target = "_blank"; link.rel = "noopener";
        info.append(link);
      }
      panel.append(info);
    }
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
    if (node.criteria) renderCriteria(panel, node);
    else appendList(panel, node.kind === "model" ? "Особенности промпта" : "Важные условия шага", node.promptHighlights);
    const detail = text("p", "", node.note || node.summary);
    panel.append(detail);
    if (node.context) panel.append(text("p", "detail-callout", `Контекст: ${node.context}`));
    appendList(panel, "Входы", node.inputs);
    appendList(panel, "Выходы", node.outputs);
    if (node.promptStatus) panel.append(text("p", "detail-callout warning", node.promptStatus));
    if (!node.sources || !node.sources.length) panel.append(text("p", "source-empty", "Подтверждённого промпта или инструкции для этого узла нет."));
  }
  function renderCriteria(panel, node) {
    const section = text("section", "critic-rubric");
    section.append(text("h4", "", "Как складывается оценка /7"));
    section.append(text("p", "rubric-intro", "Каждый пункт даёт 0 или 1 балл. Ноль — за конкретный существенный пробел; критик указывает причину и минимальное уточнение. Откройте пункт, чтобы увидеть условия и пример."));
    if (node.rubricFocus) section.append(text("p", "detail-callout", node.rubricFocus));
    for (const criterion of node.criteria) {
      const item = text("details", "criterion");
      item.dataset.criterionId = criterion.id;
      const summary = text("summary", "");
      summary.append(text("strong", "", `${criterion.id} · ${criterion.title}`), text("span", "criterion-question", criterion.question));
      item.append(summary);
      for (const [label, value, className] of [["1 балл", criterion.pass, "criterion-pass"], ["0 баллов", criterion.fail, "criterion-fail"], ["Пример", criterion.example, "criterion-example"]]) {
        const row = text("p", className);
        row.append(text("strong", "", `${label}. `), document.createTextNode(value));
        item.append(row);
      }
      section.append(item);
    }
    section.append(text("p", "rubric-scope", "Это оценка качества карточки: сложность, длина и число сообщений не приносят баллов. Точные лимиты ходов и чисел не обязательны, если их не требует исходник. Неприменимый аспект нужно объяснить. Даже 7/7 не доказывает разрешимость среды или необходимость общения."));
    panel.append(section);
  }
  function statusDescription(source) {
    if (source.translation) return "Английская редакция для нашего проекта; оригинал сохранён отдельно для сверки.";
    if (source.status === "observed-example") return "Реальный сохранённый пример предобработки: карточка и оценка получены отдельными вызовами Astra. Это текстовая оценка, не проверка среды.";
    if (source.status === "historical-example") return "Исторический пример Astra по шаблонам режима 2. Он получен до введения нумерации режимов; новый запуск для сайта не выполнялся.";
    if (source.sourceKind === "project-skill") return "Наш поддерживаемый скилл: генерация, ремонт и обычный смысловой разбор на gpt-6.2-sol; gpt-6.2-astra только после фактического таймаута CPU. Пять ремонтов общие на всю цепочку. Скилл и процедуры — на английском.";
    if (source.status === "sent-example") return "Отправленный запрос из сохранённого примера обработки карточки насоса; это исторический пример.";
    if (source.status === "current-unsent") return "Актуальная стартовая инструкция; это не отправленный запрос.";
    if (source.sourceKind === "builder-instruction-excerpt") return "Точный фиксированный фрагмент сборщика запроса. Полный запрос собирается с данными запуска; этот текст не является сохранённым отправленным запросом.";
    if (source.id === "generate-environment-timeout-critic") return "Точный шаблон Astra. Полный запрос дополняется кандидатом, требованиями и CPU-отчётом; это не сохранённый отправленный запрос.";
    if (source.sourceKind === "prompt-template" && source.id.startsWith("enrich-")) return "Точный шаблон выбранного режима предобработки. Перед отправкой в нём заполняются пути к файлам; это не ответ модели.";
    if (source.sourceKind === "prompt-template") return "Точный текущий шаблон из локальной инструкции. Он отличается от отправленного запроса сохранённого примера.";
    if (source.sourceKind === "skill-instruction") return "Точная инструкция скилла; это не отправленный запрос модели.";
    const kinds = { "shared-input-contract":"Общий файловый контракт", "example-input":"Вход сохранённого примера", "prepared-request":"Подготовленный запрос", "model-response":"Ответ модели", "verification-summary":"Сводка проверок", "workflow-template":"Шаблон процесса", "starter-prompt":"Стартовая инструкция" };
    return kinds[source.sourceKind] || source.sourceKind;
  }
  function renderPromptTab(panel, node, showHighlights = true) {
    const highlights = text("details", "prompt-highlights");
    highlights.append(text("summary", "", "Важные особенности этого шага"));
    if (node.criteria) renderCriteria(highlights, node);
    else appendList(highlights, "Что важно сохранить", node.promptHighlights);
    if (showHighlights) panel.append(highlights);
    const sources = allSources(node);
    if (!sources.length) {
      panel.append(text("p", "source-empty", "В доступных источниках нет отдельного подтверждённого промпта или точной инструкции для этого узла. Здесь ничего не реконструировано."));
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
    meta.append(text("span", "", `Источник: ${source.provenance.replace(/^Project skill: /, "Наш скилл: ").replace(/^Project runtime: /, "Движок проекта: ").replace(/^Project map: /, "Карта проекта: ")} · ${source.revision.replace("Project runtime: English instructions and five global repairs", "английские инструкции, пять общих ремонтов").replace("English project edition, 2026-12-09", "английская редакция проекта от 09.12.2026")}`));
    meta.append(text("span", "", `SHA-256 источника: ${source.sourceSha256}`));
    meta.append(text("span", "", `SHA-256 показанного файла: ${source.publishedSha256}`));
    if (source.extraction) {
      const location = source.extraction.match(/^[\w.-]+\.py:\d+(?:-\d+)?/);
      const note = source.sourceKind === "starter-prompt" ? "Поле default_prompt из инструкции запуска; это не отправленный запрос." : "Фиксированные инструкции сборщика; данные конкретного запуска добавляются отдельно.";
      meta.append(text("span", "", `${location ? location[0] + ": " : ""}${note}`));
    }
    if (source.redaction) meta.append(text("span", "", "В публичной копии локальные пути заменены обозначениями; хеши исходника и показанного файла указаны отдельно."));
    panel.append(meta);
    const actions = text("div", "source-actions");
    const copy = text("button", "source-action", "Скопировать текст");
    copy.type = "button";
    const download = text("button", "source-action", "Скачать файл");
    download.type = "button";
    actions.append(copy, download); panel.append(actions);
    const block = text("pre", "source-loading", "Загружаем исходный текст…");
    block.setAttribute("aria-live", "polite");
    block.setAttribute("lang", "en");
    panel.append(block);
    const safePath = String(source.path || "");
    if (safePath.startsWith("/") || safePath.split("/").includes("..")) {
      block.className = "source-error"; block.textContent = "Путь к файлу исходника некорректен."; return;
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
          setStatus("Текст скопирован.");
        } catch (_) {
          const box = document.createElement("textarea");
          box.value = content; box.setAttribute("readonly", "");
          box.style.position = "fixed"; box.style.opacity = "0";
          document.body.append(box); box.select();
          const ok = document.execCommand("copy"); box.remove();
          setStatus(ok ? "Текст скопирован." : "Браузер не разрешил копирование. Выделите текст вручную.");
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
      block.textContent = `Не удалось загрузить исходный текст (${error.message}). Проверьте опубликованный файл по пути из источника.`;
    });
  }
  function renderFlowTab(panel, graph, node) {
    appendList(panel, "Входы", node.inputs);
    appendList(panel, "Выходы", node.outputs);
    const title = text("p", "relationship-heading", "Переходы от этого этапа");
    panel.append(title);
    const edges = (graph.edges || []).filter((item) => item.from === node.id || item.to === node.id);
    if (!edges.length) { panel.append(text("p", "source-empty", "Отдельных переходов в подтверждённой схеме нет.")); return; }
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
      host.append(text("span", "canvas-hint", "Перетаскивайте · Ctrl/⌘ + колесо — масштаб"));
      for (const [action, label, title] of [["out", "−", "Уменьшить масштаб"], ["in", "+", "Увеличить масштаб"], ["actual", "100%", "Масштаб 100%"], ["fit", "Вместить", "Вместить всю схему"]]) {
        const button = text("button", "camera-button", label);
        button.type = "button"; button.dataset.camera = action; button.setAttribute("aria-label", title); host.append(button);
        if (action === "out") { const value = text("output", "camera-scale", "100%"); value.dataset.cameraScale = ""; value.setAttribute("aria-label", "Текущий масштаб"); host.append(value); }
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
      if (!dataResponse.ok || !manifestResponse.ok) throw new Error("Статические данные недоступны.");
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
      setStatus(`Не удалось открыть карту: ${error.message}`);
    }
  }
  load();
})();
