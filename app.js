/* TactileFab Studio – text → braille (liblouis 3.38, own WASM build, wrapper in
 * ll.js) → true-to-scale SVG/DXF production files for CNC, engraving and raster
 * braille. UI strings live in i18n.js.
 */
"use strict";

const TABLES = {
  "sv":    "tables/unicode.dis,tables/sv-g0.utb",
  "en-g2": "tables/unicode.dis,tables/en-ueb-g2.ctb",
  "en-g1": "tables/unicode.dis,tables/en-ueb-g1.ctb",
  // "paste" = user-supplied braille, no table involved
};
const ENTRY_FILES = ["unicode.dis", "sv-g0.utb", "en-ueb-g2.ctb", "en-ueb-g1.ctb"];
const TABLE_URL = "vendor/liblouis/tables/";

/* Dimensional standards.
 * ADA 703.3 publishes hard ranges (warn when outside). The Swedish cell values
 * are MTM's approximate figures (2.5 / 6 / 10); sign dot diameter per
 * SS-ISO 17049:2017 (1.0–1.7 mm); tactile character height per ISO 21542
 * (15–40 mm, single characters 40–70 mm). Dot height (Z) never appears in the
 * 2D output but governs milling depth/sphere choice: SS-ISO 17049 0.3–0.7 mm,
 * ADA 0.64–0.94 mm. Hint/note/label strings are in i18n.js per language.
 * MTM states no tolerance for its figures; the 10 % in checkRanges is our own.
 */
const STANDARDS = {
  sv: {
    labelKey: "stdLabelSv", hintsKey: "hintsSv", noteKey: "stdNoteSv", strokeKey: "strokeSv",
    values: { dotDia: 1.0, dotCC: 2.5, cellCC: 6.0, lineCC: 10.0, capHeight: 25, letterSpacing: 0, gap: 10 },
    ranges: { dotDia: [1.0, 1.7], capHeight: [15, 40] },
    typical: { dotCC: 2.5, cellCC: 6.0, lineCC: 10.0 },
  },
  ada: {
    labelKey: "stdLabelAda", hintsKey: "hintsAda", noteKey: "stdNoteAda", strokeKey: "strokeAda",
    values: { dotDia: 1.5, dotCC: 2.34, cellCC: 6.2, lineCC: 10.1, capHeight: 25, letterSpacing: 3.2, gap: 10 },
    ranges: { dotDia: [1.5, 1.6], dotCC: [2.29, 2.54], cellCC: [6.12, 7.62],
              lineCC: [10.03, 10.16], capHeight: [15.9, 50.8], gap: [9.5, Infinity] },
    typical: {},
  },
};

// Translation and standard a visitor starts with, per UI language
const LANG_DEFAULTS = {
  sv: { table: "sv", standard: "sv" },
  en: { table: "en-g2", standard: "ada" },
};

// Braille dot number -> (column, row) within the cell
const DOT_POS = {1:[0,0], 2:[0,1], 3:[0,2], 4:[1,0], 5:[1,1], 6:[1,2], 7:[0,3], 8:[1,3]};

const $ = (id) => document.getElementById(id);
const statusEl = $("status");
let LL = null;                              // liblouis api from ll.js
let FONTS = { regular: null, bold: null };  // opentype.js fonts
let lastExport = null;

/* ---------- Fonts (Atkinson Hyperlegible, OFL) ---------- */

async function loadFont(url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error("Could not fetch font: " + url);
  return opentype.parse(await resp.arrayBuffer());
}

// Cap height in font units (OS/2 sCapHeight, else the H glyph's bbox)
function fontCapUnits(font) {
  const os2 = font.tables.os2;
  if (os2 && os2.sCapHeight) return os2.sCapHeight;
  const g = font.charToGlyph("H");
  g.getPath(0, 0, font.unitsPerEm);
  return g.yMax || Math.round(font.unitsPerEm * 0.7);
}

