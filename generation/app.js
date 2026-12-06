(() => {
  "use strict";

  const tabs = ["description", "prompt", "example"];
  const tabLabels = { description: "Описание", prompt: "Промпт", example: "Реальный пример" };
  const nodesById = new Map();
  const rolesById = new Map();
  const modelsById = new Map();
  const artifactCache = new Map();
  let pipeline = null;
  let selectedId = null;
  let selectedTab = "description";
  let detailVersion = 0;
  let detailAbort = null;
  let lastHandledHash = null;
  let graphFrame = 0;
  let graphResizeObserver = null;

  const $ = (selector) => document.querySelector(selector);
  const graph = $("#graph-lanes");
  const detailPanel = $("#details-panel");
  const detailTitle = $("#detail-title");
  const detailRole = $("#detail-role");
  const detailSummary = $("#detail-summary");
  const tabPanel = $("#tab-panel");
  const graphCanvas = $("#graph-canvas");
  const graphSvg = $("#graph-svg");
  const edgeLayer = $("#graph-edge-layer");

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function strings(value) {
    if (Array.isArray(value)) return value.filter((item) => item !== null && item !== undefined).map(String);
    return value === null || value === undefined || value === "" ? [] : [String(value)];
  }

  function roleFor(node) {
    const role = rolesById.get(String(node.role)) || pipeline.roles.find((item) => item.title === node.role) || {
      id: String(node.role || ""),
      title: String(node.role || "Исполнитель"),
      description: ""
    };
    return role;
  }

  function modelFor(node) {
    return modelsById.get(String(node.model || "")) || {
      id: String(node.model || "system"),
      label: node.modelLabel || "Система",
      color: "#687580",
      fill: "#f1f3f5"
    };
  }

  function safeColor(value, fallback) {
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  }

  function applyModelStyle(target, node) {
    const model = modelFor(node);
    target.dataset.modelId = model.id;
    target.style.setProperty("--model-color", safeColor(model.color, "#687580"));
    target.style.setProperty("--model-fill", safeColor(model.fill, "#f1f3f5"));
    return model;
  }

  function renderModelLegend() {
    const legend = $("#model-legend");
    legend.replaceChildren(element("span", "legend-title", "Модели примеров Sol A"));
    for (const model of pipeline.models || []) {
      const item = element("span", "legend-item");
      item.style.setProperty("--model-color", safeColor(model.color, "#687580"));
      item.style.setProperty("--model-fill", safeColor(model.fill, "#f1f3f5"));
      const swatch = element("span", "legend-swatch");
      swatch.setAttribute("aria-hidden", "true");
      item.append(swatch, element("span", "", model.label || model.id));
      legend.append(item);
    }
  }

  function renderRoles() {
    const body = $("#role-table-body");
    body.replaceChildren();
    for (const role of pipeline.roles || []) {
      const row = element("tr");
      row.append(element("th", "role-name", role.title || role.id || "Роль"));
      row.append(element("td", "role-description", strings(role.description).join(" ")));
      body.append(row);
    }
  }

  function edgeClass(kind) {
    const key = String(kind || "").toLocaleLowerCase("ru");
    if (/repair|return|fix|исправ|возврат/.test(key)) return "edge-repair";
    if (/wait|timeout|unknown|budget|incomplete|ожидан|таймаут|непол/.test(key)) return "edge-wait";
    if (/accept|complete|pass|success|приём|принят|успех/.test(key)) return "edge-accept";
    if (/conditional|branch|condition|reject|fail|продолж|услов|отказ|дефект/.test(key)) return "edge-conditional";
    return "edge-normal";
  }

  function renderStage(node) {
    const button = element("button", "stage-button");
    button.type = "button";
    button.dataset.stageId = node.id;
    const model = applyModelStyle(button, node);
    button.dataset.modelLabel = node.modelLabel || model.label || model.id;
    button.setAttribute("aria-label", `${node.shortTitle || node.title} — ${button.dataset.modelLabel}`);
    button.setAttribute("aria-current", node.id === selectedId ? "true" : "false");
    const top = element("span", "stage-topline");
    const swatch = element("span", "stage-swatch");
    swatch.setAttribute("aria-hidden", "true");
    top.append(swatch, element("span", "stage-model", button.dataset.modelLabel));
    button.append(top, element("span", "stage-title", node.shortTitle || node.title));
    button.addEventListener("click", () => selectStage(node.id, { history: true, scroll: true }));
    return button;
  }

  function renderLane(title, nodes, isSide) {
    const lane = element("section", `map-lane${isSide ? " side-lane" : ""}`);
    lane.setAttribute("aria-label", title);
    lane.append(element("h3", "lane-title", title));
    const list = element("div", "map-path");
    for (const node of nodes) list.append(renderStage(node));
    lane.append(list);
    return lane;
  }

  function renderGraph() {
    const mainNodes = pipeline.nodes.filter((node) => node.lane !== "side");
    const sideNodes = pipeline.nodes.filter((node) => node.lane === "side");
    graph.classList.toggle("has-side", sideNodes.length > 0);
    graph.replaceChildren(renderLane("Основной путь", mainNodes, false));
    if (sideNodes.length) graph.append(renderLane("Условия и остановки", sideNodes, true));
    scheduleGraphEdges();
  }

  function markSelectedStage() {
    graph.querySelectorAll("[data-stage-id]").forEach((button) => {
      button.setAttribute("aria-current", String(button.dataset.stageId === selectedId));
    });
    scheduleGraphEdges();
  }

  function drawGraphEdges() {
    if (!pipeline || !graphCanvas || !graphSvg) return;
    const bounds = graphCanvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    graphSvg.setAttribute("viewBox", `0 0 ${bounds.width} ${bounds.height}`);
    graphSvg.setAttribute("width", String(bounds.width));
    graphSvg.setAttribute("height", String(bounds.height));
    edgeLayer.replaceChildren();
    const buttons = new Map([...graph.querySelectorAll("[data-stage-id]")].map((button) => [button.dataset.stageId, button]));
    const svgNS = "http://www.w3.org/2000/svg";
    const relativeRect = (button) => {
      const rect = button.getBoundingClientRect();
      return { left: rect.left - bounds.left, right: rect.right - bounds.left, top: rect.top - bounds.top, bottom: rect.bottom - bounds.top, midY: rect.top - bounds.top + rect.height / 2, midX: rect.left - bounds.left + rect.width / 2 };
    };
    for (const edge of pipeline.edges) {
      const sourceNode = nodesById.get(String(edge.from));
      const targetNode = nodesById.get(String(edge.to));
      const sourceButton = buttons.get(String(edge.from));
      const targetButton = buttons.get(String(edge.to));
      if (!sourceNode || !targetNode || !sourceButton || !targetButton) continue;
      const source = relativeRect(sourceButton);
      const target = relativeRect(targetButton);
      const sourceIsSide = sourceNode.lane === "side";
      const sameLane = sourceIsSide === (targetNode.lane === "side");
      let startX, startY, endX, endY, control1, control2;
      if (sameLane) {
        const laneNodes = pipeline.nodes.filter((node) => (node.lane === "side") === sourceIsSide);
        const sourceIndex = laneNodes.findIndex((node) => node.id === edge.from);
        const targetIndex = laneNodes.findIndex((node) => node.id === edge.to);
        const adjacent = Math.abs(sourceIndex - targetIndex) === 1;
        if (adjacent) {
          const down = target.midY >= source.midY;
          startX = source.midX;
          startY = down ? source.bottom : source.top;
          endX = target.midX;
          endY = down ? target.top : target.bottom;
          const bend = Math.max(9, Math.abs(endY - startY) * .42);
          control1 = `${startX},${startY + (down ? bend : -bend)}`;
          control2 = `${endX},${endY - (down ? bend : -bend)}`;
        } else {
          const outerX = sourceIsSide ? bounds.width - 3 : 3;
          startX = sourceIsSide ? source.right : source.left;
          startY = source.midY;
          endX = sourceIsSide ? target.right : target.left;
          endY = target.midY;
          const sign = sourceIsSide ? -1 : 1;
          const sourceBend = Math.min(20, Math.abs(startX - outerX));
          const targetBend = Math.min(20, Math.abs(endX - outerX));
          control1 = `${startX - sign * sourceBend},${startY}`;
          control2 = `${outerX},${startY}`;
          const path = document.createElementNS(svgNS, "path");
          path.setAttribute("d", `M${startX},${startY} C${control1} ${control2} ${outerX},${startY} L${outerX},${endY} C${outerX},${endY} ${endX - sign * targetBend},${endY} ${endX},${endY}`);
          appendEdgePath(path, edge, kindClassFor(edge.kind));
          continue;
        }
      } else {
        const leftToRight = source.midX < target.midX;
        startX = leftToRight ? source.right : source.left;
        startY = source.midY;
        endX = leftToRight ? target.left : target.right;
        endY = target.midY;
        const bend = Math.max(18, Math.abs(endX - startX) * .4);
        control1 = `${startX + (leftToRight ? bend : -bend)},${startY}`;
        control2 = `${endX - (leftToRight ? bend : -bend)},${endY}`;
      }
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", `M${startX},${startY} C${control1} ${control2} ${endX},${endY}`);
      const kindClass = edgeClass(edge.kind);
      appendEdgePath(path, edge, kindClass);
    }
  }

  function scheduleGraphEdges() {
    if (graphFrame) cancelAnimationFrame(graphFrame);
    graphFrame = requestAnimationFrame(() => {
      graphFrame = 0;
      drawGraphEdges();
    });
  }

  function kindClassFor(kind) {
    return edgeClass(kind);
  }

  function appendEdgePath(path, edge, kindClass) {
    path.classList.add("graph-edge", kindClass);
    path.dataset.edgeFrom = String(edge.from);
    path.dataset.edgeTo = String(edge.to);
    path.setAttribute("marker-end", `url(#arrow-${kindClass.replace("edge-", "")})`);
    if (edge.from === selectedId || edge.to === selectedId) path.classList.add("is-connected");
    else if (kindClass !== "edge-normal" && kindClass !== "edge-accept") path.classList.add("is-dimmed");
    edgeLayer.append(path);
  }

  function addDetailGroup(parent, title, values) {
    const items = strings(values);
    if (!items.length) return;
    const group = element("section", "detail-list");
    group.append(element("h3", "", title));
    if (items.length === 1) {
      group.append(element("p", "", items[0]));
    } else {
      const list = element("ul");
      for (const item of items) list.append(element("li", "", item));
      group.append(list);
    }
    parent.append(group);
  }

  function renderDescription(node) {
    const content = element("div", "detail-copy");
    for (const paragraph of strings(node.description)) content.append(element("p", "", paragraph));
    addDetailGroup(content, "Вход", node.inputs);
    addDetailGroup(content, "Результат", node.outputs);
    addDetailGroup(content, "Что происходит дальше", node.transitions);
    const edges = pipeline.edges.filter((edge) => String(edge.from) === node.id);
    if (edges.length) {
      const group = element("section", "detail-list transition-list");
      group.append(element("h3", "", "Переходы по результату этапа"));
      const list = element("ul");
      for (const edge of edges) {
        const target = nodesById.get(String(edge.to));
        if (!target) continue;
        const item = element("li", `transition-item ${edgeClass(edge.kind)}`);
        const label = element("span", "transition-label", edge.label || "Переход");
        const destination = element("span", "transition-destination", target.title);
        const jump = element("button", "transition-jump", "Показать этап");
        jump.type = "button";
        jump.addEventListener("click", () => selectStage(target.id, { history: true, scroll: true }));
        item.append(label, destination, jump);
        list.append(item);
      }
      group.append(list);
      content.append(group);
    }
    if (!content.childElementCount) content.append(element("p", "empty-detail", "Описание для этого этапа не приложено."));
    tabPanel.append(content);
  }

  function statusLabel(status) {
    const labels = {
      sent: "Отправленный запрос",
      "current-unsent": "Текущий шаблон, ещё не отправлялся",
      response: "Ответ модели",
      cpu: "Сохранённый результат проверки",
      source: "Сохранённый материал"
    };
    return labels[status] || status || "Сохранённый артефакт";
  }

  function statusClass(status) {
    return ({ sent: "status-sent", "current-unsent": "status-unsent", response: "status-response", cpu: "status-cpu" })[status] || "";
  }

  function safeArtifactUrl(path) {
    if (typeof path !== "string" || !path || path.startsWith("/") || path.includes("\\")) throw new Error("Некорректный путь к файлу");
    const url = new URL(path, new URL("./", document.location.href));
    const base = new URL("./", document.location.href);
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) throw new Error("Путь выходит за пределы папки схемы");
    return url;
  }

  function hex(buffer) {
    return [...new Uint8Array(buffer)].map((value) => value.toString(16).padStart(2, "0")).join("");
  }

  async function fetchArtifact(artifact, signal) {
    const url = safeArtifactUrl(artifact.path);
    const cacheKey = `${url.href}|${artifact.sha256 || ""}`;
    if (artifactCache.has(cacheKey)) return artifactCache.get(cacheKey);
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error("Файл не найден");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (artifact.sha256) {
      if (!crypto.subtle) throw new Error("Проверка SHA-256 недоступна в этом браузере");
      const actual = hex(await crypto.subtle.digest("SHA-256", bytes));
      if (actual.toLowerCase() !== String(artifact.sha256).toLowerCase()) throw new Error("SHA-256 файла не совпадает с описанием");
    }
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    const result = { text, bytes, url };
    artifactCache.set(cacheKey, result);
    return result;
  }

  function createArtifactCard(artifact, version) {
    const card = element("article", "artifact-card");
    card.dataset.artifactPath = artifact.path || "";
    const head = element("header", "artifact-head");
    const labelRow = element("div", "artifact-label-row");
    labelRow.append(element("h3", "artifact-label", artifact.label || "Точный текст"));
    const status = element("span", `artifact-status ${statusClass(artifact.status)}`, statusLabel(artifact.status));
    labelRow.append(status);
    head.append(labelRow);
    const meta = element("details", "artifact-meta");
    meta.append(element("summary", "", "Источник и контрольная сумма"));
    const metaBody = element("div", "artifact-meta-body");
    if (artifact.provenance) metaBody.append(element("p", "artifact-provenance", `Источник: ${artifact.provenance}`));
    const hashes = element("p", "artifact-hashes");
    if (artifact.sha256) {
      const published = element("code", "", artifact.sha256);
      hashes.append(document.createTextNode("SHA-256 файла сайта: "), published);
    }
    if (artifact.sourceSha256) {
      if (hashes.childNodes.length) hashes.append(document.createElement("br"));
      hashes.append(document.createTextNode("SHA-256 источника: "), element("code", "", artifact.sourceSha256));
    }
    if (hashes.childNodes.length) metaBody.append(hashes);
    if (metaBody.childElementCount) {
      meta.append(metaBody);
      head.append(meta);
    }
    card.append(head);

    const wrap = element("div", "artifact-text-wrap");
    const loading = element("p", "artifact-provenance", "Загружаем точный текст…");
    const pre = element("pre", "artifact-text");
    pre.hidden = true;
    pre.dataset.artifactText = "";
    wrap.append(loading, pre);
    card.append(wrap);

    const actions = element("div", "artifact-actions");
    const copy = element("button", "button", "Копировать текст");
    copy.type = "button";
    copy.disabled = true;
    copy.setAttribute("aria-label", "Копировать текст");
    const download = element("button", "button", "Скачать текст");
    download.type = "button";
    download.disabled = true;
    download.setAttribute("aria-label", "Скачать текст");
    const feedback = element("p", "artifact-feedback");
    feedback.setAttribute("role", "status");
    actions.append(copy, download, feedback);
    card.append(actions);

    fetchArtifact(artifact, detailAbort.signal).then((result) => {
      if (version !== detailVersion) return;
      loading.remove();
      pre.textContent = result.text;
      pre.hidden = false;
      copy.disabled = false;
      download.disabled = false;
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(result.text);
          feedback.textContent = "Скопировано.";
        } catch (_error) {
          feedback.textContent = "Браузер не разрешил доступ к буферу обмена. Выделите текст вручную.";
        }
      });
      download.addEventListener("click", () => {
        const blob = new Blob([result.bytes], { type: "text/plain;charset=utf-8" });
        const objectUrl = URL.createObjectURL(blob);
        const link = element("a");
        link.href = objectUrl;
        link.download = result.url.pathname.split("/").pop() || "artifact.txt";
        link.click();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        feedback.textContent = "Файл подготовлен к скачиванию.";
      });
    }).catch((error) => {
      if (version !== detailVersion || error.name === "AbortError") return;
      loading.remove();
      const message = element("p", "artifact-error", "Не удалось загрузить или проверить файл. Проверьте соединение и SHA-256.");
      message.title = error.message || "Ошибка загрузки";
      wrap.append(message);
    });
    return card;
  }

  function renderArtifacts(parent, artifacts, note, version, emptyMessage) {
    if (note) parent.append(element("p", "artifact-note", note));
    const items = Array.isArray(artifacts) ? artifacts : [];
    if (!items.length) {
      if (!note) parent.append(element("p", "empty-detail", emptyMessage));
      return;
    }
    for (const artifact of items) parent.append(createArtifactCard(artifact, version));
  }

  function renderPrompt(node, version) {
    const prompt = node.prompt || {};
    const content = element("div", "prompt-content");
    const emptyMessage = node.model === "cpu"
      ? "Этот этап выполняется кодом и не отправляет запрос языковой модели."
      : "Сохранённый точный запрос для этого этапа не приложен.";
    renderArtifacts(content, prompt.artifacts, prompt.note, version, emptyMessage);
    tabPanel.append(content);
  }

  function renderExample(node, version) {
    const example = node.example || {};
    const content = element("div", "example-content");
    if (example.title) content.append(element("h3", "example-title", example.title));
    if (example.version) content.append(element("p", "example-meta", `Версия примера: ${example.version}`));
    if (example.note) content.append(element("p", "example-note", example.note));
    const steps = Array.isArray(example.steps) ? example.steps : [];
    if (steps.length) {
      const list = element("ol", "example-steps");
      for (const step of steps) {
        const item = element("li");
        if (step.label) item.append(element("strong", "", step.label));
        if (step.text) item.append(element("p", "", step.text));
        list.append(item);
      }
      content.append(list);
    }
    const artifacts = Array.isArray(example.artifacts) ? example.artifacts : [];
    if (artifacts.length) renderArtifacts(content, artifacts, "Сохранённые материалы этого примера:", version, "");
    if (!content.childElementCount) content.append(element("p", "empty-detail", "Пример из сохранённого запуска не приложен."));
    tabPanel.append(content);
  }

  function renderTabs() {
    document.querySelectorAll("[role='tab']").forEach((tab) => {
      const selected = tab.dataset.tab === selectedTab;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected) tabPanel.setAttribute("aria-labelledby", tab.id);
    });
  }

  function renderDetails() {
    if (detailAbort) detailAbort.abort();
    detailAbort = new AbortController();
    const version = ++detailVersion;
    const node = nodesById.get(selectedId);
    if (!node) return;
    const role = roleFor(node);
    const model = applyModelStyle(detailRole, node);
    detailTitle.textContent = node.title;
    detailRole.textContent = `${node.modelLabel || model.label || model.id} · ${role.title || role.id || "Этап"}`;
    detailRole.className = "detail-role model-label";
    detailSummary.textContent = node.summary || "";
    renderTabs();
    tabPanel.replaceChildren();
    if (selectedTab === "prompt") renderPrompt(node, version);
    else if (selectedTab === "example") renderExample(node, version);
    else renderDescription(node);
  }

  function makeHash(id, tab) {
    return `#stage=${encodeURIComponent(id)}&tab=${encodeURIComponent(tab)}`;
  }

  function updateHistory() {
    const hash = makeHash(selectedId, selectedTab);
    if (window.location.hash === hash) return;
    window.history.pushState({ stage: selectedId, tab: selectedTab }, "", hash);
    lastHandledHash = hash;
  }

  function selectStage(id, options = {}) {
    if (!nodesById.has(id)) return;
    selectedId = id;
    if (options.history) updateHistory();
    markSelectedStage();
    renderDetails();
    if (options.scroll && window.matchMedia("(max-width: 1000px)").matches) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      detailPanel.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    }
  }

  function selectTab(tab, options = {}) {
    if (!tabs.includes(tab)) return;
    selectedTab = tab;
    if (options.history && selectedId) updateHistory();
    renderDetails();
  }

  function restoreFromLocation() {
    if (!pipeline || window.location.hash === lastHandledHash) return;
    lastHandledHash = window.location.hash;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const requestedId = params.get("stage");
    const requestedTab = params.get("tab");
    selectedId = nodesById.has(requestedId) ? requestedId : pipeline.nodes[0]?.id || null;
    selectedTab = tabs.includes(requestedTab) ? requestedTab : "description";
    if (selectedId) {
      markSelectedStage();
      renderDetails();
      if (params.has("stage") && nodesById.has(requestedId) && window.matchMedia("(max-width: 1000px)").matches) {
        detailPanel.scrollIntoView({ behavior: "auto", block: "start" });
      }
    }
  }

  function validateData(data) {
    if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new Error("Некорректная структура схемы");
    const ids = new Set();
    for (const node of data.nodes) {
      if (!node || typeof node.id !== "string" || !node.id || typeof node.title !== "string") throw new Error("У этапа нет ID или названия");
      if (ids.has(node.id)) throw new Error("ID этапа повторяется");
      ids.add(node.id);
    }
    return data;
  }

  function showError() {
    $("#pipeline-error").hidden = false;
    graph.replaceChildren();
    $("#pipeline-version").textContent = "Данные схемы пока недоступны";
  }

  async function loadPipeline() {
    $("#pipeline-error").hidden = true;
    try {
      const response = await fetch(new URL("data/pipeline.json?v=20261206compact", document.location.href), { cache: "no-cache" });
      if (!response.ok) throw new Error("Не удалось получить файл схемы");
      pipeline = validateData(await response.json());
      if (!Array.isArray(pipeline.roles)) pipeline.roles = [];
      if (!Array.isArray(pipeline.models)) pipeline.models = [];
      nodesById.clear();
      rolesById.clear();
      modelsById.clear();
      pipeline.nodes.forEach((node) => nodesById.set(node.id, node));
      pipeline.roles.forEach((role) => rolesById.set(String(role.id), role));
      pipeline.models.forEach((model) => modelsById.set(String(model.id), model));
      $("#pipeline-title").textContent = pipeline.title || "Как мы генерируем среды";
      $("#pipeline-intro").textContent = pipeline.intro || "Карта показывает, как кандидат проходит этапы генерации и проверки.";
      const scope = $("#pipeline-scope");
      scope.textContent = pipeline.scopeNote || "";
      scope.hidden = !pipeline.scopeNote;
      $("#pipeline-model-scope").textContent = pipeline.modelScope || "";
      $("#pipeline-model-scope").hidden = !pipeline.modelScope;
      $("#pipeline-version").textContent = pipeline.version ? `Текущая версия · ${pipeline.version}` : "Текущая версия процесса";
      document.title = `${pipeline.title || "Как мы генерируем среды"}${pipeline.version ? ` · ${pipeline.version}` : ""}`;
      $("#pipeline-observed").textContent = pipeline.observedAt ? `Срез исходных данных: ${pipeline.observedAt}` : "";
      $("#map-count").textContent = `${pipeline.nodes.length} этапов · ${pipeline.edges.length} переходов`;
      renderRoles();
      renderModelLegend();
      const params = new URLSearchParams(window.location.hash.slice(1));
      const requestedId = params.get("stage");
      selectedId = nodesById.has(requestedId) ? requestedId : pipeline.nodes[0]?.id || null;
      selectedTab = tabs.includes(params.get("tab")) ? params.get("tab") : "description";
      lastHandledHash = window.location.hash;
      if (!selectedId) {
        graph.append(element("p", "empty-detail", "В схеме пока нет этапов."));
        return;
      }
      renderGraph();
      renderDetails();
      if (params.has("stage") && nodesById.has(requestedId) && window.matchMedia("(max-width: 1000px)").matches) {
        detailPanel.scrollIntoView({ behavior: "auto", block: "start" });
      }
    } catch (error) {
      console.error("Generation map could not be loaded:", error);
      showError();
    }
  }

  document.querySelectorAll("[role='tab']").forEach((tab) => {
    tab.addEventListener("click", () => selectTab(tab.dataset.tab, { history: true }));
    tab.addEventListener("keydown", (event) => {
      const current = tabs.indexOf(tab.dataset.tab);
      let next = null;
      if (event.key === "ArrowRight") next = (current + 1) % tabs.length;
      if (event.key === "ArrowLeft") next = (current - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = tabs.length - 1;
      if (next === null) return;
      event.preventDefault();
      const target = document.querySelector(`[data-tab='${tabs[next]}']`);
      target.focus();
      selectTab(tabs[next], { history: true });
    });
  });
  $("#retry-load").addEventListener("click", loadPipeline);
  window.addEventListener("popstate", restoreFromLocation);
  window.addEventListener("hashchange", restoreFromLocation);
  window.addEventListener("resize", scheduleGraphEdges);
  if (typeof ResizeObserver === "function") {
    graphResizeObserver = new ResizeObserver(scheduleGraphEdges);
    graphResizeObserver.observe(graphCanvas);
  }
  loadPipeline();
})();
