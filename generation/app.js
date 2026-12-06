(() => {
  "use strict";

  const tabs = ["description", "prompt", "example"];
  const tabLabels = { description: "Описание", prompt: "Промпт", example: "Реальный пример" };
  const nodesById = new Map();
  const rolesById = new Map();
  const artifactCache = new Map();
  let pipeline = null;
  let selectedId = null;
  let selectedTab = "description";
  let detailVersion = 0;
  let detailAbort = null;
  let lastHandledHash = null;

  const $ = (selector) => document.querySelector(selector);
  const graph = $("#graph-lanes");
  const detailPanel = $("#details-panel");
  const detailTitle = $("#detail-title");
  const detailRole = $("#detail-role");
  const detailSummary = $("#detail-summary");
  const tabPanel = $("#tab-panel");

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

  function roleClass(role) {
    const key = `${role.id || ""} ${role.title || ""}`.toLocaleLowerCase("ru");
    if (/generator|генератор|генерир/.test(key)) return "role-generator";
    if (/critic|критик|review|аудит/.test(key)) return "role-critic";
    if (/\bcpu\b|\bcode\b|код|проверяющ/.test(key)) return "role-cpu";
    const index = Math.max(0, pipeline.roles.indexOf(role));
    return `role-fallback-${index % 4}`;
  }

  function setRoleText(target, role) {
    target.textContent = role.title || role.id || "Исполнитель";
    target.classList.add(roleClass(role));
  }

  function renderRoles() {
    const body = $("#role-table-body");
    const section = document.querySelector(".roles-section");
    const summary = $("#role-summary");
    body.replaceChildren();
    const roles = Array.isArray(pipeline.roles) ? pipeline.roles : [];
    section.hidden = roles.length === 0;
    summary.textContent = roles.map((role) => role.title || role.id).filter(Boolean).join(" · ");

    for (const role of roles) {
      const row = element("tr");
      const marker = element("td");
      marker.setAttribute("data-label", "Метка");
      const swatch = element("span", `role-swatch ${roleClass(role)}`);
      swatch.setAttribute("aria-hidden", "true");
      marker.append(swatch);
      const name = element("td", "role-name", role.title || role.id || "Исполнитель");
      name.setAttribute("data-label", "Роль");
      const description = element("td", "role-description", strings(role.description).join(" "));
      description.setAttribute("data-label", "Что делает");
      row.append(marker, name, description);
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

  function edgeDirection(source, target) {
    const from = pipeline.nodes.findIndex((node) => node.id === source.id);
    const to = pipeline.nodes.findIndex((node) => node.id === target.id);
    if (to >= 0 && from >= 0 && to < from) return "↶";
    if (target.lane === "side" && source.lane !== "side") return "↘";
    if (source.lane === "side" && target.lane !== "side") return "↗";
    return "↓";
  }

  function renderStage(node, outgoing) {
    const item = element("li", "map-step");
    const button = element("button", `stage-button ${roleClass(roleFor(node))}`);
    button.type = "button";
    button.dataset.stageId = node.id;
    button.setAttribute("aria-current", node.id === selectedId ? "true" : "false");
    const role = element("span", "stage-role", roleFor(node).title || roleFor(node).id);
    const title = element("span", "stage-title", node.title);
    button.append(role, title);
    button.addEventListener("click", () => selectStage(node.id, { history: true, scroll: true }));
    item.append(button);

    const edges = outgoing.get(node.id) || [];
    if (edges.length) {
      const list = element("ul", "edge-list");
      list.setAttribute("aria-label", `Возможные переходы после этапа «${node.title}»`);
      for (const edge of edges) {
        const target = nodesById.get(String(edge.to));
        if (!target) continue;
        const edgeItem = element("li", `edge-item ${edgeClass(edge.kind)}`);
        const link = element("button", "edge-link");
        link.type = "button";
        link.dataset.targetStage = target.id;
        link.setAttribute("aria-label", `Переход: ${edge.label || "далее"} — ${target.title}`);
        const direction = element("span", "edge-direction", edgeDirection(node, target));
        direction.setAttribute("aria-hidden", "true");
        link.append(direction);
        const copy = element("span", "edge-copy");
        copy.append(element("span", "edge-label", edge.label || "Далее"));
        copy.append(element("span", "edge-target", target.title));
        link.append(copy);
        link.addEventListener("click", () => selectStage(target.id, { history: true, scroll: true }));
        edgeItem.append(link);
        list.append(edgeItem);
      }
      if (list.childElementCount) item.append(list);
    }
    return item;
  }

  function renderLane(title, nodes, outgoing, isSide) {
    const lane = element("section", `map-lane${isSide ? " side-lane" : ""}`);
    lane.setAttribute("aria-label", title);
    lane.append(element("h3", "lane-title", title));
    const list = element("ol", "map-path");
    for (const node of nodes) list.append(renderStage(node, outgoing));
    lane.append(list);
    return lane;
  }

  function renderGraph() {
    const outgoing = new Map();
    for (const edge of pipeline.edges) {
      if (!nodesById.has(String(edge.from)) || !nodesById.has(String(edge.to))) continue;
      if (!outgoing.has(String(edge.from))) outgoing.set(String(edge.from), []);
      outgoing.get(String(edge.from)).push(edge);
    }
    const mainNodes = pipeline.nodes.filter((node) => node.lane !== "side");
    const sideNodes = pipeline.nodes.filter((node) => node.lane === "side");
    graph.classList.toggle("has-side", sideNodes.length > 0);
    graph.replaceChildren(renderLane("Основной путь", mainNodes, outgoing, false));
    if (sideNodes.length) graph.append(renderLane("Условия, ожидание и возвраты", sideNodes, outgoing, true));
  }

  function markSelectedStage() {
    graph.querySelectorAll("[data-stage-id]").forEach((button) => {
      button.setAttribute("aria-current", String(button.dataset.stageId === selectedId));
    });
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
    const emptyMessage = roleClass(roleFor(node)) === "role-cpu"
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
    detailTitle.textContent = node.title;
    detailRole.textContent = role.title || role.id || "Этап";
    detailRole.className = `detail-role ${roleClass(role)}`;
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
      const response = await fetch(new URL("data/pipeline.json", document.location.href));
      if (!response.ok) throw new Error("Не удалось получить файл схемы");
      pipeline = validateData(await response.json());
      if (!Array.isArray(pipeline.roles)) pipeline.roles = [];
      nodesById.clear();
      rolesById.clear();
      pipeline.nodes.forEach((node) => nodesById.set(node.id, node));
      pipeline.roles.forEach((role) => rolesById.set(String(role.id), role));
      $("#pipeline-title").textContent = pipeline.title || "Как мы генерируем среды";
      $("#pipeline-intro").textContent = pipeline.intro || "Карта показывает, как кандидат проходит этапы генерации и проверки.";
      const scope = $("#pipeline-scope");
      scope.textContent = pipeline.scopeNote || "";
      scope.hidden = !pipeline.scopeNote;
      $("#pipeline-version").textContent = pipeline.version ? `Текущая версия · ${pipeline.version}` : "Текущая версия процесса";
      document.title = `${pipeline.title || "Как мы генерируем среды"}${pipeline.version ? ` · ${pipeline.version}` : ""}`;
      $("#pipeline-observed").textContent = pipeline.observedAt ? `Срез исходных данных: ${pipeline.observedAt}` : "";
      renderRoles();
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
  loadPipeline();
})();
