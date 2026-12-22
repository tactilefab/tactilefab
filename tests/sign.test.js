"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { read, createApp, parseDxf, contoursOf, bounds } = require("./harness.js");

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.002, `${msg || "value"}: ${a}, expected ${b}`);

// Raised text and symbol are read back from the DXF, not from the app's own numbers
function textOf(sign) {
  const contours = contoursOf(sign.dxf, "TEXT", sign.H);
  return { contours, ...bounds(contours) };
}
const symbolOf = (sign) => bounds(contoursOf(sign.dxf, "SYMBOL", sign.H));

const OPEN = (app, sign, label) => {
  assert.deepEqual([...sign.errors], [], label);
  assert.equal(app.exportOpen(), true, label);
};
const BLOCKED = (app, sign, label) => {
  assert.ok(sign.errors.length > 0, `${label}: expected an error`);
  assert.equal(app.exportOpen(), false, `${label}: export should be closed`);
};

test("Swedish braille for common sign texts", async () => {
  const app = await createApp();
  const expected = {
    "Reception": "⠗⠑⠉⠑⠏⠞⠊⠕⠝", "WC": "⠺⠉", "RWC": "⠗⠺⠉", "Omkläd Herr": "⠕⠍⠅⠇⠜⠙⠀⠓⠑⠗⠗",
    "Vilrum": "⠧⠊⠇⠗⠥⠍", "Städrum": "⠎⠞⠜⠙⠗⠥⠍", "Ledstång": "⠇⠑⠙⠎⠞⠡⠝⠛", "Växjö": "⠧⠜⠭⠚⠪",
    "Plan 2": "⠏⠇⠁⠝⠀⠼⠃", "Rum 214": "⠗⠥⠍⠀⠼⠃⠁⠙", "Rum 12B": "⠗⠥⠍⠀⠼⠁⠃⠱⠃", "Kök & matsal": "⠅⠪⠅⠀⠯⠀⠍⠁⠞⠎⠁⠇",
  };
  for (const [text, braille] of Object.entries(expected)) {
    assert.equal(app.set({ signtext: text }).lines[0].brl, braille, text);
  }
  assert.equal(app.set({ signtext: "WC", lowercase: false }).lines[0].brl, "⠠⠠⠺⠉");
});

test("English contracted braille for common sign texts", async () => {
  const app = await createApp({ language: "en-US" });
  const expected = {
    "Conference room 214": "⠒⠋⠻⠰⠑⠀⠗⠕⠕⠍⠀⠼⠃⠁⠙", "Restroom": "⠗⠑⠌⠗⠕⠕⠍", "Men": "⠍⠢", "Women": "⠺⠕⠍⠢",
    "Exit": "⠑⠭⠊⠞", "Room 1A": "⠗⠕⠕⠍⠀⠼⠁⠰⠁",
  };
  for (const [text, braille] of Object.entries(expected)) {
    assert.equal(app.set({ signtext: text }).lines[0].brl, braille, text);
  }
});

test("dot, cell and line spacing are exact", async () => {
  const app = await createApp();
  for (const [dotCC, cellCC, lineCC] of [[2.5, 6, 10], [2.34, 6.2, 10.1]]) {
    const d = app.set({ signtext: "ll\nll", dotCC, cellCC, lineCC }).dots; // l = dots 1, 2, 3
    assert.equal(d.length, 12);
    near(d[1].y - d[0].y, dotCC, "dot spacing");
    near(d[3].x - d[0].x, cellCC, "cell spacing");
    near(d[6].y - d[0].y, lineCC, "line spacing");
  }
});

test("cap height is exact", async () => {
  const app = await createApp();
  for (const capHeight of [15, 25, 40]) {
    const text = textOf(app.set({ signtext: "H", capHeight }));
    near(text.bottom - text.top, capHeight, "cap height");
  }
});

test("accents stay on the plate with the full margin", async () => {
  const app = await createApp();
  for (const word of ["Åre", "Återvinning", "Ängen", "Översikt", "Étage", "Über"]) {
    for (const [capHeight, pad] of [[15, 5], [25, 5], [25, 10], [40, 10]]) {
      const state = app.set({ signtext: word, capHeight, pad });
      OPEN(app, state, word);
      assert.ok(textOf(state).top >= pad - 0.002, `${word} ${capHeight} mm: ink ${textOf(state).top} mm from the edge`);
    }
  }
});