// Stroke width of the uppercase I in font units, measured at half cap height
function fontStrokeUnits(font) {
  const y = -fontCapUnits(font) / 2;
  const xs = [];
  for (const c of flattenPath(font.charToGlyph("I").getPath(0, 0, font.unitsPerEm).commands)) {
    c.forEach(([x1, y1], i) => {
      const [x2, y2] = c[(i + 1) % c.length];
      if ((y1 - y) * (y2 - y) < 0) xs.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
    });
  }
  return Math.max(...xs) - Math.min(...xs);
}

/* ---------- Translation and dot geometry ---------- */

function translateLine(line, tableKey) {
  return LL.translate(TABLES[tableKey], line);
}

// Unicode braille -> cells with dot numbers. Errors (export-blocking) are kept
// apart from advisory warnings.
function brailleToDots(brl) {
  const cells = [];
  const errors = [];
  let i = 0;
  for (const ch of brl) {
    const cp = ch.codePointAt(0);
    if (cp === 0x20) { // plain space = blank cell
      cells.push({ cell: i, dots: [] });
      i++; continue;
    }
    if (cp < 0x2800 || cp > 0x28FF) {
      errors.push(t("errNotBraille", ch, cp.toString(16)));
      i++; continue;
    }
    const bits = cp - 0x2800;
    const dots = [];
    for (let d = 1; d <= 8; d++) if (bits & (1 << (d - 1))) dots.push(d);
    if (dots.some((d) => d > 6)) errors.push(t("err8dot", i + 1));
    cells.push({ cell: i, dots });
    i++;
  }
  return { cells, count: i, errors };
}

function readParams() {
  const p = {};
  for (const id of ["dotDia","dotCC","cellCC","lineCC","drillDia","capHeight","gap","pad",
                    "plateW","plateH","cornerR","holeDia","holeEdge","letterSpacing"]) {
    p[id] = parseFloat($(id).value) || 0;
  }
  p.sizemode = $("sizemode").value;
  p.holes = $("holes").value;
  p.align = $("align").value;
  p.standard = $("standard").value;
  p.tableKey = $("table").value;
  p.lowercase = $("lowercase").checked;
  p.showText = $("showtext").checked;
  p.bold = $("bold").checked;
  return p;
}

function checkRanges(p) {
  const std = STANDARDS[p.standard];
  const warnings = [];
  for (const [key, [min, max]] of Object.entries(std.ranges)) {
    if (p[key] < min - 1e-9 || p[key] > max + 1e-9) {
      warnings.push(t("warnRange", t(key + "Label"), p[key], min, max === Infinity ? "∞" : max, t(std.labelKey)));
    }
  }
  for (const [key, typ] of Object.entries(std.typical)) {
    if (Math.abs(p[key] - typ) > typ * 0.1 + 1e-9) {
      warnings.push(t("warnTypical", t(key + "Label"), p[key], typ));
    }
  }
  return warnings;
}

// Values nothing can be drawn from (zero, negative)
function checkValues(p, nLines) {
  const positive = ["dotDia", "dotCC", "cellCC", "drillDia"];
  const notNegative = ["pad", "cornerR"];
  if (nLines > 1) positive.push("lineCC");
  if (p.showText) { positive.push("capHeight"); notNegative.push("gap", "letterSpacing"); }
  if (p.sizemode === "fixed") positive.push("plateW", "plateH");
  if (p.holes !== "0") positive.push("holeDia", "holeEdge");
  const label = (k) => t(k === "plateW" || k === "plateH" ? "plateWHLabel" : k + "Label");
  return [...new Set([
    ...positive.filter((k) => p[k] <= 0).map((k) => t("errNotPositive", label(k))),
    ...notNegative.filter((k) => p[k] < 0).map((k) => t("errNegative", label(k))),
  ])];
}

