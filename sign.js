/* sign.js – from text, symbol and measurements to geometry, SVG and DXF. No DOM
 * access: the app calls buildSign once for a single sign, once per row in a list.
 */
"use strict";

const TABLES = {
  "sv":    "tables/unicode.dis,tables/sv-g0.utb",
  "en-g2": "tables/unicode.dis,tables/en-ueb-g2.ctb",
  "en-g1": "tables/unicode.dis,tables/en-ueb-g1.ctb",
  // "paste" = user-supplied braille, no table involved
};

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
    values: { dotDia: 1.0, dotCC: 2.5, cellCC: 6.0, lineCC: 10.0, capHeight: 25, letterSpacing: 0, gap: 10,
              symbolH: 60, symbolGap: 10 },
    ranges: { dotDia: [1.0, 1.7], capHeight: [15, 40] },
    typical: { dotCC: 2.5, cellCC: 6.0, lineCC: 10.0 },
  },
  ada: {
    labelKey: "stdLabelAda", hintsKey: "hintsAda", noteKey: "stdNoteAda", strokeKey: "strokeAda",
    values: { dotDia: 1.5, dotCC: 2.34, cellCC: 6.2, lineCC: 10.1, capHeight: 25, letterSpacing: 3.2, gap: 10,
              symbolH: 130, symbolGap: 10 },
    ranges: { dotDia: [1.5, 1.6], dotCC: [2.29, 2.54], cellCC: [6.12, 7.62],
              lineCC: [10.03, 10.16], capHeight: [15.9, 50.8], gap: [9.5, Infinity], symbolGap: [9.5, Infinity] },
    typical: {},
  },
};

// Braille dot number -> (column, row) within the cell
const DOT_POS = {1:[0,0], 2:[0,1], 3:[0,2], 4:[1,0], 5:[1,1], 6:[1,2], 7:[0,3], 8:[1,3]};

// Arrows are drawn here, not taken from the font. Degrees clockwise from pointing right.
const ARROWS = { "←": 180, "→": 0, "↑": 270, "↓": 90, "↖": 225, "↗": 315, "↙": 135, "↘": 45 };
const SAME_ARROW = { "➡": "→", "➔": "→", "➜": "→", "⬅": "←", "⬆": "↑", "⬇": "↓", "⬈": "↗", "⬉": "↖", "⬊": "↘", "⬋": "↙" };

// Arrows that have a braille sign in each table. The Swedish table reads ↑ ↓ ↗ ↘
// as phonetic signs and spells out ↖ ↙, so those must not reach the braille.
const BRAILLE_ARROWS = { "sv": "←→", "en-g2": "←→↑↓↖↗↘↙", "en-g1": "←→↑↓↖↗↘↙" };

let LL = null;                              // liblouis api from ll.js
let FONTS = { regular: null, bold: null };  // opentype.js fonts

/* ---------- Paths: lists of {type, x, y, x1, y1, x2, y2} ---------- */

// Absolute M, L, C and Z, the form tools/build-symbols.js writes
function parsePath(d) {
  return [...d.matchAll(/([MLCZ])([^MLCZ]*)/g)].map(([, type, numbers]) => {
    if (type === "Z") return { type };
    const v = numbers.trim().split(" ").map(Number);
    return type === "C" ? { type, x1: v[0], y1: v[1], x2: v[2], y2: v[3], x: v[4], y: v[5] } : { type, x: v[0], y: v[1] };
  });
}

function movePath(path, scale, dx, dy) {
  return path.map((c) => {
    const moved = { type: c.type };
    for (const k in c) {
      if (k[0] === "x") moved[k] = c[k] * scale + dx;
      if (k[0] === "y") moved[k] = c[k] * scale + dy;
    }
    return moved;
  });
}

function pathData(path) {
  const n = (...v) => v.map((x) => +x.toFixed(3)).join(" ");
  return path.map((c) => c.type + (
    c.type === "Z" ? "" :
    c.type === "C" ? n(c.x1, c.y1, c.x2, c.y2, c.x, c.y) :
    c.type === "Q" ? n(c.x1, c.y1, c.x, c.y) : n(c.x, c.y))).join("");
}