test("a fixed plate too low for the accent is refused", async () => {
  const app = await createApp();
  const common = { sizemode: "fixed", plateW: 260, plateH: 52, capHeight: 25, pad: 5 };
  OPEN(app, app.set({ ...common, signtext: "Hiss" }), "without accent");
  BLOCKED(app, app.set({ signtext: "Återvinning" }), "with accent");
  OPEN(app, app.set({ plateH: 58 }), "higher plate");
});

test("commas and brackets keep their distance to the braille and the next line", async () => {
  const app = await createApp();
  const state = app.set({ signtext: "Kök (personal), 2", gap: 10 });
  const brailleTop = Math.min(...state.dots.map((d) => d.y)) - state.p.dotDia / 2;
  assert.ok(brailleTop - textOf(state).bottom >= 10 - 0.002);

  const two = textOf(app.set({ signtext: "Kök (personal)\nÉtage", capHeight: 25 })).contours;
  const rowOf = (c) => Math.min(...c.map((p) => p[1]));
  const split = 10 + 25 + 12.5; // no contour of line 2 can start above this
  const line1 = Math.max(...two.filter((c) => rowOf(c) < split - 10).flat().map((p) => p[1]));
  const line2 = Math.min(...two.filter((c) => rowOf(c) >= split - 10).flat().map((p) => p[1]));
  assert.ok(line2 - line1 >= 2.4, `only ${line2 - line1} mm between the lines`);
});

test("plates without accents keep their size", async () => {
  const app = await createApp();
  near(app.set({ signtext: "Reception" }).H, 61, "one line");
  near(app.set({ signtext: "Reception\nVåning 2" }).H, 108.5, "two lines");
});

test("characters missing from the font block export", async () => {
  const app = await createApp();
  for (const word of ["Лифт", "WC ♿", "Paus ☕"]) BLOCKED(app, app.set({ signtext: word }), word);
  OPEN(app, app.set({ signtext: "Лифт", showtext: false }), "braille only");
  OPEN(app, app.set({ signtext: "Rum\t2", showtext: true }), "a pasted tab counts as a space");
});

test("measurements that cannot give a readable sign block export", async () => {
  for (const values of [
    { dotDia: 0 }, { drillDia: 0 }, { capHeight: 0 }, { capHeight: "" }, { pad: -3 }, { gap: -5 }, { letterSpacing: -2 },
    { cellCC: 3 }, { cellCC: 5 }, { dotCC: 0.8 }, { drillDia: 5 }, { lineCC: 4 },
    { holes: "4", holeEdge: 1 }, { sizemode: "fixed", plateW: 0 },
  ]) {
    const app = await createApp();
    app.set({ signtext: "Reception\nVåning 2" });
    BLOCKED(app, app.set(values), JSON.stringify(values));
  }
});

test("line spacing is ignored on a one-line sign", async () => {
  const app = await createApp();
  OPEN(app, app.set({ signtext: "Hiss", lineCC: 4 }), "one line");
});

test("Swedish measurements far from the guide values give a warning", async () => {
  const app = await createApp();
  assert.equal(app.sign().warnings.length, 0);
  assert.equal(app.set({ cellCC: 7 }).warnings.length, 1);
  assert.equal(app.set({ cellCC: 6.2 }).warnings.length, 0);
});

test("ADA start values pass the app's own checks", async () => {
  const app = await createApp({ language: "en-US" });
  for (const text of ["Reception", "Restroom", "Exit", "Stair A", "Laundry\nRoom 12", "AVAIL QA"]) {
    const state = app.set({ signtext: text });
    OPEN(app, state, text);
    assert.deepEqual([...state.warnings], [], text);
  }
});

test("ADA deviations give a warning", async () => {
  for (const values of [{ bold: true }, { letterSpacing: 0 }, { letterSpacing: 20 }, { table: "en-g1" }, { table: "sv" }]) {
    const app = await createApp({ language: "en-US" });
    assert.equal(app.set({ signtext: "Restroom", ...values }).warnings.length > 0, true, JSON.stringify(values));
  }
});

test("raised text and braille share the same centre", async () => {
  const app = await createApp({ language: "en-US" });
  const state = app.set({ signtext: "HIH", align: "center" });
  const text = textOf(state);
  assert.ok(Math.abs((text.left + text.right) / 2 - state.W / 2) < 0.05);
});