// Spacing where neighbouring dots, cells or lines can no longer be told apart
function checkSpacing(p, nLines) {
  const errors = [];
  const dia = Math.max(p.dotDia, p.drillDia);
  const minCell = +(2 * p.dotCC).toFixed(2), minLine = +(3 * p.dotCC).toFixed(2);
  if (dia >= p.dotCC) errors.push(t("errDotsMerge", p.dotCC, dia));
  if (p.cellCC <= minCell) errors.push(t("errCellsMerge", p.cellCC, minCell));
  if (nLines > 1 && p.lineCC <= minLine) errors.push(t("errRowsMerge", p.lineCC, minLine));
  return errors;
}

/* ---------- Layout & SVG ---------- */

function brailleLineWidth(nCells, p) {
  if (nCells === 0) return 0;
  return (nCells - 1) * p.cellCC + p.dotCC + p.dotDia;
}

// Flatten opentype path commands (M/L/Q/C/Z) into closed polyline contours.
// 12 segments per curve keeps chord error well below 0.05 mm at sign sizes.
function flattenPath(cmds, seg = 12) {
  const contours = [];
  let cur = null, px = 0, py = 0;
  // The font repeats points, and a contour closes itself. Points this close would
  // round to the same DXF coordinate and become zero-length cuts.
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.002;
  const add = (pt) => { if (!same(pt, cur[cur.length - 1])) cur.push(pt); };
  const finish = () => {
    if (!cur) return;
    while (cur.length > 1 && same(cur[0], cur[cur.length - 1])) cur.pop();
    if (cur.length > 2) contours.push(cur);
    cur = null;
  };
  for (const c of cmds) {
    if (c.type === "M") {
      finish();
      cur = [[c.x, c.y]]; px = c.x; py = c.y;
    } else if (c.type === "L") {
      add([c.x, c.y]); px = c.x; py = c.y;
    } else if (c.type === "Q") {
      for (let i = 1; i <= seg; i++) {
        const t = i / seg, m = 1 - t;
        add([m*m*px + 2*m*t*c.x1 + t*t*c.x, m*m*py + 2*m*t*c.y1 + t*t*c.y]);
      }
      px = c.x; py = c.y;
    } else if (c.type === "C") {
      for (let i = 1; i <= seg; i++) {
        const t = i / seg, m = 1 - t;
        add([m*m*m*px + 3*m*m*t*c.x1 + 3*m*t*t*c.x2 + t*t*t*c.x,
             m*m*m*py + 3*m*m*t*c.y1 + 3*m*t*t*c.y2 + t*t*t*c.y]);
      }
      px = c.x; py = c.y;
    } else if (c.type === "Z") {
      finish();
    }
  }
  finish();
  return contours;
}

// Horizontal ink gaps between adjacent glyphs in mm (word spaces excluded, per
// ADA 703.2.7). Approximation via glyph bounding boxes, kerning ignored.
function glyphGaps(font, text, emMm, letterSpacing) {
  const scale = emMm / font.unitsPerEm;
  const glyphs = font.stringToGlyphs(text);
  const gaps = [];
  let x = 0, prevRight = null;
  for (const g of glyphs) {
    const bb = g.getBoundingBox();
    if (bb && bb.x2 > bb.x1) {
      const left = x + bb.x1 * scale, right = x + bb.x2 * scale;
      if (prevRight !== null) gaps.push(left - prevRight);
      prevRight = right;
    } else {
      prevRight = null; // space: gap over word spaces is not measured
    }
    x += (g.advanceWidth || 0) * scale + letterSpacing;
  }
  return gaps;
}

function messagesHtml(errors, warnings) {
  const block = (cls, icon, msgs) => msgs.length
    ? `<p class="${cls}">${icon} ${msgs.map(escapeHtml).join(`<br>${icon} `)}</p>` : "";
  return block("err", "⛔", errors) + block("warn", "⚠", warnings);
}

