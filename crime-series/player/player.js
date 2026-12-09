(function () {
  "use strict";

  const FORMAT = "crime-series-replay/v1";
  const COLORS = { A: "#3266c9", B: "#087f8c", C: "#a96620", D: "#8556a8" };
  const ROLE_LABEL = { A: "Lead", B: "Archive analyst", C: "Event reader", D: "Record reader" };
  const AGENT = { A: [220, 315], B: [344, 374], C: [220, 451], D: [96, 374] };
  const root = document.getElementById("stage-root");
  const exportMode = new URLSearchParams(location.search).get("export") === "1";
  const debugNoCaption = new URLSearchParams(location.search).get("debug-no-caption") === "1";
  let episode = null;
  let durationMs = 0;
  let currentTime = 0;
  let frameHandle = null;
  let playOrigin = 0;
  let playStart = 0;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (exportMode) document.body.classList.add("export-mode");
  if (debugNoCaption) document.body.classList.add("debug-no-caption");

  function esc(value) {
    return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function clamp(value, lo, hi) { return Math.max(lo, Math.min(hi, value)); }
  function ease(value) { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function fmtTime(value) { return (value / 1000).toFixed(1) + " s"; }
  function t(x, y, value, size, color, weight, anchor) {
    return `<text x="${x}" y="${y}" fill="${color || "#273a33"}" font-size="${size}" font-family="Arial, Noto Sans, sans-serif" font-weight="${weight || 600}"${anchor ? ` text-anchor="${anchor}"` : ""}>${esc(value)}</text>`;
  }
  function textLines(x, y, lines, size, color, gap, weight, anchor) {
    return `<text x="${x}" y="${y}" fill="${color || "#273a33"}" font-size="${size}" font-family="Arial, Noto Sans, sans-serif" font-weight="${weight || 600}"${anchor ? ` text-anchor="${anchor}"` : ""}>${lines.map((line, i) => `<tspan x="${x}" dy="${i ? gap : 0}">${esc(line)}</tspan>`).join("")}</text>`;
  }
  function rect(x, y, w, h, fill, stroke, rx, width, extra) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx || 0}" fill="${fill || "none"}" stroke="${stroke || "none"}" stroke-width="${width || 0}" ${extra || ""}/>`;
  }
  function line(x1, y1, x2, y2, color, width, dash) {
    return `<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${color}" stroke-width="${width || 2}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
  }
  function path(d, color, width, fill, extra) {
    return `<path d="${d}" fill="${fill || "none"}" stroke="${color || "none"}" stroke-width="${width || 0}" stroke-linecap="round" stroke-linejoin="round" ${extra || ""}/>`;
  }
  function circle(x, y, r, fill, stroke, width) {
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill || "none"}" stroke="${stroke || "none"}" stroke-width="${width || 0}"/>`;
  }
  function roleName(actor) { return (episode.roles[actor] && episode.roles[actor].label) || ROLE_LABEL[actor] || actor; }
  function groupForCase(caseId) {
    return Object.entries(episode.labels.groups).find(([, group]) => group.cases.includes(caseId)) || [];
  }
  function captionFor(timeMs) {
    if (timeMs < 2500) return "Identify one incident file and its documented group.";
    if (timeMs < 8000) return "A requests reports as B, C and D inspect at the same time.";
    if (timeMs < 17000) return "B, C and D broadcast their summaries; originals stay in their folders.";
    if (timeMs < 22000) return "After the reports arrive, A submits the case and group from the record.";
    const pair = episode.selected_pair;
    const caseName = episode.labels.cases[pair.case_id] || pair.case_id;
    const group = episode.labels.groups[pair.group_id];
    const groupName = group ? group.name : pair.group_id;
    return `Recorded submission: ${pair.case_id} · ${caseName} / ${pair.group_id} · ${groupName}.`;
  }
  function drawPerson(actor, sending) {
    const [x, y] = AGENT[actor];
    const color = COLORS[actor];
    const shortRole = { A: "Lead", B: "Archive", C: "Event", D: "Record" }[actor];
    const label = `${actor} · ${shortRole}`;
    const arm = sending ? -7 : 18;
    const shape = `<circle cx="${x}" cy="${y - 32}" r="13"/><path d="M${x} ${y - 19}v-10"/><rect x="${x - 12}" y="${y - 10}" width="24" height="35" rx="10"/><path d="M${x - 11} ${y - 2}l-17 18m39-18 17 ${arm}M${x - 6} ${y + 25}l-8 23m20-23 8 23"/>`;
    return `<g class="person" data-actor="${actor}" stroke="${color}" stroke-width="3.3" fill="#fff" stroke-linecap="round" stroke-linejoin="round">${shape}</g>${t(x, y + 71, label, 18, color, 750, "middle")}`;
  }
  function quadratic(start, control, end, p) {
    const q = 1 - p;
    return { x: q * q * start.x + 2 * q * p * control.x + p * p * end.x,
      y: q * q * start.y + 2 * q * p * control.y + p * p * end.y };
  }
  function envelopeAt(sender, recipient, p, color, deliveryId) {
    const s = AGENT[sender], r = AGENT[recipient];
    const start = { x: s[0], y: s[1] - 4 }, end = { x: r[0], y: r[1] - 2 };
    const control = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 - (sender < recipient ? 38 : -38) };
    const point = quadratic(start, control, end, ease(p));
    let out = path(`M${start.x} ${start.y}Q${control.x} ${control.y} ${end.x} ${end.y}`, color, 2.4, "none", `stroke-dasharray="7 7" opacity=".55"`);
    out += `<g data-motion="envelope-${deliveryId}" transform="translate(${point.x} ${point.y})"><rect x="-14" y="-10" width="28" height="20" rx="3" fill="#fff" stroke="${color}" stroke-width="2.3"/><path d="m-13-9 13 10 13-10" fill="none" stroke="${color}" stroke-width="1.8"/></g>`;
    return out;
  }
  function drawMessages(timeMs) {
    let out = "";
    episode.message_events.forEach((event, eventIndex) => {
      const readRequest = event.sent_at_trace_tick === 1;
      const start = readRequest ? 2500 : 8000;
      const end = readRequest ? 8000 : 17000;
      if (timeMs < start || timeMs >= end) return;
      const progress = (timeMs - start) / (end - start);
      event.recipients.forEach((recipient, recipientIndex) => {
        out += envelopeAt(event.sender, recipient, progress, COLORS[event.sender], `${eventIndex}-${recipientIndex}`);
      });
    });
    return out;
  }
  function drawTeam(timeMs) {
    let out = rect(28, 215, 380, 624, "#fffdf8", "#e0d9ca", 16, 1.5);
    out += t(48, 246, "TEAM + CHAT", 19, "#43584e", 800);
    const ring = [AGENT.A, AGENT.B, AGENT.C, AGENT.D];
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      out += path(`M${p[0]} ${p[1]}Q${(p[0] + q[0]) / 2 + (p[1] < q[1] ? 13 : -13)} ${(p[1] + q[1]) / 2} ${q[0]} ${q[1]}`, "#c2d0cb", 2, "none");
    });
    const activeSenders = new Set();
    if (timeMs >= 2500 && timeMs < 8000) activeSenders.add("A");
    if (timeMs >= 8000 && timeMs < 17000) ["B", "C", "D"].forEach((actor) => activeSenders.add(actor));
    out += drawPerson("A", activeSenders.has("A"));
    out += drawPerson("B", activeSenders.has("B"));
    out += drawPerson("C", activeSenders.has("C"));
    out += drawPerson("D", activeSenders.has("D"));
    out += drawMessages(timeMs);
    out += t(48, 550, "THREE JOINT TICKS", 20, "#43584e", 800);
    const ticks = [
      { number: "1", symbols: ["✉", "▤", "▤", "▤"], caption: "ask · 3 reads" },
      { number: "2", symbols: ["·", "✉", "✉", "✉"], caption: "3 reports" },
      { number: "3", symbols: ["✓", "·", "·", "·"], caption: "submit" },
    ];
    ticks.forEach((tick, tickIndex) => {
      const x = 43 + tickIndex * 119;
      const jointStart = [2500, 8000, 17000][tickIndex];
      const active = timeMs >= jointStart;
      out += rect(x, 574, 108, 146, active ? "#f4f7f3" : "#faf9f5", active ? "#91a89b" : "#ddd8ca", 10, 1.5);
      out += t(x + 54, 604, `TICK ${tick.number}`, 17, "#45584e", 800, "middle");
      tick.symbols.forEach((symbol, roleIndex) => {
        const px = x + 17 + roleIndex * 23;
        out += rect(px, 620, 19, 28, COLORS[ACTORS[roleIndex]], "#fff", 4, 1);
        out += t(px + 9.5, 640, symbol, 17, "#fff", 800, "middle");
      });
      out += t(x + 54, 683, tick.caption, 14, "#617068", 650, "middle");
    });
    out += t(48, 760, "One shared chat · all four members", 16, "#65766d", 600);
    out += t(48, 785, "Dotted routes + envelopes · recorded sends", 16, "#65766d", 600);
    out += t(48, 814, timeMs >= 8000 && timeMs < 17000 ? "A's request reaches B/C/D after their reads" : "4 sends · 12 recipient copies", 15, "#425a50", 800);
    return out;
  }
  const ACTORS = ["A", "B", "C", "D"];

  function archiveFile(caseId, idx, timeMs, highlight) {
    const open = ease((timeMs - 2500) / 5500);
    const row = Math.floor(idx / 2), col = idx % 2;
    const x = 468 + col * 155;
    const y = 304 + row * 74 + open * 13;
    const caseName = episode.labels.cases[caseId] || caseId;
    const edge = highlight ? "#2b8a63" : "#9b8a68";
    let out = `<g data-motion="archive-file-${caseId}" transform="translate(${x} ${y})">`;
    out += rect(0, 0, 139, 62, highlight ? "#e4f2e7" : "#f6edd8", edge, 6, highlight ? 3.5 : 1.5);
    out += rect(8, -8, 39, 12, highlight ? "#78ae8e" : "#c7a86f", edge, 3, 1);
    const revealed = timeMs >= 8000;
    out += t(10, 23, revealed ? caseId : `FILE ${idx + 1}`, 15, "#5c4c36", 800);
    out += textLines(10, 43, revealed ? wrapText(caseName, 15).slice(0, 2) : ["Closed record"], 14, "#4e6258", 14, 650);
    if (highlight) out += rect(97, 4, 34, 18, "#2b8a63", "#2b8a63", 8, 1) + t(114, 17, episode.selected_pair.group_id, 11, "#fff", 800, "middle");
    out += "</g>";
    const coverP = ease((timeMs - 2500) / 5500);
    if (timeMs < 8000) {
      out += `<g data-motion="archive-cover-${caseId}" transform="translate(${x} ${y}) rotate(${-31 * coverP} 0 0)">${rect(0, 0, 139, 62, "#c6aa75", "#9b8a68", 6, 1.5)}${t(10, 39, `FILE ${idx + 1}`, 17, "#55462f", 750)}</g>`;
    }
    return out;
  }
  function drawArchive(timeMs) {
    let out = rect(450, 242, 332, 307, "#d8d0bc", "#a99d84", 12, 2);
    out += rect(460, 254, 312, 34, "#6e775f", "#4e5d49", 8, 2);
    out += t(475, 278, "SIX-FILE ARCHIVE", 20, "#fff7e6", 800);
    out += t(765, 278, "B ONLY", 15, "#e9dcc0", 800, "end");
    const caseIds = Object.keys(episode.labels.cases).sort();
    caseIds.forEach((caseId, index) => {
      const highlight = timeMs >= 22000 && episode.result.team_reward === 1 && episode.labels.groups[episode.selected_pair.group_id].cases.includes(caseId);
      out += archiveFile(caseId, index, timeMs, highlight);
    });
    const read = timeMs >= 8000;
    if (read) {
      out += rect(464, 528, 302, 1, "#b3a68d", "none", 0, 0);
      out += t(468, 545, "PRIVATE TO B", 14, COLORS.B, 850);
    }
    return out;
  }
  function drawFolder(actor, x, y, timeMs) {
    const privateReadout = episode.private_readouts[actor];
    const progress = ease((timeMs - 2500) / 5500);
    const shown = timeMs >= 8000;
    const color = COLORS[actor];
    let out = `<g data-motion="folder-base-${actor}">`;
    out += rect(x, y + 26, 174, 195, "#e2d5b8", "#9f8961", 8, 1.5);
    out += rect(x + 12, y + 37, 150, 169, "#fffdf7", "#c5b99f", 3, 1);
    out += t(x + 22, y + 61, `${actor} · PRIVATE`, 17, color, 850);
    if (shown) {
      out += textLines(x + 22, y + 100, wrapText(privateReadout.summary, 19), 17, "#40584d", 22, 700);
      out += line(x + 22, y + 170, x + 140, y + 170, "#b9c7bf", 1.4);
      out += line(x + 22, y + 181, x + 128, y + 181, "#b9c7bf", 1.4);
    }
    out += "</g>";
    if (timeMs < 8000) {
      out += `<g data-motion="folder-cover-${actor}" transform="rotate(${14 * progress} ${x + 5} ${y + 28})">`;
      out += rect(x + 18, y + 13, 61, 22, actor === "C" ? "#769b8f" : "#9a8159", actor === "C" ? "#4d7467" : "#785f3c", 5, 1.5);
      out += rect(x, y + 26, 174, 195, actor === "C" ? "#769b8f" : "#9a8159", actor === "C" ? "#4d7467" : "#785f3c", 8, 2);
      out += t(x + 87, y + 133, `PACKET ${actor}`, 18, "#fff8e9", 850, "middle");
      out += "</g>";
    }
    return out;
  }
  function wrapText(value, width) {
    const words = String(value).split(/\s+/);
    const lines = [];
    let lineValue = "";
    words.forEach((word) => {
      const next = lineValue ? lineValue + " " + word : word;
      if (lineValue && next.length > width) { lines.push(lineValue); lineValue = word; }
      else lineValue = next;
    });
    if (lineValue) lines.push(lineValue);
    return lines;
  }
  function drawWitnessFolders(timeMs) {
    let out = t(817, 245, "TWO WITNESS PACKETS", 19, "#43584e", 800);
    out += drawFolder("C", 809, 259, timeMs);
    out += drawFolder("D", 1009, 259, timeMs);
    return out;
  }
  function drawTray(timeMs) {
    const delivered = timeMs >= 17000;
    const arriving = timeMs >= 15800 && timeMs < 17000;
    let out = path("M820 552H1228L1208 676H840Z", "#795f3e", 3, "#c8ad7b");
    out += rect(836, 567, 376, 93, "#f8f2e4", "#9b815b", 4, 1.5);
    out += t(848, 590, "SHARED RECEIVING TRAY", 18, "#5a4935", 850);
    if (arriving) {
      const progress = ease((timeMs - 15800) / 1200);
      ["B", "C", "D"].forEach((sender, index) => {
        const x = 847 + index * 121;
        const y = 601;
        const offsetX = 28 * (1 - progress);
        const offsetY = -82 * (1 - progress);
        out += `<g data-motion="arriving-copy-${sender}" transform="translate(${offsetX} ${offsetY})">`;
        out += rect(x, y, 112, 50, "#fffdf8", "#a99d88", 4, 1.4);
        out += path(`M${x + 2} ${y + 3}L${x + 56} ${y + 30}L${x + 110} ${y + 3}`, "#b2aa99", 1.4);
        out += "</g>";
      });
      out += t(848, 642, "Three report copies arrive at the next observation", 16, "#65766d", 700);
    } else if (!delivered) {
      out += t(848, 628, "No report copies have arrived yet", 19, "#718078", 650);
    } else {
      const copyRows = [
        { sender: "B", lines: episode.private_readouts.B.copy_lines },
        { sender: "C", lines: episode.private_readouts.C.copy_lines },
        { sender: "D", lines: episode.private_readouts.D.copy_lines },
      ];
      copyRows.forEach((item, index) => {
        const x = 847 + index * 121;
        const y = 601;
        out += `<g data-motion="delivered-copy-${item.sender}" transform="translate(${lerp(32, 0, ease((timeMs - 15800) / 1200))} ${lerp(-38, 0, ease((timeMs - 15800) / 1200))})">`;
        out += rect(x, y, 112, 50, "#fffdf8", COLORS[item.sender], 4, 2);
        out += t(x + 8, y + 17, `COPY · ${item.sender}`, 13, COLORS[item.sender], 850);
        out += textLines(x + 8, y + 34, item.lines.slice(0, 2), 10.5, "#43574d", 12, 650);
        out += "</g>";
      });
    }
    return out;
  }
  function drawConclusion(timeMs) {
    const submitted = timeMs >= 17000;
    const progress = ease((timeMs - 17000) / 5000);
    const pair = episode.selected_pair;
    const caseName = episode.labels.cases[pair.case_id] || pair.case_id;
    const group = episode.labels.groups[pair.group_id];
    const groupName = group ? group.name : pair.group_id;
    let out = rect(456, 574, 340, 250, "#dcd3c0", "#ad9c7e", 12, 2);
    out += t(474, 606, "CONCLUSION FORM", 20, "#5b4b37", 850);
    out += `<g data-motion="conclusion-sheet" transform="translate(${38 * progress} ${10 * progress}) rotate(${-1.1 * progress} 620 690)">`;
    out += rect(474, 620, 290, 183, "#fffdf8", "#c2b9a7", 4, 1.4);
    out += line(494, 648, 742, 648, "#bec8c1", 1.5);
    out += line(494, 659, 722, 659, "#d2d7d1", 1.2);
    if (submitted) {
      out += t(494, 693, `${pair.case_id} · ${caseName}`, 19, COLORS.A, 800);
      out += t(494, 725, `${pair.group_id} · ${groupName}`, 19, COLORS.A, 800);
      out += line(494, 740, 742, 740, "#bec8c1", 1.5);
      out += t(494, 770, "Submitted by A", 17, "#5d6e65", 700);
    } else {
      out += t(494, 693, "Incident: __________", 17, "#758178", 600);
      out += t(494, 725, "Group: ______________", 17, "#758178", 600);
      out += line(494, 740, 742, 740, "#bec8c1", 1.5);
      out += t(494, 770, "Not submitted", 17, "#758178", 650);
    }
    out += "</g>";
    const stampY = -14 * (1 - progress);
    out += `<g data-motion="submission-stamp" transform="translate(0 ${stampY})">`;
    out += rect(678, 762, 90, 37, submitted ? "#d5a39a" : "#c8ad7b", submitted ? "#9d4c43" : "#765e3e", 5, 2);
    out += t(723, 787, submitted ? "FILED" : "STAMP", 17, submitted ? "#8c3d37" : "#fff9ec", 900, "middle");
    out += "</g>";
    if (timeMs >= 22000) {
      const reward = episode.result.team_reward;
      out += rect(478, 810, 294, 1, "#c7baa0", "none", 0, 0);
      out += t(484, 820, `SAVED TEAM REWARD · ${reward}/1`, 20, reward === 1 ? "#27724f" : "#8d4a3f", 850);
    }
    return out;
  }
  function drawScene(timeMs) {
    const caption = captionFor(timeMs);
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 900" role="img" aria-label="Recorded CRIME001 episode replay">';
    out += rect(0, 0, 1280, 900, "#f5f1e7", "none", 0, 0);
    out += t(34, 52, "A Series or a Coincidence?", 38, "#273a33", 850);
    out += t(36, 83, "Identify the incident file and its documented group", 22, "#64746b", 650);
    out += rect(955, 25, 289, 43, "#f1e8d8", "#d6c6a7", 18, 1.5);
    out += t(1099, 53, "CPU DEMONSTRATION · SAVED RECORD", 13, "#72573d", 850, "middle");
    out += rect(32, 111, 1216, 74, "#fffdf7", "#e0d9ca", 14, 1.5);
    out += `<g class="caption">${textLines(58, 156, wrapText(caption, 88).slice(0, 2), 25, "#344c41", 30, 800)}</g>`;
    out += drawTeam(timeMs);
    out += rect(430, 215, 822, 624, "#eee7d9", "#d9cdb8", 18, 2);
    out += rect(448, 229, 786, 595, "#e5dcc9", "#c7b99f", 10, 1.5);
    out += drawArchive(timeMs);
    out += drawWitnessFolders(timeMs);
    out += drawTray(timeMs);
    out += drawConclusion(timeMs);
    if (timeMs >= 17000) {
      const copies = episode.message_events.filter((event) => event.sent_at_trace_tick === 2);
      const target = episode.selected_pair.case_id;
      const group = episode.labels.groups[episode.selected_pair.group_id];
      const deliveredCase = copies.some((event) => event.sender === "C" || event.sender === "D");
      if (deliveredCase) {
        out += rect(814, 687, 402, 86, "#eef3ed", "#acb8a9", 9, 1.5);
        out += t(832, 710, "A CAN NOW READ THE SHARED REPORTS", 16, "#53665a", 850);
        out += t(832, 738, `CASE · ${target} · ${episode.labels.cases[target]}`, 17, "#315d47", 800);
        out += t(832, 762, `GROUP · ${episode.selected_pair.group_id} · ${group.name}`, 17, "#315d47", 800);
      }
    }
    const jointLabel = timeMs < 2500 ? "Before the first joint tick" : `Joint tick ${timeMs < 8000 ? "1" : timeMs < 17000 ? "2" : "3"}`;
    out += t(34, 873, `${jointLabel} · messages arrive at the next observation`, 16, "#718078", 650);
    out += "</svg>";
    return out;
  }

  function renderDetails() {
    const host = document.getElementById("details-content");
    const provenance = episode.provenance || {};
    let html = `<p class="source-meta">${esc(episode.source_id)} · ${esc(episode.environment_version)} · ${esc(provenance.source_record_file)} · record index ${episode.record_index} · SHA-256 ${esc(provenance.selected_record_sha256)}</p>`;
    html += `<p class="source-meta">CPU local-policy demonstration · no model inference or environment simulation during playback. The saved episode has ${episode.message_events.length} sends and ${episode.message_events.reduce((sum, item) => sum + item.recipients.length, 0)} recipient deliveries.</p>`;
    html += `<p class="source-meta">There is no saved post-submission snapshot. The final pair below comes from A's recorded submit_conclusion arguments; the reward comes from the saved episode result.</p>`;
    episode.actions_by_tick.forEach((row) => {
      html += `<article><div class="tick-head">Joint tick ${row.trace_tick} · observation round ${row.observation_round}</div>`;
      for (const actor of ["A", "B", "C", "D"]) {
        const call = row.actions[actor];
        html += `<p><strong style="color:${COLORS[actor]}">${actor} · ${esc(roleName(actor))}</strong> — ${esc(call.id)}`;
        if (call.args && Object.keys(call.args).length) html += ` · <code>${esc(JSON.stringify(call.args))}</code>`;
        html += `</p>`;
      }
      row.actions && episode.message_events.filter((event) => event.sent_at_trace_tick === row.trace_tick).forEach((event) => {
        html += `<blockquote><strong>${event.sender} → ${event.recipients.join(", ")}</strong><br>${esc(event.text)}<div class="delivery">Sent at tick ${event.sent_at_trace_tick}; delivered before observation round ${event.delivery_at_observation_round} / trace tick ${event.delivery_at_trace_tick}.</div></blockquote>`;
      });
      html += `</article>`;
    });
    html += `<article><div class="tick-head">Source summaries shown in the scene</div>`;
    ["B", "C", "D"].forEach((actor) => {
      const readout = episode.private_readouts[actor];
      html += `<p><strong style="color:${COLORS[actor]}">${actor} only · ${esc(roleName(actor))}</strong></p><blockquote>${esc(readout.source_text)}</blockquote>`;
    });
    html += `</article>`;
    host.innerHTML = html;
  }
  function validate(data) {
    if (!data || data.format !== FORMAT || !Array.isArray(data.actions_by_tick) || data.actions_by_tick.length !== 3) {
      throw new Error("Unsupported episode format. Prepare a CRIME001 episodes.json record with prepare.py.");
    }
    if (!data.labels || !data.labels.cases || !data.labels.groups || !data.private_readouts || !data.message_events || !data.selected_pair || !data.result) {
      throw new Error("Episode is missing case labels, private readouts, messages, selected pair, or result.");
    }
    if (!Number.isFinite(data.duration_ms) || data.duration_ms !== 26000) throw new Error("Supported timeline duration is 26000 ms.");
  }
  function seek(timeMs) {
    if (!Number.isFinite(timeMs)) throw new Error("seek(timeMs) requires a finite number.");
    currentTime = clamp(timeMs, 0, durationMs);
    root.innerHTML = drawScene(currentTime);
    const slider = document.getElementById("timeline");
    const label = document.getElementById("time-label");
    if (slider) slider.value = String(currentTime);
    if (label) label.value = fmtTime(currentTime);
    return currentTime;
  }
  async function loadEpisode(data) {
    validate(data);
    episode = data;
    durationMs = data.duration_ms;
    renderDetails();
    seek(0);
    await document.fonts.ready;
  }
  const readiness = (async function () {
    const embedded = JSON.parse(document.getElementById("episode-json").textContent);
    await loadEpisode(embedded);
    return true;
  }());
  window.episodeReplay = {
    get durationMs() { return durationMs; },
    seek,
    ready: readiness,
    loadEpisode,
  };

  function stop() {
    if (frameHandle !== null) cancelAnimationFrame(frameHandle);
    frameHandle = null;
    const button = document.getElementById("play-button");
    if (button) button.textContent = "Play";
  }
  function playFrame(now) {
    const next = Math.min(durationMs, playOrigin + now - playStart);
    seek(next);
    if (next >= durationMs) { stop(); return; }
    frameHandle = requestAnimationFrame(playFrame);
  }
  function play() {
    if (reducedMotion || exportMode) return;
    if (frameHandle !== null) { stop(); return; }
    if (currentTime >= durationMs) seek(0);
    playOrigin = currentTime;
    playStart = performance.now();
    const button = document.getElementById("play-button");
    if (button) button.textContent = "Pause";
    frameHandle = requestAnimationFrame(playFrame);
  }
  const button = document.getElementById("play-button");
  const slider = document.getElementById("timeline");
  button.addEventListener("click", play);
  if (reducedMotion) { button.disabled = true; button.title = "Playback is paused by your reduced-motion setting; use the timeline to inspect scenes."; }
  slider.addEventListener("input", function () { stop(); seek(Number(slider.value)); });
}());
