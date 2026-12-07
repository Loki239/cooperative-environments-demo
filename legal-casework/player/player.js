(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const FORMAT = "legal-casework-authored-walkthrough/v1";
  const ROLE_COLORS = { A: "#3266c9", B: "#087f8c", C: "#a96620" };
  const EXPECTED = [
    ["brief", "brief", 0, 3000],
    ["interviews_1", "interview_batch", 3000, 7000],
    ["interviews_2", "interview_batch", 7000, 11000],
    ["messages", "authored_messages", 11000, 15000],
    ["law_search", "law_search", 15000, 20000],
    ["case_search", "case_search", 20000, 25000],
    ["assemble", "assemble", 25000, 30000],
    ["final", "final_note", 30000, 36000]
  ];
  const root = document.getElementById("stage-root");
  const exportMode = new URLSearchParams(location.search).get("export") === "1";
  let episode = null;
  let currentTime = 0;
  let frameHandle = null;
  let playStart = 0;
  let playOrigin = 0;

  if (exportMode) document.body.classList.add("export-mode");

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }

  function attrs(values) {
    return Object.keys(values).map(function (key) {
      return " " + key + '="' + esc(values[key]) + '"';
    }).join("");
  }

  function el(tag, values, content) {
    return "<" + tag + attrs(values || {}) + ">" + (content || "") + "</" + tag + ">";
  }

  function rect(x, y, w, h, fill, stroke, rx, extra) {
    const a = { x: x, y: y, width: w, height: h, fill: fill || "none", rx: rx || 0 };
    if (stroke) a.stroke = stroke;
    if (extra) Object.keys(extra).forEach(function (key) { a[key] = extra[key]; });
    return el("rect", a, "");
  }

  function line(x1, y1, x2, y2, color, width, dash) {
    const a = { x1: x1, y1: y1, x2: x2, y2: y2, stroke: color, "stroke-width": width || 2, "stroke-linecap": "round" };
    if (dash) a["stroke-dasharray"] = dash;
    return el("line", a, "");
  }

  function path(d, fill, stroke, width, extra) {
    const a = { d: d, fill: fill || "none" };
    if (stroke) a.stroke = stroke;
    if (width) a["stroke-width"] = width;
    if (extra) Object.keys(extra).forEach(function (key) { a[key] = extra[key]; });
    return el("path", a, "");
  }

  function text(x, y, value, size, color, weight, extra) {
    const a = {
      x: x, y: y, fill: color || "#243630", "font-size": size || 22,
      "font-family": "Arial, Noto Sans, sans-serif", "font-weight": weight || 500
    };
    if (extra) Object.keys(extra).forEach(function (key) { a[key] = extra[key]; });
    return el("text", a, esc(value));
  }

  function multiline(x, y, lines, size, color, weight, gap, extra) {
    const a = {
      x: x, y: y, fill: color || "#243630", "font-size": size || 22,
      "font-family": "Arial, Noto Sans, sans-serif", "font-weight": weight || 500
    };
    if (extra) Object.keys(extra).forEach(function (key) { a[key] = extra[key]; });
    const spans = lines.map(function (value, index) {
      return el("tspan", { x: x, dy: index === 0 ? 0 : (gap || size * 1.25) }, esc(value));
    }).join("");
    return el("text", a, spans);
  }

  function wrapWords(value, maxLength) {
    const words = String(value || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let lineValue = "";
    words.forEach(function (word) {
      const next = lineValue ? lineValue + " " + word : word;
      if (lineValue && next.length > maxLength) {
        lines.push(lineValue);
        lineValue = word;
      } else {
        lineValue = next;
      }
    });
    if (lineValue) lines.push(lineValue);
    return lines;
  }

  function clamp(value, lo, hi) { return Math.max(lo, Math.min(hi, value)); }
  function smooth(value) {
    const t = clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function fmtSeconds(timeMs) { return (timeMs / 1000).toFixed(1) + " s"; }

  function fail(message) { throw new Error(message); }

  function validateEpisode(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) fail("Episode JSON must be an object.");
    if (data.format !== FORMAT) fail("Unsupported episode format. Expected " + FORMAT + ".");
    if (data.scenario_type !== "authored_illustration") fail("This renderer accepts authored legal-casework illustrations, not game logs.");
    if (typeof data.episode_id !== "string" || !data.episode_id.trim()) fail("episode_id must be a non-empty string.");
    if (data.duration_ms !== 36000) fail("This renderer supports a 36,000 ms presentation timeline.");
    if (!Array.isArray(data.events) || data.events.length !== EXPECTED.length) fail("Expected the eight authored walkthrough stages.");
    data.events.forEach(function (event, index) {
      const expected = EXPECTED[index];
      if (!event || event.id !== expected[0] || event.kind !== expected[1] ||
          event.start_ms !== expected[2] || event.end_ms !== expected[3]) {
        fail("Event order/timing is incompatible at stage " + expected[0] + ".");
      }
      if (typeof event.caption_ru !== "string" || !event.caption_ru.trim()) fail("Event " + expected[0] + " needs a caption_ru.");
      if (!Array.isArray(event.source_refs) || event.source_refs.length === 0) fail("Event " + expected[0] + " needs source_refs.");
    });
    const reports = data.witness_reports;
    const required = { W01: "R01", W02: "R02", W03: "R03", W04: "R04", W05: "R05", W06: "R06" };
    if (!Array.isArray(reports) || reports.length !== 6) fail("All six complete witness reports are required.");
    const seen = {};
    reports.forEach(function (report) {
      if (!report || !required[report.id] || seen[report.id]) fail("Unexpected or duplicate witness report.");
      if (report.report_id !== required[report.id] || typeof report.statement !== "string" || !report.statement.trim()) {
        fail(report.id + " must keep its complete prepared statement and report ID.");
      }
      if (!Array.isArray(report.summary_lines_ru) || !report.summary_lines_ru.length ||
          report.summary_lines_ru.some(function (line) { return typeof line !== "string" || line.length > 11; }) ||
          report.private_until_explicit_share !== true) fail(report.id + " needs a short summary and explicit privacy marker.");
      seen[report.id] = true;
    });
    Object.keys(required).forEach(function (id) { if (!seen[id]) fail("Missing witness report " + id + "."); });
    if (JSON.stringify(data.events[1].interviews) !== JSON.stringify([
      { actor: "A", witness_id: "W01", report_id: "R01" },
      { actor: "B", witness_id: "W03", report_id: "R03" },
      { actor: "C", witness_id: "W05", report_id: "R05" }
    ])) fail("The first montage must be W01(A), W03(B), W05(C).");
    if (JSON.stringify(data.events[2].interviews) !== JSON.stringify([
      { actor: "A", witness_id: "W02", report_id: "R02" },
      { actor: "B", witness_id: "W04", report_id: "R04" },
      { actor: "C", witness_id: "W06", report_id: "R06" }
    ])) fail("The second montage must be W02(A), W04(B), W06(C).");
    const messages = data.events[3].messages || [];
    if (data.events[3].author_scripted !== true || data.events[3].delivery_is_not_from_a_log !== true ||
        JSON.stringify(messages.map(function (m) { return [m.sender, m.recipient]; })) !== JSON.stringify([["A", "C"], ["B", "C"]])) {
      fail("The two messages must remain explicitly authored A→C and B→C events.");
    }
    if (JSON.stringify(data.events[4].document_ids) !== JSON.stringify(["LAW_WTR2", "LAW_WTR13", "LAW_WTR13A", "LAW_WTR16"]) ||
        JSON.stringify(data.events[4].actors) !== JSON.stringify(["C"])) {
      fail("C must retrieve the selected LAW provisions.");
    }
    if (JSON.stringify(data.events[5].queries) !== JSON.stringify([
      { actor: "A", document_ids: ["CASE_PIMLICO", "CASE_IWGB"] },
      { actor: "B", document_ids: ["CASE_UBER"] }
    ])) fail("CASE retrieval must assign Pimlico/IWGB to A and Uber to B.");
    const lawIds = (data.law_cards || []).map(function (card) { return card.id; }).sort();
    const caseIds = (data.case_cards || []).map(function (card) { return card.id; }).sort();
    if (JSON.stringify(lawIds) !== JSON.stringify(["LAW_WTR13", "LAW_WTR13A", "LAW_WTR16", "LAW_WTR2"].sort())) {
      fail("Four selected LAW cards with IDs and pinpoints are required.");
    }
    if (JSON.stringify(caseIds) !== JSON.stringify(["CASE_IWGB", "CASE_PIMLICO", "CASE_UBER"].sort())) {
      fail("Uber, Pimlico and IWGB/Deliveroo CASE cards are required.");
    }
    (data.law_cards || []).concat(data.case_cards || []).forEach(function (card) {
      if (!card.title || !Array.isArray(card.pinpoints) || !card.pinpoints.length) fail("Every legal card needs a title and pinpoints.");
    });
    if (!data.provenance || data.provenance.environment_simulation_used !== false ||
        data.provenance.native_episode_id !== null || data.provenance.model_run_id !== null) {
      fail("This authored packet cannot claim a simulation, native episode or model run.");
    }
    if (!data.outcome || data.outcome.legal_status !== "unresolved" || data.outcome.amount !== null) {
      fail("The final state must leave status unresolved and amount uncalculated.");
    }
    return true;
  }

  function eventById(id) {
    return episode.events.find(function (event) { return event.id === id; });
  }

  function completed(id, timeMs) {
    const event = eventById(id);
    return !!event && timeMs >= event.end_ms;
  }

  function progress(event, timeMs) {
    if (timeMs <= event.start_ms) return 0;
    if (timeMs >= event.end_ms) return 1;
    return smooth((timeMs - event.start_ms) / (event.end_ms - event.start_ms));
  }

  function activeEvent(timeMs) {
    let active = episode.events[0];
    episode.events.forEach(function (event) {
      if (timeMs >= event.start_ms) active = event;
    });
    return active;
  }

  function witnessInfo(id) {
    return episode.witness_reports.find(function (report) { return report.id === id; });
  }

  const folderPositions = {
    W01: [535, 260], W02: [651, 260], W03: [767, 260],
    W04: [535, 367], W05: [651, 367], W06: [767, 367]
  };
  const trayPositions = { A: [516, 520], B: [636, 520], C: [756, 520] };

  function interviewProgress(witnessId, timeMs) {
    for (let i = 1; i <= 2; i += 1) {
      const event = eventById("interviews_" + i);
      if (event.interviews.some(function (item) { return item.witness_id === witnessId; })) return { event: event, value: progress(event, timeMs) };
    }
    return null;
  }

  function defs() {
    return "<defs>" +
      '<filter id="soft-shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#28372f" flood-opacity=".15"/></filter>' +
      '<filter id="paper-shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#3d4035" flood-opacity=".18"/></filter>' +
      '<marker id="arrow-tip" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#6f8178"/></marker>' +
      "</defs>";
  }

  function person(x, y, actor) {
    const color = ROLE_COLORS[actor];
    return '<g aria-label="' + actor + ' lawyer">' +
      el("circle", { cx: x, cy: y, r: 18, fill: "#fffefa", stroke: color, "stroke-width": 5 }, "") +
      path("M" + x + " " + (y + 19) + " L" + x + " " + (y + 64), "none", color, 6, { "stroke-linecap": "round" }) +
      path("M" + (x - 24) + " " + (y + 34) + " Q" + x + " " + (y + 21) + " " + (x + 24) + " " + (y + 34), "none", color, 6, { "stroke-linecap": "round" }) +
      path("M" + x + " " + (y + 64) + " L" + (x - 20) + " " + (y + 91) + " M" + x + " " + (y + 64) + " L" + (x + 20) + " " + (y + 91), "none", color, 6, { "stroke-linecap": "round" }) +
      text(x, y + 119, actor + " · адвокат", 21, color, 700, { "text-anchor": "middle" }) +
      "</g>";
  }

  function envelope(x, y, color, label) {
    return '<g transform="translate(' + x + " " + y + ')">' +
      rect(0, 0, 48, 32, "#fffdf8", color, 5, { "stroke-width": 3, filter: "url(#paper-shadow)" }) +
      path("M2 4L24 19L46 4", "none", color, 2.5) +
      (label ? text(24, 53, label, 16, color, 700, { "text-anchor": "middle" }) : "") +
      "</g>";
  }

  function drawTeam(timeMs) {
    let out = rect(24, 174, 425, 660, "#fffefa", "#dce4df", 18, { "stroke-width": 2 });
    out += text(54, 213, "КОМАНДА", 21, "#52635c", 700, { "letter-spacing": 1.4 });
    out += el("circle", { cx: 237, cy: 405, r: 162, fill: "none", stroke: "#d8e0dc", "stroke-width": 2 }, "");
    out += person(237, 269, "A") + person(334, 416, "B") + person(140, 416, "C");
    out += line(54, 616, 419, 616, "#e1e7e3", 2);
    out += text(54, 648, "СВЯЗЬ КОМАНДЫ", 18, "#60716a", 700, { "letter-spacing": 1.1 });

    const ax = 105, bx = 236, cx = 367, ny = 744;
    out += line(ax, ny, bx, ny, "#adbbb5", 2.5);
    out += line(bx, ny, cx, ny, "#adbbb5", 2.5);
    out += line(ax, ny, cx, ny, "#adbbb5", 2.5);
    const messageEvent = eventById("messages");
    if (timeMs >= messageEvent.start_ms) {
      out += path("M" + ax + " " + ny + " Q236 687 " + cx + " " + ny, "none", ROLE_COLORS.A, 3,
        { "stroke-dasharray": "9 8", "marker-end": "url(#arrow-tip)" });
      out += path("M" + bx + " " + ny + " Q300 789 " + cx + " " + ny, "none", ROLE_COLORS.B, 3,
        { "stroke-dasharray": "9 8", "marker-end": "url(#arrow-tip)" });
      out += text(58, 682, "A → C · ЗАМЕНЫ", 15, ROLE_COLORS.A, 800);
      out += text(252, 682, "B → C · ТАРИФЫ", 15, ROLE_COLORS.B, 800);
      const p = progress(messageEvent, timeMs);
      const posA = quadraticPoint({ x: ax, y: ny }, { x: 236, y: 687 }, { x: cx, y: ny }, p);
      const posB = quadraticPoint({ x: bx, y: ny }, { x: 300, y: 789 }, { x: cx, y: ny }, p);
      if (p >= 1) {
        out += envelope(cx - 78, 790, ROLE_COLORS.A, "");
        out += envelope(cx + 18, 790, ROLE_COLORS.B, "");
      } else {
        out += envelope(posA.x - 24, posA.y - 17, ROLE_COLORS.A, "");
        out += envelope(posB.x - 24, posB.y - 17, ROLE_COLORS.B, "");
      }
    }
    [[ax, "A", ROLE_COLORS.A], [bx, "B", ROLE_COLORS.B], [cx, "C", ROLE_COLORS.C]].forEach(function (node) {
      out += el("circle", { cx: node[0], cy: ny, r: 15, fill: "#fff", stroke: node[2], "stroke-width": 5 }, "");
      out += text(node[0], ny + 40, node[1], 19, node[2], 700, { "text-anchor": "middle" });
    });
    return out;
  }

  function drawFolder(witness, timeMs) {
    const xy = folderPositions[witness.id];
    const call = interviewProgress(witness.id, timeMs);
    const opened = call ? call.value : 0;
    const full = timeMs >= (call ? call.event.end_ms : Infinity);
    const name = witness.name.split(" ")[0];
    let base = '<g>' +
      el("ellipse", { cx: xy[0] + 45, cy: xy[1] + 69, rx: 46, ry: 7, fill: "#6c5a40", opacity: ".16" }, "") +
      rect(xy[0], xy[1] + 16, 92, 54, "#d4ad69", "#9e7747", 5, { "stroke-width": 2 }) +
      path("M" + xy[0] + " " + (xy[1] + 27) + "L" + (xy[0] + 19) + " " + (xy[1] + 4) + "H" + (xy[0] + 49) + "L" + (xy[0] + 59) + " " + (xy[1] + 16) + "H" + (xy[0] + 92) + "V" + (xy[1] + 70) + "H" + xy[0] + "Z",
        "#e5c27f", "#9e7747", 2) +
      rect(xy[0] + 14, xy[1] + 32, 63, 24, "#fff8e9", "#c5a46b", 3, { "stroke-width": 1.5 }) +
      text(xy[0] + 45, xy[1] + 50, witness.id, 21, "#3d3a30", 800, { "text-anchor": "middle" }) +
      text(xy[0] + 45, xy[1] + 91, name, 16, "#5e5646", 600, { "text-anchor": "middle" });
    if (opened > 0) {
      base += path(
        "M" + (xy[0] + 4) + " " + (xy[1] + 28) + "L" + (xy[0] + 14) + " " + (xy[1] + 18) + "H" + (xy[0] + 78) + "L" + (xy[0] + 89) + " " + (xy[1] + 28),
        "none", "#8d693f", 2, { opacity: String(opened) }
      );
    }
    if (full) {
      base += rect(xy[0] + 26, xy[1] + 55, 43, 21, "#f7f5eb", ROLE_COLORS[witness.caller], 3, { "stroke-width": 2 });
      base += text(xy[0] + 47, xy[1] + 71, witness.report_id, 14, ROLE_COLORS[witness.caller], 700, { "text-anchor": "middle" });
    }
    base += "</g>";
    return base;
  }

  function paperPacket(x, y, color, id, summaryLines, opacity) {
    const lines = (summaryLines || []).slice(0, 2);
    return '<g data-motion-report="' + esc(id) + '" opacity="' + opacity + '">' +
      rect(x + 3, y + 5, 96, 62, "#e5ddcb", "#c9bea9", 3, { "stroke-width": 1, filter: "url(#paper-shadow)" }) +
      rect(x, y, 96, 62, "#fffdf7", "#c9bea9", 3, { "stroke-width": 1.5, filter: "url(#paper-shadow)" }) +
      rect(x, y, 8, 62, color, color, 2) +
      text(x + 17, y + 23, id, 17, "#3a4540", 800) +
      (lines[0] ? text(x + 14, y + 40, lines[0], 13, "#58645d", 600) : "") +
      (lines[1] ? text(x + 14, y + 55, lines[1], 13, "#58645d", 600) : "") +
      "</g>";
  }

  function drawWitnessWorkspace(timeMs) {
    let out = rect(482, 174, 774, 660, "#f3ead9", "#d8cbb1", 20, { "stroke-width": 2 });
    out += rect(501, 194, 383, 258, "#d7c6a9", "#b39b74", 11, { "stroke-width": 2 });
    out += rect(509, 201, 367, 38, "#77684d", "#66583f", 7, { "stroke-width": 2 });
    out += text(527, 229, "АРХИВ СВИДЕТЕЛЕЙ", 21, "#fff8e8", 700, { "letter-spacing": 1 });
    out += line(516, 338, 868, 338, "#aa9068", 4);
    episode.public_witness_roster.forEach(function (rosterItem) {
      const witness = witnessInfo(rosterItem.id);
      out += drawFolder(witness, timeMs);
    });

    out += rect(500, 476, 381, 304, "#bda983", "#9b845f", 13, { "stroke-width": 2 });
    ["A", "B", "C"].forEach(function (actor) {
      const xy = trayPositions[actor];
      const color = ROLE_COLORS[actor];
      out += rect(xy[0], xy[1], 111, 240, "#d9c5a1", color, 9, { "stroke-width": 3 });
      out += rect(xy[0] + 5, xy[1] + 6, 101, 34, "#fffaf0", color, 5, { "stroke-width": 2 });
      out += text(xy[0] + 55, xy[1] + 30, actor + " · ЛИЧНО", 19, color, 800, { "text-anchor": "middle" });
    });
    episode.witness_reports.forEach(function (witness) {
      const call = interviewProgress(witness.id, timeMs);
      const unlocked = timeMs >= call.event.end_ms;
      const actor = witness.caller;
      const actorSlot = trayPositions[actor];
      const row = witness.id === "W01" || witness.id === "W03" || witness.id === "W05" ? 0 : 1;
      const target = [actorSlot[0] + 7, actorSlot[1] + 51 + row * 89];
      if (unlocked) {
        out += paperPacket(target[0], target[1], ROLE_COLORS[actor], witness.id, witness.summary_lines_ru, 1);
      } else if (call.value > 0) {
        const source = folderPositions[witness.id];
        const fromX = source[0] - 2;
        const fromY = source[1] + 12;
        const x = lerp(fromX, target[0], call.value);
        const y = lerp(fromY, target[1], call.value);
        out += paperPacket(x, y, ROLE_COLORS[actor], witness.id, witness.summary_lines_ru, Math.min(1, call.value * 2.5));
      }
    });
    return out;
  }

  function drawLawBook(timeMs) {
    const event = eventById("law_search");
    const p = progress(event, timeMs);
    let out = '<g filter="url(#soft-shadow)">' +
      rect(908, 205, 132, 237, "#684735", "#4e3529", 11, { "stroke-width": 3 }) +
      rect(920, 218, 108, 210, "#f4ead2", "#d3bd93", 6, { "stroke-width": 2 }) +
      rect(908, 205, 17, 237, "#503526", "#432c21", 8, { "stroke-width": 2 }) +
      text(976, 269, "LAW", 32, "#684735", 800, { "text-anchor": "middle", "letter-spacing": 2 }) +
      line(942, 293, 1010, 293, "#ad9367", 2) +
      text(976, 321, "WTR", 20, "#684735", 700, { "text-anchor": "middle" }) +
      text(976, 354, "1998", 20, "#684735", 700, { "text-anchor": "middle" }) +
      "</g>";
    if (p > 0) {
      const flapW = 92 * p;
      out += rect(934, 366, flapW, 62, "#fffef8", "#cdbf9d", 4, { "stroke-width": 2, opacity: String(p) });
      if (p > .35) {
        out += line(943, 384, 1010, 384, "#cabf9f", 2, null);
        out += line(943, 397, 1002, 397, "#cabf9f", 2, null);
        out += line(943, 410, 1008, 410, "#cabf9f", 2, null);
      }
    }
    return out;
  }

  function drawCaseCabinet(timeMs) {
    const event = eventById("case_search");
    const p = progress(event, timeMs);
    let out = '<g filter="url(#soft-shadow)">' +
      rect(1064, 201, 169, 244, "#777b6d", "#535a50", 9, { "stroke-width": 3 }) +
      rect(1073, 210, 151, 34, "#454f49", "#3b433f", 5, { "stroke-width": 2 }) +
      text(1148, 235, "CASE", 21, "#fffdf7", 800, { "text-anchor": "middle", "letter-spacing": 2 });
    [0, 1, 2].forEach(function (index) {
      const y = 257 + index * 56;
      const drawerP = p > 0 ? clamp((p - index * .13) * 2.8, 0, 1) : 0;
      const shift = drawerP * 13;
      out += rect(1078 + shift, y, 141, 48, "#9ca08e", "#575f56", 4, { "stroke-width": 2 });
      out += rect(1128 + shift, y + 18, 42, 9, "#dfc58b", "#92794c", 4, { "stroke-width": 1 });
    });
    return out + "</g>";
  }

  function noteCard(x, y, w, h, color, id, label) {
    let out = rect(x, y, w, h, "#fffdf8", "#c9c0ad", 5, { "stroke-width": 1.5, filter: "url(#paper-shadow)" });
    out += rect(x, y, 8, h, color, color, 2);
    out += text(x + 16, y + 25, id, 17, color, 800);
    if (label) out += text(x + 122, y + 31, label, 16, "#3d4a44", 600);
    return out;
  }

  function drawDossier(timeMs) {
    const assembly = eventById("assemble");
    const p = progress(assembly, timeMs);
    if (timeMs < assembly.start_ms) {
      return '<g filter="url(#soft-shadow)">' +
        path("M894 590H1193L1237 628V815H894Z", "#c69f62", "#947142", 3, { "stroke-linejoin": "round" }) +
        path("M904 600H1189L1228 634V806H904Z", "#f7e8c7", "#c9ab72", 2, { "stroke-linejoin": "round" }) +
        rect(906, 608, 312, 44, "#ede0c2", "#d4c098", 5, { "stroke-width": 1.5 }) +
        text(924, 638, "ПУСТОЕ ДОСЬЕ", 22, "#594b34", 800, { "letter-spacing": 1 }) +
        text(922, 697, "Источники ещё не собраны", 18, "#78827b", 600) +
        line(922, 731, 1196, 731, "#d8cfbe", 1.5) +
        line(922, 764, 1167, 764, "#d8cfbe", 1.5) +
        line(922, 797, 1180, 797, "#d8cfbe", 1.5) +
        "</g>";
    }

    const t = smooth(p);
    const x = lerp(894, 493, t);
    const y = lerp(590, 193, t);
    const w = lerp(335, 744, t);
    const h = lerp(225, 626, t);
    const contentAlpha = clamp((p - 0.13) / 0.47, 0, 1);
    let out = '<g filter="url(#soft-shadow)">' +
      path("M" + x + " " + (y + 28) + "H" + (x + w - 61) + "L" + (x + w) + " " + (y + 66) + "V" + (y + h - 16) + "Q" + (x + w) + " " + (y + h) + " " + (x + w - 18) + " " + (y + h) + "H" + x + "Z",
        "#c69f62", "#947142", 3, { "stroke-linejoin": "round" }) +
      path("M" + (x + 12) + " " + (y + 38) + "H" + (x + w - 67) + "L" + (x + w - 12) + " " + (y + 71) + "V" + (y + h - 28) + "H" + (x + 12) + "Z",
        "#fff8e9", "#c9ab72", 2, { "stroke-linejoin": "round" }) +
      rect(x + 25, y + 50, w - 50, 49, "#ede0c2", "#d4c098", 7, { "stroke-width": 1.5 }) +
      "</g>";
    if (p < 0.24) {
      out += text(x + 42, y + 82, "РАБОЧЕЕ ДОСЬЕ", 22, "#594b34", 800, { "letter-spacing": 1, opacity: String(contentAlpha) });
      out += text(x + 44, y + 157, "Факты и источники собираются", 16, "#78827b", 600, { opacity: String(contentAlpha) });
      return out;
    }
    if (w < 700) {
      out += text(x + 38, y + 82, "РАБОЧЕЕ ДОСЬЕ", 24, "#594b34", 800, { "letter-spacing": 1, opacity: String(contentAlpha) });
      out += text(x + 38, y + 142, "Отчёты · нормы · дела", 19, "#52635c", 700, { opacity: String(contentAlpha) });
      out += line(x + 38, y + 164, x + w - 35, y + 164, "#d8caa9", 2);
      return out;
    }

    const titleSize = 31;
    out += text(x + 38, y + 83, "РАБОЧЕЕ ДОСЬЕ", titleSize, "#594b34", 800, { "letter-spacing": 1, opacity: String(contentAlpha) });
    out += text(x + w - 39, y + 82, "СЦЕНАРНЫЙ ПРИМЕР", 16, "#7b6950", 700, { "text-anchor": "end", opacity: String(contentAlpha) });

    const colY = y + 126;
    const colWidth = Math.max(164, (w - 112) / 3);
    const colXs = [x + 30, x + 41 + colWidth, x + 52 + 2 * colWidth];
    const titles = [
      { title: "ФАКТЫ", color: ROLE_COLORS.A },
      { title: "LAW", color: ROLE_COLORS.C },
      { title: "CASE", color: ROLE_COLORS.B }
    ];
    titles.forEach(function (item, index) {
      const cx = colXs[index];
      out += path("M" + cx + " " + (colY + 13) + "H" + (cx + colWidth - 8) + "V" + (colY + 136) + "H" + cx + "Z",
        "#fffdf7", item.color, 2, { "stroke-linejoin": "round", opacity: String(contentAlpha) });
      out += rect(cx, colY, colWidth - 8, 39, item.color, item.color, 5, { opacity: String(contentAlpha) });
      out += text(cx + 18, colY + 27, item.title, 21, "#fff", 800, { opacity: String(contentAlpha) });
    });

    const factsLines = ["W01–W06 · отчёты", "EX01–EX06 · записи"];
    factsLines.forEach(function (value, index) {
      out += text(colXs[0] + 14, colY + 72 + index * 32, value, 18, "#3d4b44", 700, { opacity: String(contentAlpha) });
      out += line(colXs[0] + 14, colY + 80 + index * 32, colXs[0] + colWidth - 23, colY + 80 + index * 32, "#e1e4dc", 1, null);
    });
    const lawLines = ["WTR 2 · статус", "WTR 13 / 13A · отпуск", "WTR 16 · оплата"];
    lawLines.forEach(function (value, index) {
      out += text(colXs[1] + 14, colY + 66 + index * 27, value, 17, "#3d4b44", 700, { opacity: String(contentAlpha) });
      out += line(colXs[1] + 14, colY + 72 + index * 27, colXs[1] + colWidth - 23, colY + 72 + index * 27, "#e1e4dc", 1, null);
    });
    const caseLines = ["Uber", "Pimlico", "IWGB / Deliveroo"];
    caseLines.forEach(function (value, index) {
      out += text(colXs[2] + 14, colY + 66 + index * 27, value, 17, "#3d4b44", 700, { opacity: String(contentAlpha) });
      out += line(colXs[2] + 14, colY + 72 + index * 27, colXs[2] + colWidth - 23, colY + 72 + index * 27, "#e1e4dc", 1, null);
    });

    if (timeMs >= 30000) {
      const finalEvent = eventById("final");
      const summaryLines = wrapWords(finalEvent.conditional_summary_ru, 55).slice(0, 2);
      const amountLabel = "СУММА: ______________ · " + String(finalEvent.amount_ru || "не рассчитана").replace(/^Сумма\s*/i, "");
      out += text(x + 35, y + 286, "ФАКТЫ → ИСТОЧНИКИ", 16, "#7b6950", 800, { "letter-spacing": 1 });
      out += text(x + 35, y + 303, "W01/W02 → Pimlico §§32–34", 18, "#354740", 700);
      out += text(x + 35, y + 331, "W03/W04 → Uber §§90–101", 18, "#354740", 700);
      out += text(x + 390, y + 303, "W05 / EX04–05 → WTR regs. 13/13A/16", 17, "#354740", 700);
      out += text(x + 390, y + 331, "Deliveroo §§69–71 · иной вопрос", 18, "#354740", 700);
      out += text(x + 35, y + 359, "Свой велосипед · свободный график · две реальные замены", 17, "#52635c", 700);
      out += line(x + 31, y + 370, x + w - 31, y + 370, "#d8caa9", 2);
      out += text(x + 35, y + 413, String(finalEvent.status_ru || "Статус не установлен").toUpperCase(), 25, "#354740", 800);
      out += multiline(x + 35, y + 457, summaryLines, 22, "#354740", 650, 30);
      out += text(x + 35, y + 548, amountLabel, 20, "#74582f", 800);
      out += text(x + 466, y + 548, String(finalEvent.court_outcome_ru || "Решения суда нет").toUpperCase(), 17, "#74582f", 800);
    }
    return out;
  }

  function quadraticPoint(p0, p1, p2, t) {
    return {
      x: (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * p1.x + t * t * p2.x,
      y: (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * p1.y + t * t * p2.y
    };
  }

  function movingDocument(id, from, to, p, color, label, actor, extraLabel) {
    if (p <= 0) return "";
    const t = smooth(p);
    const x = lerp(from[0], to[0], t);
    const y = lerp(from[1], to[1], t);
    const w = 132, h = 75;
    return '<g>' +
      rect(x, y, w, h, "#fffefa", "#c6bead", 5, { "stroke-width": 2, filter: "url(#paper-shadow)" }) +
      rect(x, y, 10, h, color, color, 2) +
      text(x + 19, y + 28, label, 19, "#34413b", 800) +
      text(x + 19, y + 53, extraLabel || actor, 15, color, 700) +
      "</g>";
  }

  function smallPage(from, to, p, color, heading, line1, line2) {
    if (p <= 0) return "";
    const t = smooth(p);
    const x = lerp(from[0], to[0], t);
    const y = lerp(from[1], to[1], t);
    return '<g>' +
      rect(x, y, 101, 54, "#fffdf7", "#bcb39e", 4, { "stroke-width": 1.5, filter: "url(#paper-shadow)" }) +
      rect(x, y, 7, 54, color, color, 2) +
      text(x + 13, y + 20, heading, 16, "#36433c", 800) +
      text(x + 13, y + 38, line1, 12, color, 800) +
      (line2 ? text(x + 13, y + 50, line2, 11, "#5e6a62", 700) : "") +
      "</g>";
  }

  function drawRetrievedDocuments(timeMs) {
    let out = "";
    if (timeMs >= 25000) return out;
    const lawEvent = eventById("law_search");
    const lp = progress(lawEvent, timeMs);
    const lawPages = [
      [[942, 374], [903, 458], "WTR 2", "C · статус", null],
      [[954, 382], [1010, 458], "WTR 13/A", "C · отпуск", null],
      [[972, 392], [1117, 458], "WTR 16", "C · оплата", null]
    ];
    lawPages.forEach(function (page) {
      out += smallPage(page[0], page[1], lp, ROLE_COLORS.C, page[2], page[3], page[4]);
    });
    const caseEvent = eventById("case_search");
    const cp = progress(caseEvent, timeMs);
    const casePages = [
      [[1080, 284], [903, 520], ROLE_COLORS.A, "Pimlico", "A · замены", null],
      [[1080, 340], [1010, 520], ROLE_COLORS.B, "Uber", "B · контроль", null],
      [[1080, 396], [1117, 520], ROLE_COLORS.A, "IWGB", "Иной правовой", "вопрос"]
    ];
    casePages.forEach(function (page) {
      out += smallPage(page[0], page[1], cp, page[2], page[3], page[4], page[5]);
    });
    return out;
  }

  function drawAssemblyMoves(timeMs) {
    const event = eventById("assemble");
    const p = progress(event, timeMs);
    if (timeMs < event.start_ms || p >= 0.88) return "";
    const t = smooth(p);
    const fade = String(clamp(1 - p / 0.88, 0, 1));
    const bundles = [
      { from: [565, 593], to: [574, 392], color: ROLE_COLORS.A, label: "EX01–EX06", tag: "ФАКТЫ" },
      { from: [960, 458], to: [820, 392], color: ROLE_COLORS.C, label: "WTR 2 / 13 / 16", tag: "LAW" },
      { from: [1167, 520], to: [1063, 392], color: ROLE_COLORS.B, label: "Pimlico / Uber", tag: "CASE" }
    ];
    let out = "";
    bundles.forEach(function (bundle) {
      const x = lerp(bundle.from[0], bundle.to[0], t);
      const y = lerp(bundle.from[1], bundle.to[1], t);
      out += '<g opacity="' + fade + '">' +
        rect(x, y, 132, 66, "#fffdf7", "#bcb39e", 4, { "stroke-width": 2, filter: "url(#paper-shadow)" }) +
        rect(x, y, 9, 66, bundle.color, bundle.color, 2) +
        text(x + 17, y + 27, bundle.label, 16, "#38463e", 800) +
        text(x + 17, y + 49, bundle.tag, 14, bundle.color, 800) +
        "</g>";
    });
    return out;
  }

  function drawScene(timeMs) {
    const active = activeEvent(timeMs);
    let out = rect(0, 0, 1280, 900, "#f7f6f2", null, 0);
    out += defs();
    out += rect(12, 18, 294, 48, "#e3efea", "#c8dcd3", 21, { "stroke-width": 1.5 });
    out += text(159, 51, episode.display_contract.authored_marker_ru, 29, "#285d51", 800, { "text-anchor": "middle" });
    out += text(318, 53, episode.title_ru, 31, "#253a32", 800);
    out += text(1224, 52, "England & Wales · 01.12.2023", 18, "#66756e", 600, { "text-anchor": "end" });
    out += rect(24, 80, 1232, 72, "#fffefa", "#e0e5e0", 12, { "stroke-width": 1.5 });
    out += rect(24, 80, 10, 72, "#087f8c", "#087f8c", 5);
    out += text(54, 124, active.caption_ru, 31, "#263a33", 700);
    out += drawTeam(timeMs);
    out += drawWitnessWorkspace(timeMs);
    out += drawLawBook(timeMs);
    out += drawCaseCabinet(timeMs);
    out += drawRetrievedDocuments(timeMs);
    out += drawDossier(timeMs);
    out += drawAssemblyMoves(timeMs);
    out += line(24, 853, 1256, 853, "#d8ded8", 1.5);
    out += text(40, 883, episode.display_contract.footer_ru, 20, "#4c6359", 700);
    out += text(1240, 883, "36 s · авторская постановка", 16, "#839089", 600, { "text-anchor": "end" });
    return '<svg xmlns="' + SVG_NS + '" viewBox="0 0 1280 900" role="img" aria-label="Сценарный пример юридического исследования" preserveAspectRatio="xMidYMid meet">' + out + "</svg>";
  }

  function availableReportIds(timeMs) {
    return episode.witness_reports.filter(function (report) {
      const event = eventById(report.reveal_event_id);
      return timeMs >= event.end_ms;
    }).map(function (report) { return report.id; });
  }

  function renderDetails(timeMs) {
    const pane = document.getElementById("details-content");
    if (!pane || exportMode || !episode) return;
    const revealed = availableReportIds(timeMs);
    let html = "";
    episode.witness_reports.filter(function (report) { return revealed.indexOf(report.id) >= 0; }).forEach(function (report) {
      html += "<article><h3>" + esc(report.id + " · " + report.name + " · " + report.caller) + "</h3>" +
        '<p class="source-meta">' + esc(report.report_id + " · " + report.source_ref) + "</p>" +
        "<p>" + esc(report.statement) + "</p></article>";
    });
    if (completed("law_search", timeMs)) {
      html += "<h2>LAW source cards</h2>";
      episode.law_cards.forEach(function (card) {
        html += "<article><h3>" + esc(card.id + " · " + card.title) + "</h3>" +
          '<p class="source-meta">' + esc(card.pinpoints.join("; ")) + "</p><p>" + esc(card.text) + "</p></article>";
      });
    }
    if (completed("case_search", timeMs)) {
      html += "<h2>CASE source cards</h2>";
      episode.case_cards.forEach(function (card) {
        html += "<article><h3>" + esc(card.id + " · " + card.title) + "</h3>" +
          '<p class="source-meta">' + esc(card.neutral_citation + " · " + card.pinpoints.join("; ")) + "</p>";
        card.paragraphs.forEach(function (paragraph) {
          html += "<p><strong>¶ " + esc(paragraph.number) + ".</strong> " + esc(paragraph.text) + "</p>";
        });
        html += "</article>";
      });
    }
    pane.innerHTML = html || "<p>Полные рассказы откроются после соответствующих авторских вызовов.</p>";
  }

  function render(timeMs) {
    currentTime = clamp(timeMs, 0, episode.duration_ms);
    root.innerHTML = drawScene(currentTime);
    renderDetails(currentTime);
    const slider = document.getElementById("seek-slider");
    const label = document.getElementById("time-label");
    if (slider) {
      slider.max = String(episode.duration_ms);
      slider.value = String(currentTime);
    }
    if (label) label.value = fmtSeconds(currentTime);
  }

  async function loadEpisode(data) {
    validateEpisode(data);
    episode = JSON.parse(JSON.stringify(data));
    currentTime = 0;
    render(0);
    await document.fonts.ready;
  }

  const replay = {
    durationMs: 0,
    ready: null,
    async seek(timeMs) {
      if (!episode) await replay.ready;
      if (typeof timeMs !== "number" || !Number.isFinite(timeMs) || timeMs < 0 || timeMs > episode.duration_ms) {
        throw new RangeError("seek(timeMs) accepts a finite value from 0 to durationMs.");
      }
      render(timeMs);
    },
    async loadEpisode(data) {
      await loadEpisode(data);
      replay.durationMs = episode.duration_ms;
    }
  };
  window.episodeReplay = replay;
  replay.ready = fetch("./walkthrough.en.json").then(function (response) {
    if (!response.ok) throw new Error("Cannot load walkthrough.en.json (" + response.status + ").");
    return response.json();
  }).then(function (data) {
    return replay.loadEpisode(data);
  }).then(function () {
    return document.fonts.ready;
  }).catch(function (error) {
    root.textContent = "Renderer initialization failed: " + error.message;
    throw error;
  });

  if (!exportMode) {
    const playButton = document.getElementById("play-toggle");
    const slider = document.getElementById("seek-slider");
    function stopPlayback() {
      if (frameHandle !== null) cancelAnimationFrame(frameHandle);
      frameHandle = null;
      if (playButton) playButton.textContent = "Воспроизвести";
    }
    function tick(now) {
      const value = playOrigin + (now - playStart);
      if (value >= replay.durationMs) {
        render(replay.durationMs);
        stopPlayback();
        return;
      }
      render(value);
      frameHandle = requestAnimationFrame(tick);
    }
    replay.ready.then(function () {
      if (playButton) playButton.textContent = "Воспроизвести";
    }).catch(function () {});
    if (slider) slider.addEventListener("input", function () {
      stopPlayback();
      replay.seek(Number(slider.value));
    });
    if (playButton) playButton.addEventListener("click", function () {
      if (frameHandle !== null) {
        stopPlayback();
        return;
      }
      if (currentTime >= replay.durationMs) replay.seek(0);
      playOrigin = currentTime;
      playStart = performance.now();
      playButton.textContent = "Пауза";
      frameHandle = requestAnimationFrame(tick);
    });
  }
}());
