(function () {
  "use strict";

  const FORMAT = "barton-courtroom-replay/v1";
  const COLORS = { A: "#3266c9", B: "#087f8c", C: "#b36a1e", D: "#7857a6" };
  const ROLE_RU = { A: "прокурор", B: "юрист", C: "бухгалтерия", D: "фонд" };
  const PERSON = { A: [220, 309], B: [331, 424], C: [220, 539], D: [109, 424] };
  const root = document.getElementById("stage-root");
  const exportMode = new URLSearchParams(location.search).get("export") === "1";
  let episode = null;
  let currentTime = 0;
  let frameHandle = null;
  let playOrigin = 0;
  let playStart = 0;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (exportMode) document.body.classList.add("export-mode");

  function esc(value) {
    return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&apos;");
  }
  function el(tag, attrs, content) {
    const values = Object.keys(attrs || {}).map(function (key) { return " " + key + '="' + esc(attrs[key]) + '"'; }).join("");
    return "<" + tag + values + ">" + (content || "") + "</" + tag + ">";
  }
  function rect(x, y, w, h, fill, stroke, rx, extra) {
    const attrs = { x: x, y: y, width: w, height: h, fill: fill || "none", rx: rx || 0 };
    if (stroke) attrs.stroke = stroke;
    Object.assign(attrs, extra || {});
    return el("rect", attrs, "");
  }
  function line(x1, y1, x2, y2, color, width, dash) {
    const attrs = { x1: x1, y1: y1, x2: x2, y2: y2, stroke: color, "stroke-width": width || 2, "stroke-linecap": "round" };
    if (dash) attrs["stroke-dasharray"] = dash;
    return el("line", attrs, "");
  }
  function path(d, fill, stroke, width, extra) {
    const attrs = { d: d, fill: fill || "none" };
    if (stroke) attrs.stroke = stroke;
    if (width) attrs["stroke-width"] = width;
    Object.assign(attrs, extra || {});
    return el("path", attrs, "");
  }
  function circle(cx, cy, r, fill, stroke, width, extra) {
    const attrs = { cx: cx, cy: cy, r: r, fill: fill || "none" };
    if (stroke) attrs.stroke = stroke;
    if (width) attrs["stroke-width"] = width;
    Object.assign(attrs, extra || {});
    return el("circle", attrs, "");
  }
  function text(x, y, value, size, color, weight, extra) {
    const attrs = { x: x, y: y, fill: color || "#243630", "font-size": size || 22,
      "font-family": "Arial, Noto Sans, sans-serif", "font-weight": weight || 500 };
    Object.assign(attrs, extra || {});
    return el("text", attrs, esc(value));
  }
  function multiline(x, y, values, size, color, weight, gap, extra) {
    const attrs = { x: x, y: y, fill: color || "#243630", "font-size": size || 22,
      "font-family": "Arial, Noto Sans, sans-serif", "font-weight": weight || 500 };
    Object.assign(attrs, extra || {});
    const spans = values.map(function (value, index) {
      return el("tspan", { x: x, dy: index === 0 ? 0 : (gap || size * 1.18) }, esc(value));
    }).join("");
    return el("text", attrs, spans);
  }
  function clamp(value, lo, hi) { return Math.max(lo, Math.min(hi, value)); }
  function ease(value) { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function bezier(a, b, c, t) {
    const q = 1 - t;
    return { x: q * q * a.x + 2 * q * t * b.x + t * t * c.x,
      y: q * q * a.y + 2 * q * t * b.y + t * t * c.y };
  }
  function wrap(value, count) {
    const words = String(value || "").split(/\s+/).filter(Boolean);
    const rows = [];
    let row = "";
    words.forEach(function (word) {
      const next = row ? row + " " + word : word;
      if (row && next.length > count) { rows.push(row); row = word; } else row = next;
    });
    if (row) rows.push(row);
    return rows;
  }
  function fmtTime(value) { return (value / 1000).toFixed(1) + " с"; }
  function validate(data) {
    if (!data || data.format !== FORMAT || data.author_record !== true || data.status !== "AUTHOR_SCRIPTED_NOT_MODEL_EPISODE") {
      throw new Error("Unsupported episode. Prepare an author-scripted BARTON_GIBSON_V1 trace first.");
    }
    if (!Array.isArray(data.events) || !data.events.length || !Number.isFinite(data.duration_ms)) {
      throw new Error("Episode must contain serialized events and a finite duration.");
    }
    data.events.forEach(function (event, index) {
      if (event.seq !== index + 1 || !COLORS[event.actor] || !Number.isFinite(event.start_ms) || !Number.isFinite(event.end_ms)) {
        throw new Error("Episode event order or timing is invalid at action " + (index + 1) + ".");
      }
    });
  }

  function initialState(timeMs) {
    const knowledge = { A: [], B: [], C: [], D: [] };
    const seen = { A: new Set(), B: new Set(), C: new Set(), D: new Set() };
    let lastSearch = null;
    let submitted = null;
    let lastDeliveryToA = null;
    episode.events.forEach(function (event) {
      if (timeMs < event.end_ms) return;
      if (event.action === "message") {
        (event.to || []).forEach(function (recipient) {
          (event.refs || []).forEach(function (ref) {
            if (!seen[recipient].has(ref)) { seen[recipient].add(ref); knowledge[recipient].push(ref); }
          });
        });
        if ((event.to || []).includes("A") && (event.refs || []).some(function (ref) { return !/^(L_|C_|G_)/.test(ref); })) {
          lastDeliveryToA = event;
        }
      } else if (event.action === "read") {
        (event.refs || []).forEach(function (ref) {
          if (!seen[event.actor].has(ref)) { seen[event.actor].add(ref); knowledge[event.actor].push(ref); }
        });
      } else if (event.action === "search") {
        lastSearch = event;
      } else if (event.action === "submit") {
        submitted = event;
      }
    });
    const current = episode.events.find(function (event) { return timeMs >= event.start_ms && timeMs <= event.end_ms; }) || null;
    const records = {};
    Array.from(new Set(knowledge.A.concat(knowledge.B))).forEach(function (ref) {
      if (episode.record_catalogue[ref]) records[ref] = episode.record_catalogue[ref];
    });
    return {
      time: timeMs, current: current,
      progress: current ? clamp((timeMs - current.start_ms) / (current.end_ms - current.start_ms), 0, 1) : 0,
      knowledge: knowledge, visible_records: records, last_search: lastSearch,
      last_delivery_to_a: lastDeliveryToA,
      dossier: submitted && submitted.dossier ? submitted.dossier : null,
      terminal: !!submitted && timeMs >= submitted.end_ms,
    };
  }

  function defs() {
    return "<defs>" +
      '<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a6845"/><stop offset="1" stop-color="#65412e"/></linearGradient>' +
      '<linearGradient id="wood-light" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c99a63"/><stop offset="1" stop-color="#9a6d43"/></linearGradient>' +
      '<filter id="shadow" x="-20%" y="-30%" width="150%" height="170%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#463b2c" flood-opacity=".2"/></filter>' +
      '<filter id="paper-shadow" x="-20%" y="-20%" width="150%" height="160%"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#514532" flood-opacity=".18"/></filter>' +
      '<marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="#9aa39a"/></marker>' +
      "</defs>";
  }

  function person(x, y, id) {
    const color = COLORS[id];
    const roleLabel = id === "C" || id === "D"
      ? text(x, y + 97, id + " · свидетель", 15, color, 700, { "text-anchor": "middle" }) +
        text(x, y + 115, id === "C" ? "бухгалтерия" : "фонд", 14, color, 650, { "text-anchor": "middle" })
      : text(x, y + 100, id + " · " + ROLE_RU[id], 17, color, 700, { "text-anchor": "middle" });
    return '<g aria-label="' + esc(id + " " + ROLE_RU[id]) + '">' +
      circle(x, y, 15, "#fffdf7", color, 5) +
      path("M" + x + " " + (y + 16) + "L" + x + " " + (y + 54), "none", color, 5.5, { "stroke-linecap": "round" }) +
      path("M" + (x - 22) + " " + (y + 29) + "Q" + x + " " + (y + 21) + " " + (x + 22) + " " + (y + 29), "none", color, 5.5, { "stroke-linecap": "round" }) +
      path("M" + x + " " + (y + 54) + "L" + (x - 17) + " " + (y + 78) + "M" + x + " " + (y + 54) + "L" + (x + 17) + " " + (y + 78), "none", color, 5.5, { "stroke-linecap": "round" }) +
      roleLabel +
      "</g>";
  }

  function envelope(x, y, color, recipient) {
    return '<g transform="translate(' + x + " " + y + ')" filter="url(#paper-shadow)">' +
      rect(0, 0, 38, 27, "#fffdf8", color, 4, { "stroke-width": 2.5 }) +
      path("M2 3L19 15L36 3", "none", color, 2) +
      text(19, 22, recipient, 12, color, 800, { "text-anchor": "middle" }) +
      "</g>";
  }

  function drawMessages(state) {
    const event = state.current;
    if (!event || event.action !== "message" || !event.to.length) return "";
    const start = PERSON[event.actor];
    const p = ease(state.progress);
    let out = "";
    event.to.forEach(function (recipient, index) {
      const end = PERSON[recipient];
      const side = index % 2 === 0 ? -25 : 25;
      const control = { x: (start[0] + end[0]) / 2 + side, y: (start[1] + end[1]) / 2 - 42 };
      out += path("M" + start[0] + " " + start[1] + " Q" + control.x + " " + control.y + " " + end[0] + " " + end[1],
        "none", COLORS[event.actor], 2.5, { "stroke-dasharray": "7 7", opacity: ".78" });
      const travel = p;
      const point = bezier({ x: start[0], y: start[1] }, control, { x: end[0], y: end[1] }, travel);
      out += envelope(point.x - 19, point.y - 14, COLORS[event.actor], recipient);
    });
    return out;
  }

  function drawTeam(state) {
    let out = rect(24, 132, 394, 736, "#fffdf7", "#e0d9ca", 19, { "stroke-width": 2 });
    out += text(49, 174, "ОДНА КОМАНДА", 22, "#50625b", 800, { "letter-spacing": 1.1 });
    out += text(49, 204, "Общая цель и общий счёт", 19, "#6e7c74", 600);
    out += circle(220, 432, 143, "none", "#d6ddd6", 2, { "stroke-dasharray": "5 6" });
    const pairs = [["A", "B"], ["B", "C"], ["C", "D"], ["D", "A"], ["A", "C"], ["B", "D"]];
    pairs.forEach(function (pair) {
      const p1 = PERSON[pair[0]], p2 = PERSON[pair[1]];
      out += path("M" + p1[0] + " " + p1[1] + " Q220 432 " + p2[0] + " " + p2[1], "none", "#d9dfd9", 1.5, { "stroke-dasharray": "3 7" });
    });
    out += person(PERSON.A[0], PERSON.A[1], "A") + person(PERSON.B[0], PERSON.B[1], "B") +
      person(PERSON.C[0], PERSON.C[1], "C") + person(PERSON.D[0], PERSON.D[1], "D");
    out += drawMessages(state);
    out += line(49, 670, 393, 670, "#e3e5de", 2);
    out += text(49, 706, "ПОСЛЕДОВАТЕЛЬНЫЕ ДЕЙСТВИЯ", 16, "#68766e", 800, { "letter-spacing": .6 });
    const events = episode.events;
    const x0 = 55, x1 = 385, yy = 754;
    out += line(x0, yy, x1, yy, "#d1d8d1", 3);
    events.forEach(function (event, index) {
      const x = x0 + (x1 - x0) * (events.length === 1 ? 0 : index / (events.length - 1));
      const active = state.current && state.current.seq === event.seq;
      const done = state.time >= event.end_ms;
      out += circle(x, yy, active ? 9 : 6.5, done ? COLORS[event.actor] : "#fffdf7", COLORS[event.actor], active ? 4 : 2.5);
    });
    const actionNames = { message: "сообщение", search: "поиск", read: "чтение", submit: "подача" };
    const label = state.current ? state.current.actor + " · " + (actionNames[state.current.action] || state.current.action) : (state.terminal ? "досье подано" : "ожидание");
    const color = state.current ? COLORS[state.current.actor] : "#6e7c74";
    out += text(49, 795, label.toUpperCase(), 17, color, 800);
    out += text(49, 832, "Без общих ходов: действия идут по одному", 16, "#6e7c74", 600);
    return out;
  }

  function drawScales() {
    let out = '<g opacity=".8">' +
      path("M1008 249V319M966 265H1050M1008 249L1008 233", "none", "#e0c58f", 5, { "stroke-linecap": "round" }) +
      path("M974 266L956 292H992Z", "#c99d5c", "#765236", 2) +
      path("M1042 266L1024 292H1060Z", "#c99d5c", "#765236", 2) +
      path("M970 292Q974 308 984 292M1038 292Q1042 308 1052 292", "none", "#765236", 2) +
      circle(1008, 226, 11, "#d7b87f", "#765236", 2) +
      "</g>";
    return out;
  }

  function drawBench() {
    let out = '<g filter="url(#shadow)">' +
      rect(713, 253, 468, 26, "url(#wood-light)", "#684633", 5, { "stroke-width": 3 }) +
      rect(735, 279, 424, 110, "url(#wood)", "#563c2b", 4, { "stroke-width": 3 }) +
      rect(756, 291, 382, 86, "none", "#c1925e", 2, { "stroke-width": 2 }) +
      path("M774 389V422H824V389M1070 389V422H1120V389", "#80553a", "#563c2b", 3) +
      rect(682, 421, 533, 25, "url(#wood-light)", "#684633", 4, { "stroke-width": 3 }) +
      "</g>";
    out += line(775, 316, 1118, 316, "#b9824f", 2) + line(775, 349, 1118, 349, "#b9824f", 2);
    out += drawScales();
    return out;
  }

  function drawLectern() {
    return '<g filter="url(#shadow)">' +
      path("M492 430L631 430L655 471L637 506H501L480 470Z", "url(#wood-light)", "#765236", 3) +
      path("M507 505H632L617 650H520Z", "url(#wood)", "#684633", 3) +
      rect(523, 444, 94, 43, "#fffdf7", "#d0c4ae", 3, { "stroke-width": 1.5, transform: "rotate(-4 570 466)" }) +
      line(538, 458, 598, 453, "#c9c1b2", 1.5) + line(540, 469, 592, 464, "#c9c1b2", 1.5) +
      "</g>";
  }

  function drawBookshelf(state) {
    const x = 1084, y = 455;
    let out = '<g filter="url(#shadow)">' +
      rect(x, y, 148, 157, "#7b573d", "#553b2b", 7, { "stroke-width": 3 }) +
      rect(x + 9, y + 13, 130, 130, "#4e392d", "#382c23", 4, { "stroke-width": 2 }) +
      rect(x + 9, y + 72, 130, 7, "#c3935b", "#765236", 1, { "stroke-width": 2 }) +
      rect(x + 9, y + 139, 130, 7, "#c3935b", "#765236", 1, { "stroke-width": 2 }) +
      "</g>";
    const bookColors = ["#2e6d70", "#a65b3b", "#c79a54", "#51628a", "#7a5a35", "#5b7462"];
    bookColors.forEach(function (color, i) {
      const bx = x + 17 + i * 18;
      out += rect(bx, y + 20 + (i % 3) * 2, 14, 48, color, "#d2b686", 2, { "stroke-width": 1.2 });
      out += line(bx + 3, y + 30 + (i % 3) * 2, bx + 11, y + 30 + (i % 3) * 2, "#e4d1a9", 1);
      out += rect(bx, y + 87 + (i % 2) * 2, 14, 45, bookColors[(i + 2) % bookColors.length], "#d2b686", 2, { "stroke-width": 1.2 });
    });
    const search = state.last_search;
    const activeSearch = state.current && state.current.action === "search";
    const drawer = activeSearch ? ease(state.progress) : (search ? 1 : 0);
    const shift = drawer * 29;
    out += rect(x + 12 + shift, y + 80, 122, 42, "#6c4a34", "#412f24", 3, { "stroke-width": 2 });
    out += rect(x + 52 + shift, y + 94, 39, 8, "#d3b47a", "#755637", 3, { "stroke-width": 1 });
    if (search && !state.terminal) {
      const hits = search.search_result_refs || [];
      hits.slice(0, 3).forEach(function (ref, index) {
        const title = episode.record_catalogue[ref] ? episode.record_catalogue[ref].title : ref;
        const short = title.length > 22 ? title.slice(0, 21) + "…" : title;
        out += rect(x + 16, y + 17 + index * 37, 116, 31, "#fffdf6", "#cabfae", 3, { "stroke-width": 1, filter: "url(#paper-shadow)" });
        out += text(x + 22, y + 37 + index * 37, short, 11.5, "#4d5c54", 700);
      });
    }
    out += text(x + 74, y + 178, "КАТАЛОГ И КНИГИ", 15, "#655440", 800, { "text-anchor": "middle", "letter-spacing": .6 });
    return out;
  }

  function drawLawbook(state) {
    const bx = 835, by = 444;
    let p = 0;
    if (state.current && state.current.action === "read") p = ease(state.progress);
    else if (state.knowledge.B.some(function (ref) { return ref.startsWith("L_") || ref.startsWith("C_") || ref.startsWith("G_"); })) p = 1;
    let out = '<g filter="url(#paper-shadow)">' +
      path("M" + bx + " " + (by + 17) + "Q" + (bx + 67) + " " + (by - 2) + " " + (bx + 127) + " " + (by + 19) + "V" + (by + 142) + "Q" + (bx + 69) + " " + (by + 122) + " " + bx + " " + (by + 142) + "Z", "#f6edd9", "#8d7655", 2) +
      path("M" + (bx + 127) + " " + (by + 19) + "Q" + (bx + 181) + " " + (by - 2) + " " + (bx + 236) + " " + (by + 16) + "V" + (by + 139) + "Q" + (bx + 180) + " " + (by + 121) + " " + (bx + 127) + " " + (by + 142) + "Z", "#fffaf0", "#8d7655", 2) +
      line(bx + 127, by + 19, bx + 127, by + 141, "#b7a688", 2) +
      text(bx + 25, by + 44, "ЗАКОН", 18, "#69563b", 800) +
      text(bx + 151, by + 44, "ДЕЛА", 18, "#69563b", 800) +
      "</g>";
    const currentRead = state.current && state.current.action === "read";
    if (currentRead) {
      const page = ease(state.progress);
      out += path("M" + (bx + 126) + " " + (by + 22) + "Q" + (bx + 184) + " " + (by + 2 - 28 * page) + " " + (bx + 239) + " " + (by + 18) + "V" + (by + 140) + "Q" + (bx + 183) + " " + (by + 122) + " " + (bx + 126) + " " + (by + 142) + "Z",
        "#fffdf8", "#9b8666", 1.5, { transform: "skewY(" + (-7 * page) + ")", "data-motion": "book-page" });
      out += line(bx + 24, by + 64, bx + 105, by + 64, "#c5b99f", 2) + line(bx + 24, by + 78, bx + 107, by + 78, "#c5b99f", 2);
      out += line(bx + 149, by + 64, bx + 226, by + 64, "#c5b99f", 2) + line(bx + 149, by + 78, bx + 226, by + 78, "#c5b99f", 2);
    }
    const bOnlyLegal = state.knowledge.B.filter(function (ref) { return !state.knowledge.A.includes(ref) && state.visible_records[ref] && /^(L_|C_|G_)/.test(ref); });
    bOnlyLegal.slice(0, 3).forEach(function (ref, index) {
      out += rect(bx + 34 + index * 63, by + 107, 55, 22, ["#087f8c", "#4d8c74", "#ba8b43"][index], "#fffaf0", 2, { "stroke-width": 1.5 });
      out += text(bx + 61 + index * 63, by + 123, ({L_FA1:"s.1",L_FA2:"s.2",L_FA5:"s.5",C_IVEY74:"Ivey",C_GHOSH_HISTORY:"Ghosh",G_CRIMINAL:"Guide"}[ref] || ref), 10, "#fff", 800, { "text-anchor": "middle" });
    });
    out += text(bx + 119, by + 166, "РАБОТА B · ДО ПЕРЕДАЧИ A", 13, "#67746b", 700, { "text-anchor": "middle" });
    return out;
  }

  function drawEvidenceTable() {
    let out = '<g filter="url(#shadow)">' +
      path("M655 598H1218L1241 621V810H677Z", "url(#wood-light)", "#765236", 3, { "stroke-linejoin": "round" }) +
      path("M676 810H1224L1208 848H694Z", "#765038", "#563b2a", 3) +
      path("M708 847L699 870M1190 847L1201 870", "none", "#563b2a", 8, { "stroke-linecap": "round" }) +
      "</g>";
    out += text(693, 626, "ОБЩЕЕ РАБОЧЕЕ ДОСЬЕ", 16, "#fff5df", 800, { "letter-spacing": .7 });
    return out;
  }

  function paperLabel(record) {
    const kind = record.kind || "";
    const title = (record.title || "").toLowerCase();
    if (kind === "prosecution_allegation") return "ВЕРСИЯ ОБВИНЕНИЯ";
    if (kind === "defence_account") return "ВЕРСИЯ ВЛАДЕЛЬЦА";
    if (kind === "training_packet_limit") return "ПРЕДЕЛ УЧЕБНОГО ПАКЕТА";
    if (title.includes("demand")) return "ТРЕБОВАНИЕ · " + (episode.event_date || "");
    if (title.includes("earlier")) return "РАНЬШЕ ЗАЯВЛЕНО";
    if (title.includes("settlement")) return "СОГЛАШЕНИЕ";
    return record.title || record.id;
  }
  function paperSubline(record) {
    if (record.kind === "prosecution_allegation") return "не установленный факт";
    if (record.kind === "defence_account") return "конкурирующее объяснение";
    if (record.kind === "training_packet_limit") return "ограничение этого пакета";
    if (record.amount_gbp) return record.amount_gbp;
    return record.id || "источник";
  }
  function paperCard(record, x, y, color, small) {
    const w = small ? 150 : 220, h = small ? 57 : 70;
    let rows = [paperSubline(record)];
    if (record.id === "F_INSTRUCTION") rows = ["Указание завысить счёт"];
    if (record.id === "F_DEFENCE") rows = ["Ошибка юристов", "со слов владельца"];
    if (record.kind === "training_packet_limit") rows = ["Учебный пакет неполон"];
    if (record.amount_gbp) rows = [record.amount_gbp];
    let out = '<g filter="url(#paper-shadow)">' +
      rect(x + 3, y + 4, w, h, "#e7dfd1", "#c9bea9", 3) +
      rect(x, y, w, h, "#fffdf7", "#c7bdab", 3, { "stroke-width": 1.5 }) +
      rect(x, y, 7, h, color, color, 2) +
      text(x + 13, y + 19, paperLabel(record), small ? 8 : 11, "#4b564f", 800);
    rows.forEach(function (value, i) {
      out += text(x + 13, y + 43 + i * 18, value, small ? 11 : 17, color, 800);
    });
    return out + "</g>";
  }

  function documentRefState(state) {
    return state.knowledge.A.filter(function (ref) {
      const record = state.visible_records[ref];
      return record && !/^(L_|C_|G_)/.test(ref);
    });
  }
  function drawSharedPapers(state) {
    const current = state.current;
    const facts = documentRefState(state);
    if (state.terminal) return "";
    if (current && current.action === "submit") {
      const p = ease(state.progress);
      let out = "";
      facts.forEach(function (ref, index) {
        const x = lerp(704 + index * 5, 740 + index * 3, p);
        const y = lerp(650 + index * 5, 706 + index * 3, p);
        out += '<g transform="translate(' + x + ' ' + y + ')" data-motion="dossier-paper">' +
          paperCard(state.visible_records[ref], 0, 0, COLORS.A, true) + "</g>";
      });
      return out;
    }
    let out = "";
    const versions = ["F_INSTRUCTION", "F_DEFENCE"].filter(function (ref) { return facts.includes(ref); });
    versions.forEach(function (ref, index) {
      out += paperCard(state.visible_records[ref], 704 + index * 250, 646, ref === "F_INSTRUCTION" ? COLORS.C : COLORS.A, false);
    });
    if (!versions.length) {
      out += rect(704, 646, 460, 64, "#f6edda", "#d0c3aa", 6, { "stroke-width": 1.5, "stroke-dasharray": "5 5" });
      out += text(724, 685, "Версии появятся после доставки", 18, "#756c5b", 600);
    }
    const amounts = ["F_DEMAND", "F_EARLIER", "F_SETTLEMENT"].filter(function (ref) { return facts.includes(ref); });
    if (amounts.length) {
      out += rect(743, 276, 443, 132, "#fffdf7", "#b59a71", 5, { "stroke-width": 2, filter: "url(#paper-shadow)" });
      out += text(760, 298, "ТРЕБОВАНИЕ ОТ 31.08.2012 / СВЯЗАННЫЕ СУММЫ", 14, "#786345", 800);
      amounts.forEach(function (ref,index) {
        const record = state.visible_records[ref];
        const label = {F_DEMAND:"Требование",F_EARLIER:"Ранее заявлено",F_SETTLEMENT:"Соглашение"}[ref];
        out += text(760, 328 + index * 31, label + "  " + record.amount_gbp, 23, COLORS.D, 800);
      });
    }
    const gaps = ["F_GAP_INSTRUCTIONS", "F_GAP_DEBT"].filter(function (ref) { return facts.includes(ref); });
    if (gaps.length) {
      out += rect(704, 723, 460, 82, "#fff8e9", "#bca77f", 6, { "stroke-width": 1.5, filter: "url(#paper-shadow)" });
      out += text(721, 744, "ГРАНИЦЫ УЧЕБНОГО ПАКЕТА", 13, "#806948", 800);
      let rows=[];
      if (gaps.includes("F_GAP_INSTRUCTIONS")) rows.push("Нет исходных указаний.");
      if (gaps.includes("F_GAP_DEBT")) rows.push("Точный долг не указан.");
      else rows.push("О полном деле это не говорит.");
      rows.forEach(function(value,index){ out += text(721,767+index*23,value,20,"#554f43",650); });
    }
    return out;
  }

  function drawTransferPacket(state) {
    const event = state.current;
    if (state.progress >= 1) return "";
    if (!event || event.action !== "message" || !event.refs.length || !event.to.some(function (id) { return id === "A" || id === "B"; })) return "";
    const source = PERSON[event.actor];
    const progress = ease(state.progress);
    const color = COLORS[event.actor];
    let out = "";
    event.to.filter(function (id) { return id === "A" || id === "B"; }).forEach(function (recipient) {
      const target = recipient === "A" ? { x: 915, y: 680 } : { x: 1050, y: 520 };
      const point = { x: lerp(source[0] + 8, target.x, progress), y: lerp(source[1] + 4, target.y, progress) };
      out += '<g transform="translate(' + point.x + ' ' + point.y + ') rotate(' + ((1 - progress) * -10) + ')" data-motion="paper-transfer">';
      const layers = Math.min(event.refs.length, 3);
      for (let i = layers - 1; i >= 0; i -= 1) {
        out += rect(i * 3, i * 2, 78, 49, "#fffdf7", color, 2, { "stroke-width": 1.5, filter: "url(#paper-shadow)" });
      }
      out += "</g>";
    });
    return out;
  }

  function drawDossier(state) {
    const submission = state.current && state.current.action === "submit";
    const p = state.terminal ? 1 : (submission ? ease(state.progress) : 0);
    const x = lerp(460,694,p), y = lerp(665,642,p), w = lerp(220,535,p);
    const coverY = y + 18 - p * 19;
    let out = '<g filter="url(#shadow)">' +
      path("M"+x+" "+(y+31)+"H"+(x+w-24)+"L"+(x+w)+" "+(y+54)+"V"+(y+150)+"H"+x+"Z","#c8a268","#85633c",3) +
      path("M"+(x+9)+" "+(y+39)+"H"+(x+w-35)+"L"+(x+w-12)+" "+(y+62)+"V"+(y+140)+"H"+(x+9)+"Z","#fff5df","#c9ad7b",2) +
      path("M"+(x-4)+" "+coverY+"H"+(x+w-39)+"L"+(x+w+3)+" "+(coverY+29)+"V"+(coverY+lerp(59,160,p))+"H"+(x-4)+"Z","#a8794e","#67462f",3) +
      text(x+19,coverY+39,state.terminal ? "ДОСЬЕ ПОДАНО" : "ОБЩЕЕ ДОСЬЕ",state.terminal?26:20,"#fff6e5",800) + "</g>";
    if (state.terminal) {
      out += text(x+22,y+96,state.knowledge.A.length+" записей в досье",23,"#fff6e5",700);
      out += text(x+22,y+129,"Общий результат четырёх участников",20,"#fff6e5",600);
    } else if (state.knowledge.A.length) {
      out += text(x+25,y+107,state.knowledge.A.length+" полученных записей",16,p>.55?"#fff6e5":"#5d5749",700);
    } else out += text(x+25,y+107,"Пока пусто",16,"#6e756e",700);
    return out;
  }

  function drawCPU(state) {
    if (!state.terminal || !episode.verification || !episode.verification.score) return "";
    const score = episode.verification.score.pass_score || (episode.verification.score.passed_issues + "/" + episode.verification.score.total_issues);
    let out = rect(1015, 454, 211, 59, "#eff1e8", "#65766b", 7, { "stroke-width": 2, filter: "url(#paper-shadow)" });
    out += text(1120, 477, "CPU · АВТОРСКАЯ РУБРИКА", 13, "#54645a", 800, { "text-anchor": "middle" });
    out += text(1120, 502, "ДОСЬЕ " + score, 24, "#315c4d", 900, { "text-anchor": "middle" });
    return out;
  }

  function drawFinalNote(state) {
    if (!state.terminal) return "";
    const knowledge = (state.dossier && state.dossier.entries || []).find(function (entry) { return entry.issue === "knowledge"; });
    const unresolved = knowledge && knowledge.decision === "contested";
    let out = rect(719, 274, 486, 141, "#fff9ec", "#bba47b", 7, { "stroke-width": 2, filter:"url(#paper-shadow)" });
    out += text(741, 315, unresolved ? "Умысел остаётся спорным" : "Вывод зависит от записи", 28, "#594b3d", 800);
    out += text(741, 351, "Нужны исходные указания", 25, "#85633c", 700);
    out += text(741, 387, "В учебном пакете их нет", 20, "#756b5a", 650);
    return out;
  }

  function drawScene(timeMs) {
    const state = initialState(timeMs);
    const caption = state.current ? state.current.caption_ru : (state.terminal ? "A подаёт условный вывод · вердикт не выносится" : "Собрать обоснованное досье");
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 900" role="img" aria-label="Авторский courtroom replay">' + defs();
    out += rect(0, 0, 1280, 900, "#f5f1e7", "none", 0);
    out += rect(0, 108, 1280, 3, "#e2d9c8", "none", 0);
    out += text(34, 53, "Спорный счёт за уход", 36, "#273a33", 800);
    out += text(36, 84, "Собрать обоснованное досье", 21, "#64746b", 600);
    out += rect(825, 25, 420, 42, "#f1e8d8", "#d6c6a7", 18, { "stroke-width": 1.5 });
    out += text(1035, 52, "Авторский сценарий · не модельная партия", 18, "#72573d", 800, { "text-anchor": "middle" });
    out += drawTeam(state);
    out += rect(442, 132, 814, 69, "#fffdf7", "#e0d9ca", 14, { "stroke-width": 1.5 });
    out += text(466, 176, caption, 25, state.current ? COLORS[state.current.actor] : "#4c6057", 800);
    out += rect(442, 215, 814, 653, "#eee7d9", "#d9cdb8", 18, { "stroke-width": 2 });
    out += rect(460, 232, 778, 330, "#ddd2bd", "#c7b99f", 10, { "stroke-width": 1.5 });
    out += path("M474 553H1224", "none", "#b4a387", 3);
    out += drawBench();
    out += drawLectern();
    out += drawBookshelf(state);
    out += drawLawbook(state);
    out += drawEvidenceTable();
    out += drawSharedPapers(state);
    out += drawTransferPacket(state);
    out += drawDossier(state);
    out += drawFinalNote(state);
    out += drawCPU(state);
    out += rect(469, 823, 287, 28, "#f5efe2", "#d5c7ae", 5, { "stroke-width": 1 });
    out += text(481, 842, "Пределы относятся к учебному пакету", 13, "#6c6352", 700);
    out += "</svg>";
    return out;
  }

  function updateDetails() {
    const host = document.getElementById("details-content");
    const provenance = episode.provenance || {};
    let html = "<p class=\"source-meta\">Source ID: " + esc(episode.source_id) + " · " +
      esc(provenance.input_file || episode.episode_id) + " · SHA-256: " + esc(provenance.input_sha256 || "not recorded") +
      "</p><p class=\"source-meta\">AUTHOR_SCRIPTED_NOT_MODEL_EPISODE · CPU result: " +
      esc((episode.verification && episode.verification.score && episode.verification.score.pass_score) || "not available") +
      " · not a legal verdict</p>";
    episode.events.forEach(function (event) {
      html += "<article><h2>Action " + event.seq + " · " + esc(event.actor) + " · " + esc(event.action) + "</h2>" +
        "<p>Caption: " + esc(event.caption_ru) + "</p><pre>" + esc(JSON.stringify(event.source_event, null, 2)) + "</pre></article>";
    });
    host.innerHTML = html;
  }

  function seek(timeMs) {
    const target = clamp(Number(timeMs) || 0, 0, episode.duration_ms);
    currentTime = target;
    root.innerHTML = drawScene(target);
    const timeline = document.getElementById("timeline");
    const label = document.getElementById("time-label");
    if (timeline) timeline.value = String(Math.round(target / episode.duration_ms * 1000));
    if (label) label.textContent = fmtTime(target);
  }

  const replay = {
    durationMs: 0,
    ready: Promise.resolve(),
    seek: function (timeMs) { seek(timeMs); },
    loadEpisode: function (data) {
      validate(data);
      episode = data;
      replay.durationMs = data.duration_ms;
      const timeline = document.getElementById("timeline");
      if (timeline) timeline.max = "1000";
      updateDetails();
      seek(0);
    },
  };
  window.episodeReplay = replay;

  function stop() {
    if (frameHandle !== null) cancelAnimationFrame(frameHandle);
    frameHandle = null;
    document.getElementById("play-button").textContent = "Старт";
  }
  function tick(now) {
    currentTime = Math.min(replay.durationMs, playOrigin + now - playStart);
    seek(currentTime);
    if (currentTime >= replay.durationMs) stop(); else frameHandle = requestAnimationFrame(tick);
  }
  const ready = (async function () {
    const data = JSON.parse(document.getElementById("episode-json").textContent);
    replay.loadEpisode(data);
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).map(function (image) {
      return image.complete ? Promise.resolve() : new Promise(function (resolve) { image.addEventListener("load", resolve, { once: true }); image.addEventListener("error", resolve, { once: true }); });
    }));
  })();
  replay.ready = ready;

  if (!exportMode) {
    document.getElementById("play-button").addEventListener("click", function () {
      if (reducedMotion) return;
      if (frameHandle !== null) { stop(); return; }
      if (currentTime >= replay.durationMs) seek(0);
      playOrigin = currentTime;
      playStart = performance.now();
      document.getElementById("play-button").textContent = "Пауза";
      frameHandle = requestAnimationFrame(tick);
    });
    document.getElementById("timeline").addEventListener("input", function (event) {
      stop(); seek(Number(event.target.value) / 1000 * replay.durationMs);
    });
    if (reducedMotion) {
      document.getElementById("play-button").disabled = true;
      document.getElementById("play-button").title = "Automatic playback is disabled by reduced-motion preference.";
    }
  }
})();