// Flatten path commands (M/L/Q/C/Z) into closed polyline contours.
// 12 segments per curve keeps chord error well below 0.05 mm at sign sizes.
function flattenPath(path, seg = 12) {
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
  for (const c of path) {
    if (c.type === "M") {
      finish();
      cur = [[c.x, c.y]]; px = c.x; py = c.y;
    } else if (c.type === "L") {
      add([c.x, c.y]); px = c.x; py = c.y;
    } else if (c.type === "Q") {
      for (let i = 1; i <= seg; i++) {
        const u = i / seg, m = 1 - u;
        add([m*m*px + 2*m*u*c.x1 + u*u*c.x, m*m*py + 2*m*u*c.y1 + u*u*c.y]);
      }
      px = c.x; py = c.y;
    } else if (c.type === "C") {
      for (let i = 1; i <= seg; i++) {
        const u = i / seg, m = 1 - u;
        add([m*m*m*px + 3*m*m*u*c.x1 + 3*m*u*u*c.x2 + u*u*u*c.x,
             m*m*m*py + 3*m*m*u*c.y1 + 3*m*u*u*c.y2 + u*u*u*c.y]);
      }
      px = c.x; py = c.y;
    } else if (c.type === "Z") {
      finish();
    }
  }
  finish();
  return contours;
}

// Bounding box [x1, y1, x2, y2] of flattened contours, null when there are none
function boundsOf(contours) {
  let b = null;
  for (const [x, y] of contours.flat()) {
    b = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y];
  }
  return b;
}

/* ---------- Raised text ---------- */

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

// Arrow that fills a square of the given size in its longest direction, with the
// same stroke in every direction. Top left corner at (0, 0).
function arrowShape(degrees, size, stroke) {
  const a = degrees * Math.PI / 180, barb = 0.42;
  let scale = size, box;
  for (let i = 0; i < 4; i++) { // turning changes the extent, which changes the relative stroke
    const s = stroke / scale;
    const upper = [[1, 0], [1 - barb, -barb], [1 - barb - s * Math.SQRT1_2, -barb + s * Math.SQRT1_2],
                   [1 - s * (Math.SQRT2 + 0.5), -s / 2], [0, -s / 2]];
    const points = [...upper, ...upper.slice(1).reverse().map(([x, y]) => [x, -y])]
      .map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
    box = { points, bounds: boundsOf([points]) };
    scale = size / Math.max(box.bounds[2] - box.bounds[0], box.bounds[3] - box.bounds[1]);
  }
  const [x0, y0, x1, y1] = box.bounds;
  const path = box.points.map(([x, y], i) => ({ type: i ? "L" : "M", x: (x - x0) * scale, y: (y - y0) * scale }));
  return { path: [...path, { type: "Z" }], w: (x1 - x0) * scale, h: (y1 - y0) * scale };
}

// One line of raised text with its baseline at y = 0: outlines, width and the
// horizontal extent of every character (null for a space)
function layoutLine(font, text, capHeight, letterSpacing) {
  const em = capHeight * font.unitsPerEm / fontCapUnits(font); // makes the cap height exact
  const scale = em / font.unitsPerEm;
  const opts = { kerning: letterSpacing === 0, letterSpacing: letterSpacing / em };
  const path = [], extents = [];
  let x = 0;
  for (const part of text.split(/([←→↑↓↖↗↘↙])/)) {
    if (Object.hasOwn(ARROWS, part)) {
      const side = capHeight * 0.06;
      const arrow = arrowShape(ARROWS[part], capHeight, fontStrokeUnits(font) * scale);
      path.push(...movePath(arrow.path, 1, x + side, -(capHeight + arrow.h) / 2));
      extents.push([x + side, x + side + arrow.w]);
      x += arrow.w + 2 * side + letterSpacing;
    } else if (part) {
      x = font.forEachGlyph(part, x, 0, em, opts, (glyph, gx, gy, size) => {
        path.push(...glyph.getPath(gx, gy, size, opts, font).commands);
        const bb = glyph.getBoundingBox();
        extents.push(bb.x2 > bb.x1 ? [gx + bb.x1 * scale, gx + bb.x2 * scale] : null);
      });
    }
  }
  return { path, extents, width: x - letterSpacing };
}