test("translation and standard follow the language until the user chooses", async () => {
  const profile = (app) => [app.get("table"), app.get("standard"), app.get("letterSpacing")].map(String);
  assert.deepEqual(profile(await createApp({ language: "sv-SE" })), ["sv", "sv", "0"]);
  assert.deepEqual(profile(await createApp({ language: "de-DE" })), ["en-g2", "ada", "3.2"]);

  const app = await createApp({ language: "en-GB" });
  app.set({ lang: "sv" });
  assert.deepEqual(profile(app), ["sv", "sv", "0"]);
  app.set({ standard: "ada" });
  app.set({ lang: "en" });
  assert.deepEqual(profile(app), ["sv", "ada", "0"]);
});

test("the DXF states millimeters and matches the plate", async () => {
  const app = await createApp();
  const state = app.set({ signtext: "Omkläd\nDam", sizemode: "fixed", plateW: 150, plateH: 150,
    capHeight: 18, cornerR: 5, holes: "4", align: "center" });
  OPEN(app, state, "150 × 150");
  assert.match(state.dxf, /\$INSUNITS\n70\n4\n/);

  const entities = parseDxf(state.dxf);
  const count = (type, layer) => entities.filter(([ty, g]) => ty === type && g[8] === layer).length;
  assert.equal(count("CIRCLE", "BRAILLE"), state.dots.length);
  assert.equal(count("CIRCLE", "MOUNT"), 4);
  assert.equal(count("LINE", "PLATE"), 4);
  assert.equal(count("ARC", "PLATE"), 4);
  assert.equal(count("POLYLINE", "TEXT"), count("SEQEND", "TEXT"));

  const xs = [], ys = [];
  for (const [type, g] of entities) if (type === "LINE") { xs.push(+g[10], +g[11]); ys.push(+g[20], +g[21]); }
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [0, 150, 0, 150]);

  for (const c of textOf(state).contours) {
    c.forEach((a, i) => {
      const b = c[(i + 1) % c.length];
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 0, "zero-length segment");
    });
  }
});

test("SVG and DXF hold the same braille", async () => {
  const app = await createApp();
  const state = app.set({ signtext: "Växjö\nRum 12B" });
  const svg = [...state.svg.matchAll(/cx="([\d.]+)" cy="([\d.]+)"[^>]*brailledot/g)].map((m) => [+m[1], +m[2]]);
  const dxf = parseDxf(state.dxf).filter(([, g]) => g[8] === "BRAILLE").map(([, g]) => [+g[10], state.H - +g[20]]);
  assert.equal(svg.length, dxf.length);
  svg.forEach(([x, y], i) => { near(x, dxf[i][0]); near(y, dxf[i][1]); });
});

test("both languages have every text, and no message shows an internal field name", async () => {
  const app = await createApp({ language: "en-US" });
  const strings = app.run("STRINGS"), keys = (o) => Object.keys(o).sort();
  assert.deepEqual(keys(strings.sv), keys(strings.en));
  for (const [, key] of read("index.html").toString().matchAll(/data-i18n="([^"]+)"/g)) assert.ok(strings.sv[key], key);
  for (const lang of ["sv", "en"]) {
    assert.deepEqual(keys(strings[lang].symbolNames), keys(app.run("SYMBOLS")));
    assert.deepEqual(keys(strings[lang].arrowNames), keys(app.run("ARROWS")));
  }

  const { warnings } = app.set({ dotDia: 1, dotCC: 2.6, cellCC: 6, lineCC: 10, capHeight: 10, gap: 5 });
  assert.equal(warnings.length >= 6, true);
  for (const w of warnings) assert.doesNotMatch(w, /dotDia|dotCC|cellCC|lineCC|capHeight|undefined|NaN/);
});

/* ---------- Arrows ---------- */

test("arrows are as large as the capitals in every direction", async () => {
  const app = await createApp();
  for (const arrow of "←→↑↓↖↗↘↙") {
    const sign = app.set({ signtext: "H " + arrow, capHeight: 20 });
    OPEN(app, sign, arrow);
    const contours = contoursOf(sign.dxf, "TEXT", sign.H);
    const a = bounds(contours.slice(-1)), letter = bounds(contours.slice(0, -1));
    near(Math.max(a.right - a.left, a.bottom - a.top), 20, `${arrow} size`);
    near((a.top + a.bottom) / 2, (letter.top + letter.bottom) / 2, `${arrow} middle`);
    assert.ok(a.left - letter.right > 3, `${arrow} touches the letter`);
  }
});