function render() {
  const p = readParams();
  const rawLines = $("signtext").value.split("\n").map((s) => s.replace(/\s/g, " ").trim()).filter(Boolean);
  const readback = $("readback");
  const preview = $("preview");
  $("brlwrap").style.display = p.tableKey === "paste" ? "" : "none";
  $("platewrap").style.display = p.sizemode === "fixed" ? "" : "none";
  if (rawLines.length === 0) {
    preview.innerHTML = ""; readback.innerHTML = `<p class='dim'>${t("emptyPrompt")}</p>`;
    lastExport = null; setExportEnabled(false); return;
  }

  const invalid = checkValues(p, rawLines.length);
  if (invalid.length) {
    preview.innerHTML = ""; readback.innerHTML = messagesHtml(invalid, []);
    $("overriderow").style.display = "none";
    lastExport = null; setExportEnabled(false);
    window.__taktil = { params: p, lines: [], errors: invalid, warnings: [], blocked: true };
    return;
  }

  const warnings = checkRanges(p);                  // advisory – never blocks
  const errors = checkSpacing(p, rawLines.length);  // blocks export
  const lines = [];
  const font = p.bold ? FONTS.bold : FONTS.regular;

  if (p.tableKey === "paste") {
    // Verified braille pasted by the user: one braille line per text line
    const brlLines = $("brltext").value.split("\n").map((s) => s.trim());
    while (brlLines.length && brlLines[brlLines.length - 1] === "") brlLines.pop();
    if (brlLines.length !== rawLines.length) {
      errors.push(t("errLineCount", rawLines.length, brlLines.length));
    }
    rawLines.forEach((raw, i) => {
      const brl = brlLines[i] || "";
      if (brl === "") errors.push(t("errMissingBraille", raw));
      const dots = brailleToDots(brl);
      errors.push(...dots.errors.map((w) => t("errRow", raw, w)));
      lines.push({ raw, display: raw.toUpperCase(), brl, dots, err: null });
    });
  } else {
    for (const raw of rawLines) {
      const display = raw.toUpperCase(); // tactile text is uppercase (ADA 703.2)
      const input = p.lowercase ? raw.toLowerCase() : raw;
      let brl = "", err = null, dots = { cells: [], count: 0, errors: [] };
      try {
        brl = translateLine(input, p.tableKey);
        dots = brailleToDots(brl);
      } catch (e) {
        err = String(e && e.message || e);
      }
      if (err) errors.push(t("errTranslateFail", raw, err));
      errors.push(...dots.errors.map((w) => t("errRow", raw, w)));
      lines.push({ raw, display, brl, dots, err });
    }
  }

  if (p.standard === "ada" && (p.tableKey === "sv" || p.tableKey === "en-g1")) {
    warnings.push(t("warnGrade"));
  }
  if (p.showText) {
    for (const line of lines) {
      const missing = [...new Set([...line.display].filter((ch) => font.charToGlyphIndex(ch) === 0))];
      if (missing.length) errors.push(t("errRow", line.raw, t("errNoGlyph", missing.join(" "))));
    }
  }

  // --- build the SVG in mm coordinates ---
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  // Em size in mm chosen so the cap height is exactly p.capHeight
  const emMm = p.capHeight * font.unitsPerEm / fontCapUnits(font);
  // Letter spacing in em units for opentype.js; kerning off when tracking is added
  const lsEm = p.letterSpacing > 0 ? p.letterSpacing / emMm : 0;
  const textOpts = { kerning: lsEm === 0, letterSpacing: lsEm };

  // Text widths straight from font metrics, minus the tracking after the last letter
  const textWidths = lines.map((line) =>
    p.showText ? font.getAdvanceWidth(line.display, emMm, textOpts) - p.letterSpacing : 0);

  // Ink above cap height (Å, É) and below the baseline (comma, brackets) per line, in mm
  const ink = lines.map((line) => {
    if (!p.showText) return { above: 0, below: 0 };
    const bb = font.getPath(line.display, 0, 0, emMm, textOpts).getBoundingBox();
    return { above: Math.max(0, -bb.y1 - p.capHeight), below: Math.max(0, bb.y2) };
  });
  // Round letters always overshoot slightly; only accents and descenders need extra room
  const extraRoom = (v) => (v > p.capHeight * 0.04 ? v : 0);
  const topExtra = extraRoom(ink[0].above);
  const bottomExtra = extraRoom(ink[ink.length - 1].below);
  const rowGaps = lines.slice(1).map((_, i) =>
    Math.max(p.capHeight * 0.5, ink[i].below + ink[i + 1].above + p.capHeight * 0.1));

  // ADA 703.2.6–7: stroke max 15 % of cap height, 3.2 mm to 4 strokes between characters
  const stroke = emMm * fontStrokeUnits(font) / font.unitsPerEm;
  const strokePct = stroke / p.capHeight * 100;
  if (p.showText && p.standard === "ada") {
    const gaps = lines.flatMap((line) => glyphGaps(font, line.display, emMm, p.letterSpacing));
    const smallest = Math.min(...gaps), largest = Math.max(...gaps);
    if (smallest < 3.2 - 1e-6) warnings.push(t("warnCharGap", smallest.toFixed(1)));
    if (largest > 4 * stroke + 1e-6) warnings.push(t("warnCharGapMax", largest.toFixed(1), (4 * stroke).toFixed(1)));
    if (strokePct > 15) warnings.push(t("warnStroke", strokePct.toFixed(1)));
  }

  const brailleWidths = lines.map((l) => brailleLineWidth(l.dots.count, p));
  const contentW = Math.max(...textWidths, ...brailleWidths, 10);
  const textBlockH = p.showText
    ? topExtra + lines.length * p.capHeight + rowGaps.reduce((a, b) => a + b, 0) + bottomExtra
    : 0;
  const brailleCellH = 2 * p.dotCC + p.dotDia;
  const brailleBlockH = (lines.length - 1) * p.lineCC + brailleCellH;
  const contentH = textBlockH + (p.showText ? p.gap : 0) + brailleBlockH;

  // Plate size: auto (grow with content) or fixed (as ordered)
  let W, H, contentTop, fits = true;
  if (p.sizemode === "fixed") {
    W = p.plateW; H = p.plateH;
    const needW = contentW + 2 * p.pad;
    const needH = contentH + 2 * p.pad;
    if (needW > W + 1e-9 || needH > H + 1e-9) {
      fits = false;
      errors.push(t("errNoFit", Math.ceil(needW), Math.ceil(needH), W, H));
    }
    contentTop = Math.max((H - contentH) / 2, p.pad); // vertically centered
  } else {
    W = contentW + 2 * p.pad;
    H = contentH + 2 * p.pad;
    contentTop = p.pad;
  }

  svg.setAttribute("xmlns", NS);
  svg.setAttribute("width", W.toFixed(2) + "mm");
  svg.setAttribute("height", H.toFixed(2) + "mm");
  svg.setAttribute("viewBox", `0 0 ${W.toFixed(2)} ${H.toFixed(2)}`);

  const plate = document.createElementNS(NS, "rect");
  plate.setAttribute("x", 0); plate.setAttribute("y", 0);
  plate.setAttribute("width", W.toFixed(2)); plate.setAttribute("height", H.toFixed(2));
  const cornerR = Math.max(0, Math.min(p.cornerR, Math.min(W, H) / 2));
  if (cornerR > 0) { plate.setAttribute("rx", cornerR.toFixed(2)); plate.setAttribute("ry", cornerR.toFixed(2)); }
  plate.setAttribute("fill", "#f8f7f4"); plate.setAttribute("stroke", "#999");
  plate.setAttribute("stroke-width", "0.2");
  svg.appendChild(plate);

  const xFor = (w) => (p.align === "center" ? (W - w) / 2 : p.pad);

  let y = contentTop;
  const textContours = []; // flattened glyph outlines for the DXF, in mm
  if (p.showText) {
    y += topExtra;
    lines.forEach((line, i) => {
      // Vector outlines via opentype.js – baseline sits p.capHeight below the row top
      const glyphPath = font.getPath(line.display, xFor(textWidths[i]), y + p.capHeight, emMm, textOpts);
      const el = document.createElementNS(NS, "path");
      el.setAttribute("d", glyphPath.toPathData(3));
      el.setAttribute("fill", "#1a1a1a");
      el.setAttribute("class", "tactiletext");
      svg.appendChild(el);
      textContours.push(...flattenPath(glyphPath.commands));
      y += p.capHeight + (rowGaps[i] || 0);
    });
    y += bottomExtra + p.gap;
  }

  // Braille: y is now the top of the braille block
  const dotR = p.dotDia / 2;
  const dotCenters = [];
  lines.forEach((line, li) => {
    const x0 = xFor(brailleWidths[li]) + dotR;
    const rowTopCenterY = y + dotR + li * p.lineCC;
    for (const cell of line.dots.cells) {
      const cellX = x0 + cell.cell * p.cellCC;
      for (const d of cell.dots) {
        const [col, row] = DOT_POS[d];
        const cx = cellX + col * p.dotCC;
        const cy = rowTopCenterY + row * p.dotCC;
        const c = document.createElementNS(NS, "circle");
        c.setAttribute("cx", cx.toFixed(3));
        c.setAttribute("cy", cy.toFixed(3));
        c.setAttribute("r", dotR.toFixed(3));
        c.setAttribute("fill", "#1a1a1a");
        c.setAttribute("class", "brailledot");
        svg.appendChild(c);
        dotCenters.push({ x: cx, y: cy });
      }
    }
  });

  // Mounting holes (cut/drilled – drawn as outline circles, own DXF layer MOUNT)
  const holes = [];
  if (p.holes === "2") {
    holes.push({ x: p.holeEdge, y: H / 2 }, { x: W - p.holeEdge, y: H / 2 });
  } else if (p.holes === "4") {
    holes.push(
      { x: p.holeEdge, y: p.holeEdge }, { x: W - p.holeEdge, y: p.holeEdge },
      { x: p.holeEdge, y: H - p.holeEdge }, { x: W - p.holeEdge, y: H - p.holeEdge });
  }
  for (const h of holes) {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", h.x.toFixed(3)); c.setAttribute("cy", h.y.toFixed(3));
    c.setAttribute("r", (p.holeDia / 2).toFixed(3));
    c.setAttribute("fill", "none"); c.setAttribute("stroke", "#1a1a1a");
    c.setAttribute("stroke-width", "0.2"); c.setAttribute("class", "mounthole");
    svg.appendChild(c);
  }
  if (holes.length && lines.length) {
    const xs = [];
    lines.forEach((l, i) => {
      xs.push(xFor(textWidths[i]), xFor(textWidths[i]) + textWidths[i],
              xFor(brailleWidths[i]), xFor(brailleWidths[i]) + brailleWidths[i]);
    });
    const bx1 = Math.min(...xs), bx2 = Math.max(...xs);
    const by1 = contentTop, by2 = contentTop + contentH;
    const hr = p.holeDia / 2;
    if (holes.some((h) => h.x + hr > bx1 && h.x - hr < bx2 && h.y + hr > by1 && h.y - hr < by2)) {
      warnings.push(t("warnHoleOverlap"));
    }
  }

  // Last check on the exported geometry itself: everything must be on the plate
  const outside = (x, y, r) => x - r < -1e-6 || y - r < -1e-6 || x + r > W + 1e-6 || y + r > H + 1e-6;
  if (fits && (textContours.some((c) => c.some(([x, y]) => outside(x, y, 0))) ||
               dotCenters.some((d) => outside(d.x, d.y, dotR)))) {
    errors.push(t("errOutside"));
  }
  if (holes.some((h) => outside(h.x, h.y, p.holeDia / 2))) errors.push(t("errHoleOutside"));

  preview.innerHTML = "";
  preview.appendChild(svg);

  // --- readback ---
  const rows = lines.map((l) => `
    <tr>
      <td>${escapeHtml(l.display)}</td>
      <td class="braille">${escapeHtml(l.brl)}</td>
      <td class="dim">${t("cellsWidth", l.dots.count, brailleLineWidth(l.dots.count, p).toFixed(1))}</td>
    </tr>`).join("");
  const strokeInfo = p.showText
    ? "<br>" + t(STANDARDS[p.standard].strokeKey, stroke.toFixed(1), strokePct.toFixed(1)) : "";
  readback.innerHTML = `
    <table>
      <tr><th>${t("thText")}</th><th>${t("thBraille")}</th><th></th></tr>${rows}
    </table>
    <p class="dim">${t("signSummary", W.toFixed(1), H.toFixed(1), dotCenters.length)}${strokeInfo}</p>
    ${messagesHtml(errors, warnings)}`;

  // --- export gate: errors block unless the user explicitly overrides ---
  $("overriderow").style.display = errors.length ? "" : "none";
  if (!errors.length) $("override").checked = false;
  const blocked = errors.length > 0 && !$("override").checked;

  const svgText = new XMLSerializer().serializeToString(svg);
  const dxfText = makeDxf(dotCenters, W, H, p.drillDia / 2, cornerR, holes, p.holeDia / 2, textContours);
  lastExport = blocked ? null : { svgText, dxfText, W, H };
  setExportEnabled(!blocked);

  window.__taktil = { params: p, lines, dotCenters, holes, W, H, errors, warnings, blocked,
    svg: svgText, dxf: dxfText };
}