// Gaps between neighbouring characters in mm, word spaces excluded (ADA 703.2.7)
function characterGaps(extents) {
  return extents.slice(1).flatMap((e, i) => (e && extents[i] ? [e[0] - extents[i][1]] : []));
}

/* ---------- Braille ---------- */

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

function brailleLineWidth(nCells, p) {
  if (nCells === 0) return 0;
  return (nCells - 1) * p.cellCC + p.dotCC + p.dotDia;
}

// The part of a line that goes to the braille table, and the arrows left out
function brailleInput(text, p) {
  const left = new Set();
  const input = text.replace(/[←→↑↓↖↗↘↙]/g, (a) => {
    if (p.arrowBraille && BRAILLE_ARROWS[p.tableKey].includes(a)) return a;
    if (p.arrowBraille) left.add(a);
    return " ";
  }).replace(/ +/g, " ").trim();
  return { input: p.lowercase ? input.toLowerCase() : input, left: [...left] };
}

/* ---------- Checks ---------- */

function checkRanges(p, symbol) {
  const std = STANDARDS[p.standard];
  const warnings = [];
  for (const [key, [min, max]] of Object.entries(std.ranges)) {
    if (key === "symbolGap" && !symbol) continue;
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
function checkValues(p, nLines, symbol) {
  const positive = ["dotDia", "dotCC", "cellCC", "drillDia"];
  const notNegative = ["pad", "cornerR"];
  if (nLines > 1) positive.push("lineCC");
  if (p.showText) { positive.push("capHeight"); notNegative.push("gap", "letterSpacing"); }
  if (symbol) { positive.push("symbolH"); notNegative.push("symbolGap"); }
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

/* ---------- One sign ---------- */

function cleanText(s) {
  return s.replace(/\ufe0f/g, "").replace(/[➡➔➜⬅⬆⬇⬈⬉⬊⬋]/g, (a) => SAME_ARROW[a]).replace(/\s/g, " ").trim();
}

/* content: { texts, symbol, braille }. texts holds one string per line on the sign,
 * symbol a key in SYMBOLS or "", braille the user's own lines or null to translate.
 * All geometry is in mm with the plate's top left corner at (0, 0), y down.
 */
function buildSign(p, content) {
  const texts = content.texts.map(cleanText).filter(Boolean);
  const symbol = content.symbol ? SYMBOLS[content.symbol] : null;
  const sign = { p, W: 0, H: 0, cornerR: 0, lines: [], textPaths: [], symbolPath: [], contours: { text: [], symbol: [] },
                 dots: [], holes: [], errors: [], warnings: [] };
  if (!texts.length) sign.errors.push(t("errNoText"));
  else sign.errors.push(...checkValues(p, texts.length, symbol));
  if (sign.errors.length) return { ...sign, invalid: true };

  const { errors, warnings, contours } = sign;
  warnings.push(...checkRanges(p, symbol));             // advisory – never blocks
  errors.push(...checkSpacing(p, texts.length));        // blocks export
  const font = p.bold ? FONTS.bold : FONTS.regular;

  // --- braille ---
  const pasted = content.braille || (p.tableKey === "paste" ? [] : null);
  if (pasted && pasted.length !== texts.length) errors.push(t("errLineCount", texts.length, pasted.length));
  const lines = sign.lines = texts.map((raw, i) => {
    let brl = "", dots = { cells: [], count: 0, errors: [] };
    if (pasted) {
      brl = pasted[i] || "";
      if (brl === "") errors.push(t("errMissingBraille", raw));
      dots = brailleToDots(brl);
    } else {
      const { input, left } = brailleInput(raw, p);
      if (left.length) warnings.push(t("warnArrowBraille", left.join(" ")));
      try {
        brl = input && LL.translate(TABLES[p.tableKey], input);
        dots = brailleToDots(brl);
      } catch (e) {
        errors.push(t("errTranslateFail", raw, String(e && e.message || e)));
      }
    }
    errors.push(...dots.errors.map((w) => t("errRow", raw, w)));
    return { raw, display: raw.toUpperCase(), brl, dots }; // tactile text is uppercase (ADA 703.2)
  });
  const brlLines = lines.filter((l) => l.dots.count);
  if (!brlLines.length && !errors.length) errors.push(t("errNoBraille"));
  if (p.standard === "ada" && (p.tableKey === "sv" || p.tableKey === "en-g1")) warnings.push(t("warnGrade"));

  // --- raised text ---
  const text = lines.map((line) => {
    if (!p.showText) return { path: [], extents: [], width: 0, above: 0, below: 0 };
    const missing = [...new Set([...line.display].filter((ch) => !Object.hasOwn(ARROWS, ch) && font.charToGlyphIndex(ch) === 0))];
    if (missing.length) errors.push(t("errRow", line.raw, t("errNoGlyph", missing.join(" "))));
    const laid = layoutLine(font, line.display, p.capHeight, p.letterSpacing);
    // Ink above cap height (Å, É) and below the baseline (comma, brackets)
    const ink = boundsOf(flattenPath(laid.path)) || [0, 0, 0, 0];
    return { ...laid, above: Math.max(0, -ink[1] - p.capHeight), below: Math.max(0, ink[3]) };
  });
  // Round letters always overshoot slightly; only accents and descenders need extra room
  const extraRoom = (v) => (v > p.capHeight * 0.04 ? v : 0);
  const topExtra = extraRoom(text[0].above);
  const bottomExtra = extraRoom(text[text.length - 1].below);
  const rowGaps = text.slice(1).map((line, i) =>
    Math.max(p.capHeight * 0.5, text[i].below + line.above + p.capHeight * 0.1));

  // ADA 703.2.6–7: stroke max 15 % of cap height, 3.2 mm to 4 strokes between characters
  const stroke = p.capHeight * fontStrokeUnits(font) / fontCapUnits(font);
  sign.stroke = { mm: stroke, pct: stroke / p.capHeight * 100 };
  if (p.showText && p.standard === "ada") {
    const gaps = text.flatMap((line) => characterGaps(line.extents));
    const smallest = Math.min(...gaps), largest = Math.max(...gaps);
    if (smallest < 3.2 - 1e-6) warnings.push(t("warnCharGap", smallest.toFixed(1)));
    if (largest > 4 * stroke + 1e-6) warnings.push(t("warnCharGapMax", largest.toFixed(1), (4 * stroke).toFixed(1)));
    if (sign.stroke.pct > 15) warnings.push(t("warnStroke", sign.stroke.pct.toFixed(1)));
  }

  // --- sizes: the block is text with braille below, the symbol sits above or to the left of it ---
  // Accents and descenders take their room without moving the letters, so signs in a series line up.
  const brailleWidths = brlLines.map((l) => brailleLineWidth(l.dots.count, p));
  const textH = p.showText
    ? lines.length * p.capHeight + rowGaps.reduce((a, b) => a + b, 0) + bottomExtra + p.gap : 0;
  const brailleH = (Math.max(brlLines.length, 1) - 1) * p.lineCC + 2 * p.dotCC + p.dotDia;
  const blockW = Math.max(...text.map((l) => l.width), ...brailleWidths, 10);
  const blockH = textH + brailleH;
  const symbolW = symbol ? symbol.w * p.symbolH / 100 : 0;
  const beside = symbol && p.symbolPos === "left";
  // An accent may use part of the gap to the symbol above, but not reach it (ADA 703.2.7: 9.5 mm)
  const symbolGap = Math.max(p.symbolGap, topExtra && topExtra + (p.standard === "ada" ? 9.5 : p.capHeight * 0.1));
  const contentW = beside ? symbolW + p.symbolGap + blockW : Math.max(blockW, symbolW);
  const contentH = beside ? Math.max(p.symbolH, blockH) : blockH + (symbol ? p.symbolH + symbolGap : 0);
  // Room for accents above the content, when nothing else gives it
  const headroom = symbol && !beside ? 0 : Math.max(0, topExtra - (contentH - blockH) / 2);

  // Plate size: auto (grow with content) or fixed (as ordered)
  let W = contentW + 2 * p.pad, H = contentH + headroom + 2 * p.pad, contentTop = p.pad + headroom, fits = true;
  if (p.sizemode === "fixed") {
    fits = W <= p.plateW + 1e-9 && H <= p.plateH + 1e-9;
    if (!fits) errors.push(t("errNoFit", Math.ceil(W), Math.ceil(H), p.plateW, p.plateH));
    W = p.plateW; H = p.plateH;
    // Vertically centered, as if there were no descenders
    contentTop = Math.max(contentTop, Math.min((H - contentH + (beside ? 0 : bottomExtra)) / 2, H - p.pad - contentH));
  }
  Object.assign(sign, { W, H, cornerR: Math.min(p.cornerR, W / 2, H / 2) });

  // --- positions ---
  const contentLeft = p.align === "center" ? (W - contentW) / 2 : p.pad;
  const blockLeft = contentLeft + (beside ? symbolW + p.symbolGap : 0);
  const alignW = beside ? blockW : contentW;
  const xFor = (w) => blockLeft + (p.align === "center" ? (alignW - w) / 2 : 0);
  const blockTop = contentTop + (beside ? Math.min((contentH - blockH + bottomExtra) / 2, contentH - blockH) : contentH - blockH);

  if (symbol) {
    const y = beside ? contentTop + (contentH - p.symbolH) / 2 : contentTop;
    sign.symbolPath = movePath(parsePath(symbol.d), p.symbolH / 100, beside ? contentLeft : xFor(symbolW), y);
    contours.symbol = flattenPath(sign.symbolPath);
    // ADA 703.6: 150 mm field with the text directly below. The wheelchair symbol is exempt (703.7).
    if (p.standard === "ada" && content.symbol !== "accessible") {
      if (beside) warnings.push(t("warnPictoBelow"));
      else if (blockTop - topExtra < 150 - 1e-6) warnings.push(t("warnPictoField", Math.floor(blockTop - topExtra)));
    }
  }

  const obstacles = [boundsOf(contours.symbol)]; // what a mounting hole must stay clear of
  let y = blockTop;
  if (p.showText) {
    text.forEach((line, i) => {
      const path = movePath(line.path, 1, xFor(line.width), y + p.capHeight);
      const flat = flattenPath(path);
      sign.textPaths.push(path);
      contours.text.push(...flat);
      obstacles.push(boundsOf(flat));
      y += p.capHeight + (rowGaps[i] || 0);
    });
    y += bottomExtra + p.gap;
  }

  // y is now the top of the braille
  const dotR = p.dotDia / 2;
  brlLines.forEach((line, i) => {
    const left = xFor(brailleWidths[i]), top = y + i * p.lineCC;
    for (const cell of line.dots.cells) {
      for (const d of cell.dots) {
        const [col, row] = DOT_POS[d];
        sign.dots.push({ x: left + dotR + cell.cell * p.cellCC + col * p.dotCC, y: top + dotR + row * p.dotCC });
      }
    }
    obstacles.push([left, top, left + brailleWidths[i], top + 2 * p.dotCC + p.dotDia]);
  });

  // --- mounting holes ---
  const e = p.holeEdge, holeR = p.holeDia / 2;
  if (p.holes === "2") sign.holes = [{ x: e, y: H / 2 }, { x: W - e, y: H / 2 }];
  if (p.holes === "4") sign.holes = [{ x: e, y: e }, { x: W - e, y: e }, { x: e, y: H - e }, { x: W - e, y: H - e }];
  const covers = (h, [x1, y1, x2, y2]) =>
    Math.hypot(Math.max(x1 - h.x, 0, h.x - x2), Math.max(y1 - h.y, 0, h.y - y2)) < holeR;
  if (sign.holes.some((h) => obstacles.some((o) => o && covers(h, o)))) warnings.push(t("warnHoleOverlap"));

  // Last check on the exported geometry itself: everything must be on the plate
  const outside = (px, py, r) => px - r < -1e-6 || py - r < -1e-6 || px + r > W + 1e-6 || py + r > H + 1e-6;
  if (fits && ([...contours.text, ...contours.symbol].some((c) => c.some(([px, py]) => outside(px, py, 0))) ||
               sign.dots.some((d) => outside(d.x, d.y, dotR)))) {
    errors.push(t("errOutside"));
  }
  if (sign.holes.some((h) => outside(h.x, h.y, holeR))) errors.push(t("errHoleOutside"));
  return sign;
}

/* ---------- SVG ---------- */

function svgDocument(W, H, body) {
  const w = W.toFixed(2), h = H.toFixed(2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}

function signBody(sign) {
  const { p, W, H, cornerR } = sign;
  const n = (v) => v.toFixed(3);
  const corner = cornerR > 0 ? ` rx="${cornerR.toFixed(2)}" ry="${cornerR.toFixed(2)}"` : "";
  return [
    `<rect x="0" y="0" width="${W.toFixed(2)}" height="${H.toFixed(2)}"${corner} fill="#f8f7f4" stroke="#999" stroke-width="0.2"/>`,
    sign.symbolPath.length ? `<path d="${pathData(sign.symbolPath)}" fill="#1a1a1a" fill-rule="evenodd" class="symbol"/>` : "",
    ...sign.textPaths.map((path) => `<path d="${pathData(path)}" fill="#1a1a1a" class="tactiletext"/>`),
    ...sign.dots.map((d) => `<circle cx="${n(d.x)}" cy="${n(d.y)}" r="${n(p.dotDia / 2)}" fill="#1a1a1a" class="brailledot"/>`),
    ...sign.holes.map((h) => `<circle cx="${n(h.x)}" cy="${n(h.y)}" r="${n(p.holeDia / 2)}" fill="none" stroke="#1a1a1a" stroke-width="0.2" class="mounthole"/>`),
  ].join("");
}

const signSvg = (sign) => svgDocument(sign.W, sign.H, signBody(sign));

/* ---------- DXF (minimal R12) ---------- */

// placed: [{sign, x, y}] with the top left corner of each sign on an area H high
function placedDxf(placed, H) {
  const out = [];
  const push = (...vals) => out.push(...vals);
  // Units: millimeters. Adobe Illustrator opens a DXF without a header as plain text.
  push("0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1009",
    "9", "$INSUNITS", "70", "4", "9", "$MEASUREMENT", "70", "1", "0", "ENDSEC");
  push("0", "SECTION", "2", "ENTITIES");
  for (const { sign, x: ox, y: oy } of placed) {
    const { W, H: h, cornerR: r, p } = sign;
    const X = (x) => (ox + x).toFixed(3), Y = (y) => (H - oy - y).toFixed(3); // DXF has y up
    const line = (x1, y1, x2, y2) => push("0", "LINE", "8", "PLATE",
      "10", X(x1), "20", Y(y1), "30", "0", "11", X(x2), "21", Y(y2), "31", "0");
    const circle = (layer, x, y, radius) => push("0", "CIRCLE", "8", layer,
      "10", X(x), "20", Y(y), "30", "0", "40", radius.toFixed(3));
    // Plate contour: 4 lines, with corner radius also 4 arcs
    if (r > 0.001) {
      line(r, h, W - r, h); line(W, h - r, W, r); line(W - r, 0, r, 0); line(0, r, 0, h - r);
      for (const [cx, cy, from, to] of [[r, h - r, 180, 270], [W - r, h - r, 270, 360], [W - r, r, 0, 90], [r, r, 90, 180]]) {
        push("0", "ARC", "8", "PLATE", "10", X(cx), "20", Y(cy), "30", "0",
          "40", r.toFixed(3), "50", String(from), "51", String(to));
      }
    } else {
      line(0, h, W, h); line(W, h, W, 0); line(W, 0, 0, 0); line(0, 0, 0, h);
    }
    for (const d of sign.dots) circle("BRAILLE", d.x, d.y, p.drillDia / 2);
    for (const m of sign.holes) circle("MOUNT", m.x, m.y, p.holeDia / 2);
    // Raised text and symbol as closed polylines on their own layers
    for (const [layer, contours] of [["TEXT", sign.contours.text], ["SYMBOL", sign.contours.symbol]]) {
      for (const contour of contours) {
        push("0", "POLYLINE", "8", layer, "66", "1", "10", "0", "20", "0", "30", "0", "70", "1");
        for (const [x, y] of contour) push("0", "VERTEX", "8", layer, "10", X(x), "20", Y(y), "30", "0");
        push("0", "SEQEND", "8", layer);
      }
    }
  }
  push("0", "ENDSEC", "0", "EOF");
  return out.join("\n") + "\n";
}

const signDxf = (sign) => placedDxf([{ sign, x: 0, y: 0 }], sign.H);