test("Swedish braille only gets arrows it has signs for", async () => {
  const app = await createApp();
  assert.equal(app.set({ signtext: "A →" }).lines[0].brl, "⠁⠀⠒⠕");
  assert.equal(app.set({ signtext: "← A" }).lines[0].brl, "⠪⠒⠀⠁");
  assert.equal(app.sign().warnings.length, 0);
  for (const arrow of "↑↓↖↗↘↙") { // phonetic signs or spelled out in the table
    const sign = app.set({ signtext: "A " + arrow });
    assert.equal(sign.lines[0].brl, "⠁", arrow);
    assert.equal(sign.warnings.length, 1, arrow);
  }
  BLOCKED(app, app.set({ signtext: "↑" }), "only an arrow gives no braille");
});

test("English braille has all arrows, and they can be left out", async () => {
  const app = await createApp({ language: "en-US" });
  const expected = { "←": "⠪", "→": "⠕", "↑": "⠬", "↓": "⠩", "↖": "⠱", "↗": "⠎", "↘": "⠣", "↙": "⠜" };
  for (const [arrow, sign] of Object.entries(expected)) {
    assert.equal(app.set({ signtext: "Exit " + arrow }).lines[0].brl, "⠑⠭⠊⠞⠀⠰⠳" + sign, arrow);
    assert.deepEqual([...app.sign().warnings], [], arrow);
  }
  assert.equal(app.set({ arrowbraille: false }).lines[0].brl, "⠑⠭⠊⠞");
  assert.equal(app.sign().warnings.length, 0);
});

test("arrows from other programs are understood", async () => {
  const app = await createApp();
  assert.equal(app.set({ signtext: "A ➡️" }).lines[0].raw, "A →");
  OPEN(app, app.sign(), "emoji arrow");
});

/* ---------- Symbols ---------- */

test("every symbol is a clean outline that fills the width of its box", async () => {
  const app = await createApp();
  const area = (c) => Math.abs(c.reduce((sum, [x, y], i) => {
    const [x2, y2] = c[(i + 1) % c.length];
    return sum + x * y2 - x2 * y;
  }, 0) / 2);
  // From the corners of one contour to the sides of another
  const distance = (from, to) => Math.min(...from.map(([px, py]) => Math.min(...to.map(([x1, y1], i) => {
    const [x2, y2] = to[(i + 1) % to.length], dx = x2 - x1, dy = y2 - y1;
    const u = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - x1 - u * dx, py - y1 - u * dy);
  }))));
  for (const [key, { w, d }] of Object.entries(app.run("SYMBOLS"))) {
    const contours = app.run("flattenPath")(app.run("parsePath")(d));
    const b = bounds(contours);
    assert.ok(b.top >= -0.01 && b.bottom <= 100.01, `${key}: ${JSON.stringify(b)}`);
    assert.ok(Math.abs(b.left) < 0.02 && Math.abs(b.right - w) < 0.02, `${key}: ${JSON.stringify(b)}, box ${w}`);
    for (const c of contours) assert.ok(area(c) > 5, `${key} has a stray fragment of ${area(c)}`);
    contours.forEach((a, i) => contours.slice(i + 1).forEach((b) => {
      const gap = Math.min(distance(a, b), distance(b, a));
      assert.ok(gap > 2.7, `${key} has parts only ${gap.toFixed(2)} units apart`);
    }));
  }
});

test("symbols keep their distance and get their own layer", async () => {
  const app = await createApp();
  for (const symbol of Object.keys(app.run("SYMBOLS"))) {
    const above = app.set({ signtext: "Till", symbol, symbolPos: "above", symbolH: 50, symbolGap: 12 });
    OPEN(app, above, symbol);
    assert.ok(textOf(above).top - symbolOf(above).bottom >= 12 - 0.01, `${symbol} above`);
    const left = app.set({ symbolPos: "left" });
    OPEN(app, left, symbol);
    assert.ok(textOf(left).left - symbolOf(left).right >= 12 - 0.01, `${symbol} left`);
    assert.ok(Math.min(...left.dots.map((d) => d.x)) > symbolOf(left).right, `${symbol} beside the braille`);
  }
});

