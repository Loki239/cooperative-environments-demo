(() => {
  "use strict";

  const ROUND_MS = 850;
  const LEAD_IN_MS = 650;
  const FADE_MS = 240;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const boardsElement = document.getElementById("boards");
  const slider = document.getElementById("round-slider");
  const roundLabel = document.getElementById("round-label");
  const playButton = document.getElementById("play-button");
  const restartButton = document.getElementById("restart-button");
  const statusElement = document.getElementById("status");

  let episode = null;
  let durationMs = 0;
  let currentTime = 0;
  let playing = false;
  let animationId = 0;
  let playStartedAt = 0;
  let playBaseTime = 0;
  let autoPlayTimer = 0;
  let userInteracted = false;

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  function validateEpisode(data) {
    assert(data && data.schema === "logic-proof-static-v1", "Неподдерживаемый формат записи.");
    assert(Array.isArray(data.rounds) && data.rounds.length >= 2, "В записи должны быть начальный снимок и хотя бы один раунд.");
    const first = data.rounds[0];
    assert(first.number === 0 && Array.isArray(first.boards) && first.boards.length > 0, "Неверный начальный снимок.");
    const ids = first.boards.map(board => board.id);
    assert(new Set(ids).size === ids.length, "ID досок должны быть уникальными.");
    for (let tick = 0; tick < data.rounds.length; tick += 1) {
      const state = data.rounds[tick];
      assert(state.number === tick && Array.isArray(state.boards), "Номера раундов должны идти подряд с нуля.");
      assert(state.boards.length === ids.length && state.boards.every((board, index) => board.id === ids[index]), "Набор и порядок досок не должны меняться.");
      for (const board of state.boards) {
        assert(typeof board.goal === "string" && typeof board.complete === "boolean" && Array.isArray(board.lines), "Неверное состояние доски.");
        for (const line of board.lines) {
          assert(typeof line.id === "string" && typeof line.formula === "string", "У строки должны быть ID и формула.");
          assert(["A", "B"].includes(line.actor), "У строки должен быть автор A или B.");
          assert(["K", "S", "MP"].includes(line.rule) && Array.isArray(line.premises), "Неверное правило или список оснований.");
        }
      }
    }
  }

  function stopPlayback() {
    playing = false;
    if (animationId) cancelAnimationFrame(animationId);
    animationId = 0;
    playButton.textContent = "▶ Воспроизвести";
    playButton.setAttribute("aria-label", "Воспроизвести");
  }

  function localLineNumber(id) {
    const match = /:L(\d+)$/.exec(id);
    return match ? match[1] : id;
  }

  function makeLine(line, round, reveal) {
    const item = document.createElement("article");
    item.className = "proof-line";
    item.dataset.lineId = line.id;
    item.dataset.actor = line.actor;
    item.dataset.rule = line.rule;
    item.dataset.sourceTick = String(line.source_tick);
    item.style.setProperty("--reveal", String(reveal));

    const number = document.createElement("span");
    number.className = "line-number";
    number.textContent = localLineNumber(line.id);

    const content = document.createElement("div");
    content.className = "line-content";
    const formula = document.createElement("div");
    formula.className = "formula";
    formula.textContent = line.formula.replaceAll("->", "→");

    const meta = document.createElement("div");
    meta.className = "line-meta";
    const author = document.createElement("span");
    author.className = `line-author actor-${line.actor.toLowerCase()}`;
    author.textContent = line.actor;
    const rule = document.createElement("span");
    rule.className = "line-rule";
    rule.textContent = line.rule;
    meta.append(author, rule);
    if (line.rule === "MP" && line.premises.length) {
      const premises = document.createElement("span");
      premises.className = "premises";
      premises.textContent = `по строкам ${line.premises.map(localLineNumber).join(", ")}`;
      meta.append(premises);
    }
    content.append(formula, meta);
    item.append(number, content);
    return item;
  }

  function renderRound(round, reveal) {
    const snapshot = episode.rounds[round];
    boardsElement.replaceChildren();
    boardsElement.dataset.currentTick = String(round);
    for (const board of snapshot.boards) {
      const section = document.createElement("article");
      section.className = "board";
      section.dataset.proofId = board.id;

      const heading = document.createElement("div");
      heading.className = "board-heading";
      const id = document.createElement("span");
      id.className = "board-id";
      id.textContent = board.id;
      const goal = document.createElement("h2");
      goal.className = "goal";
      const goalFormula = document.createElement("code");
      goalFormula.textContent = board.goal.replaceAll("->", "→");
      goal.append(goalFormula);
      heading.append(id, goal);
      if (board.complete) {
        const complete = document.createElement("span");
        complete.className = "complete-label";
        complete.textContent = "цель доказана";
        heading.append(complete);
      }

      const lines = document.createElement("div");
      lines.className = "proof-lines";
      for (const line of board.lines) {
        const isCurrentRound = line.source_tick === round - 1;
        lines.append(makeLine(line, round, isCurrentRound ? reveal : 1));
      }
      if (!board.lines.length) {
        const empty = document.createElement("p");
        empty.className = "empty-board";
        empty.textContent = "Пока пусто";
        lines.append(empty);
      }
      section.append(heading, lines);
      boardsElement.append(section);
    }
    slider.value = String(round);
    roundLabel.textContent = `Такт ${round} / ${episode.rounds.length - 1}`;
  }

  function seek(requestedTime) {
    if (!episode) return;
    const requested = Number(requestedTime);
    const time = Number.isFinite(requested) ? Math.min(durationMs, Math.max(0, requested)) : 0;
    currentTime = time;
    const roundCount = episode.rounds.length - 1;
    let round = 0;
    let reveal = 1;
    if (time >= LEAD_IN_MS && roundCount > 0) {
      if (time >= durationMs) {
        round = roundCount;
      } else {
        const elapsed = time - LEAD_IN_MS;
        round = Math.min(roundCount, Math.floor(elapsed / ROUND_MS) + 1);
        reveal = reduceMotion.matches ? 1 : Math.min(1, (elapsed % ROUND_MS) / FADE_MS);
      }
    }
    renderRound(round, reveal);
  }

  function tick(now) {
    if (!playing) return;
    const time = Math.min(durationMs, playBaseTime + now - playStartedAt);
    seek(time);
    if (time >= durationMs) {
      stopPlayback();
      return;
    }
    animationId = requestAnimationFrame(tick);
  }

  function play() {
    if (!episode) return;
    if (reduceMotion.matches) {
      seek(durationMs);
      stopPlayback();
      return;
    }
    if (playing) {
      stopPlayback();
      return;
    }
    if (currentTime >= durationMs) seek(0);
    playing = true;
    playStartedAt = performance.now();
    playBaseTime = currentTime;
    playButton.textContent = "Ⅱ Пауза";
    playButton.setAttribute("aria-label", "Пауза");
    animationId = requestAnimationFrame(tick);
  }

  function timeForRound(round) {
    if (round === 0) return 0;
    return Math.min(durationMs, LEAD_IN_MS + (round - 1) * ROUND_MS + FADE_MS + 1);
  }

  async function loadEpisode(data) {
    validateEpisode(data);
    stopPlayback();
    if (autoPlayTimer) clearTimeout(autoPlayTimer);
    episode = data;
    durationMs = LEAD_IN_MS + (data.rounds.length - 1) * ROUND_MS;
    slider.max = String(data.rounds.length - 1);
    slider.disabled = false;
    statusElement.textContent = "";
    seek(0);
    await (document.fonts?.ready ?? Promise.resolve());
  }

  slider.disabled = true;
  slider.addEventListener("input", () => {
    userInteracted = true;
    stopPlayback();
    seek(timeForRound(Number(slider.value)));
  });
  playButton.addEventListener("click", () => {
    userInteracted = true;
    if (autoPlayTimer) clearTimeout(autoPlayTimer);
    play();
  });
  restartButton.addEventListener("click", () => {
    userInteracted = true;
    if (autoPlayTimer) clearTimeout(autoPlayTimer);
    stopPlayback();
    seek(0);
  });

  const api = {
    get durationMs() { return durationMs; },
    seek(timeMs) {
      userInteracted = true;
      if (autoPlayTimer) clearTimeout(autoPlayTimer);
      stopPlayback();
      return seek(timeMs);
    },
    loadEpisode,
    ready: null,
  };
  window.episodeReplay = api;
  api.ready = fetch("episode.json")
    .then(response => {
      if (!response.ok) throw new Error("Не найдена запись episode.json.");
      return response.json();
    })
    .then(loadEpisode)
    .then(() => {
      if (!reduceMotion.matches && !userInteracted) {
        autoPlayTimer = window.setTimeout(() => {
          if (!userInteracted) play();
        }, 500);
      }
    })
    .catch(error => {
      statusElement.textContent = error.message || "Не удалось загрузить запись.";
      throw error;
    });
})();