/* ---------- DXF (minimal R12) ---------- */

function makeDxf(dotCenters, W, H, drillR, cornerR, holes, holeR, textContours) {
  const L = [];
  const push = (...vals) => L.push(...vals);
  const line = (x1, y1, x2, y2) => push("0", "LINE", "8", "PLATE",
    "10", x1.toFixed(3), "20", y1.toFixed(3), "30", "0",
    "11", x2.toFixed(3), "21", y2.toFixed(3), "31", "0");
  // Units: millimeters. Adobe Illustrator opens a DXF without a header as plain text.
  push("0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1009",
    "9", "$INSUNITS", "70", "4", "9", "$MEASUREMENT", "70", "1", "0", "ENDSEC");
  push("0", "SECTION", "2", "ENTITIES");
  // Plate contour in DXF coordinates (y up). With corner radius: 4 lines + 4 arcs.
  const r = Math.max(0, Math.min(cornerR, Math.min(W, H) / 2));
  if (r > 0.001) {
    line(r, 0, W - r, 0); line(W, r, W, H - r);
    line(W - r, H, r, H); line(0, H - r, 0, r);
    const arcs = [[r, r, 180, 270], [W - r, r, 270, 360], [W - r, H - r, 0, 90], [r, H - r, 90, 180]];
    for (const [cx, cy, a1, a2] of arcs) {
      push("0", "ARC", "8", "PLATE",
        "10", cx.toFixed(3), "20", cy.toFixed(3), "30", "0",
        "40", r.toFixed(3), "50", String(a1), "51", String(a2));
    }
  } else {
    line(0, 0, W, 0); line(W, 0, W, H); line(W, H, 0, H); line(0, H, 0, 0);
  }
  for (const d of dotCenters) {
    push("0", "CIRCLE", "8", "BRAILLE",
      "10", d.x.toFixed(3), "20", (H - d.y).toFixed(3), "30", "0",
      "40", drillR.toFixed(3));
  }
  for (const h of holes) {
    push("0", "CIRCLE", "8", "MOUNT",
      "10", h.x.toFixed(3), "20", (H - h.y).toFixed(3), "30", "0",
      "40", holeR.toFixed(3));
  }
  // Tactile text as closed polylines on layer TEXT (glyph outlines, flattened)
  for (const contour of textContours || []) {
    push("0", "POLYLINE", "8", "TEXT", "66", "1", "10", "0", "20", "0", "30", "0", "70", "1");
    for (const [x, yy] of contour) {
      push("0", "VERTEX", "8", "TEXT",
        "10", x.toFixed(3), "20", (H - yy).toFixed(3), "30", "0");
    }
    push("0", "SEQEND", "8", "TEXT");
  }
  push("0", "ENDSEC", "0", "EOF");
  return L.join("\n") + "\n";
}