test("a symbol above the text starts in the middle, until the user has chosen", async () => {
  const app = await createApp();
  const middle = ({ left, right }) => (left + right) / 2;
  const align = (values) => app.set(values).p.align;
  assert.equal(align({ signtext: "HIH", sizemode: "fixed", plateW: 150, plateH: 150, capHeight: 15, symbolH: 50 }), "left");

  const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.02, `${msg}: ${a}, expected ${b}`);
  const symbols = app.run("Object.keys(SYMBOLS)");
  for (const symbol of symbols) {
    const sign = app.set({ symbol });
    OPEN(app, sign, symbol);
    assert.equal(app.get("align"), "center"); // the field shows what the sign does
    close(middle(symbolOf(sign)), 75, symbol);
    near(middle(textOf(sign)), 75, "text");
  }

  assert.equal(align({ symbolPos: "left" }), "left");
  assert.equal(align({ symbolPos: "above" }), "center");
  assert.equal(align({ symbol: "" }), "left");

  app.set({ align: "left" });
  for (const symbol of symbols) close(symbolOf(app.set({ symbol })).left, 10, `${symbol} from the left`);
  app.set({ align: "center" });
  assert.equal(align({ symbol: "" }), "center");
});

test("signs in a series line up, with and without accents and descenders", async () => {
  const app = await createApp();
  for (const more of [{ symbol: "" }, { symbol: "man", symbolH: 60 }, { symbol: "man", symbolPos: "left" }]) {
    const at = (signtext) => {
      const sign = app.set({ signtext, sizemode: "fixed", plateW: 200, plateH: 150, capHeight: 20, ...more });
      OPEN(app, sign, signtext);
      const h = bounds(contoursOf(sign.dxf, "TEXT", sign.H).slice(0, 1)); // the letter H
      return { h: h.top, symbol: more.symbol ? symbolOf(sign).top : 0, braille: sign.dots[0].y };
    };
    const plain = at("Hall");
    for (const word of ["Håll", "Hall, 2", "Håll (Q)"]) {
      near(at(word).h, plain.h, `${word} letters ${JSON.stringify(more)}`);
      near(at(word).symbol, plain.symbol, `${word} symbol ${JSON.stringify(more)}`);
    }
    near(at("Håll").braille, plain.braille, "braille");
  }
});

test("an accent never reaches the symbol above it", async () => {
  const app = await createApp();
  const sign = app.set({ signtext: "Återvinning", symbol: "man", symbolGap: 0, capHeight: 25 });
  assert.ok(textOf(sign).top - symbolOf(sign).bottom >= 2.4);
});

test("a symbol that does not fit is refused", async () => {
  const app = await createApp();
  const common = { signtext: "WC", symbol: "man", sizemode: "fixed", plateW: 150, plateH: 150, capHeight: 20, align: "center" };
  const sign = app.set({ ...common, symbolH: 80 });
  OPEN(app, sign, "80 mm");
  const s = symbolOf(sign), t = textOf(sign);
  assert.ok(Math.abs((s.left + s.right) / 2 - 75) < 0.05 && Math.abs((t.left + t.right) / 2 - 75) < 0.6, "centred");
  BLOCKED(app, app.set({ symbolH: 100 }), "100 mm");
  BLOCKED(app, app.set({ symbolH: 0 }), "0 mm");
});

test("ADA pictogram rules", async () => {
  const app = await createApp({ language: "en-US" });
  const warnings = (values) => app.set(values).warnings.length;
  assert.equal(warnings({ signtext: "Men", symbol: "man" }), 0);
  assert.equal(warnings({ symbolH: 100 }), 1);                         // field below 150 mm
  assert.equal(warnings({ symbol: "accessible" }), 0);                 // exempt, 703.7
  assert.equal(warnings({ symbol: "man", symbolH: 130, symbolPos: "left" }), 1);
  assert.equal(warnings({ symbolPos: "above", symbolGap: 5, symbolH: 140 }), 1);
});

test("mounting holes warn when they hit the symbol, not when they are beside it", async () => {
  const app = await createApp();
  const common = { signtext: "WC", symbol: "man", symbolH: 80, sizemode: "fixed", plateW: 150, plateH: 150, align: "center", capHeight: 20 };
  assert.equal(app.set({ ...common, holes: "4", holeEdge: 8 }).warnings.length, 0);
  assert.equal(app.set({ holes: "2", holeEdge: 70 }).warnings.length, 1);
});