/* ---------- Misc ---------- */

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function updateHints() {
  const std = STANDARDS[$("standard").value];
  const hints = STRINGS[LANG][std.hintsKey];
  for (const [k, txt] of Object.entries(hints)) {
    const el = $("r-" + k);
    if (el) el.textContent = txt;
  }
  $("stdnote").textContent = t(std.noteKey);
}

function setExportEnabled(on) {
  $("dlsvg").disabled = !on;
  $("dldxf").disabled = !on;
}

function download(name, text, mime) {
  const blob = new Blob([text], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- Init ---------- */

function applyStandard() {
  for (const [k, v] of Object.entries(STANDARDS[$("standard").value].values)) $(k).value = v;
}

// Translation, standard and measurements follow the UI language until the user
// has chosen any of them
let profileTouched = false;
function applyLangDefaults() {
  if (profileTouched) return;
  $("table").value = LANG_DEFAULTS[LANG].table;
  $("standard").value = LANG_DEFAULTS[LANG].standard;
  applyStandard();
}

async function init() {
  applyStaticStrings();
  document.documentElement.lang = LANG;
  applyLangDefaults();
  try {
    statusEl.textContent = t("statusLoading");
    const [ll, fontReg, fontBold] = await Promise.all([
      llCreate({ tableUrl: TABLE_URL, entryFiles: ENTRY_FILES }),
      loadFont("vendor/fonts/AtkinsonHyperlegible-Regular.ttf"),
      loadFont("vendor/fonts/AtkinsonHyperlegible-Bold.ttf"),
    ]);
    LL = ll;
    FONTS = { regular: fontReg, bold: fontBold };
    statusEl.textContent = t("statusReady", LL.version(), LL.tablesLoaded);
  } catch (e) {
    statusEl.textContent = t("initError", e && e.message || e);
    statusEl.classList.add("err");
    return;
  }
  const rerender = () => { try { render(); } catch (e) {
    $("readback").innerHTML = `<p class="err">${escapeHtml(t("renderError", e && e.message || e))}</p>`;
  } };
  for (const id of ["signtext","brltext","table","lowercase","showtext","bold","override",
                    "sizemode","plateW","plateH","cornerR","holes","holeDia","holeEdge",
                    "dotDia","dotCC","cellCC","lineCC","drillDia","capHeight","gap","pad",
                    "letterSpacing","align"]) {
    $(id).addEventListener("input", rerender);
  }
  for (const id of ["table", "standard", ...Object.keys(STANDARDS.sv.values)]) {
    $(id).addEventListener("input", () => { profileTouched = true; });
  }
  $("standard").addEventListener("input", () => { updateHints(); rerender(); });
  $("applystd").addEventListener("click", () => {
    profileTouched = true;
    applyStandard();
    rerender();
  });
  $("lang").addEventListener("input", () => {
    setLang($("lang").value);
    applyLangDefaults();
    statusEl.textContent = LL ? t("statusReady", LL.version(), LL.tablesLoaded) : t("statusLoading");
    updateHints();
    rerender();
  });
  updateHints();
  $("dlsvg").addEventListener("click", () =>
    lastExport && download("sign.svg", lastExport.svgText, "image/svg+xml"));
  $("dldxf").addEventListener("click", () =>
    lastExport && download("sign.dxf", lastExport.dxfText, "application/dxf"));
  rerender();
}

window.addEventListener("DOMContentLoaded", init);
