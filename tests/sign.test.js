"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("vm");
const { read, createApp, parseDxf } = require("./harness.js");

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.002, `${msg || "value"}: ${a}, expected ${b}`);

// Raised text as polylines in plate coordinates (y down), read back from the DXF
function textOf(state) {
  const contours = [];
  for (const [type, g] of parseDxf(state.dxf)) {
    if (type === "POLYLINE") contours.push([]);
    if (type === "VERTEX") contours[contours.length - 1].push([+g[10], state.H - +g[20]]);
  }
  const ys = contours.flat().map((p) => p[1]), xs = contours.flat().map((p) => p[0]);
  return { contours, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

const OPEN = (app, state, label) => {
  assert.deepEqual([...state.errors], [], label);
  assert.equal(app.exportOpen(), true, label);
};
const BLOCKED = (app, state, label) => {
  assert.ok(state.errors.length > 0, `${label}: expected an error`);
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
    const d = app.set({ signtext: "ll\nll", dotCC, cellCC, lineCC }).dotCenters; // l = dots 1, 2, 3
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
  const brailleTop = Math.min(...state.dotCenters.map((d) => d.y)) - state.params.dotDia / 2;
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
  for (const word of ["Utgång →", "Лифт", "WC ♿"]) BLOCKED(app, app.set({ signtext: word }), word);
  OPEN(app, app.set({ signtext: "Utgång →", showtext: false }), "braille only");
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
  assert.equal(app.state().warnings.length, 0);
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
  assert.equal(count("CIRCLE", "BRAILLE"), state.dotCenters.length);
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
  const strings = vm.runInNewContext(read("i18n.js").toString() + ";STRINGS", {
    localStorage: { getItem: () => null }, navigator: { language: "sv" }, document: {},
  });
  assert.deepEqual(Object.keys(strings.sv).sort(), Object.keys(strings.en).sort());
  for (const [, key] of read("index.html").toString().matchAll(/data-i18n="([^"]+)"/g)) assert.ok(strings.sv[key], key);

  const app = await createApp({ language: "en-US" });
  const { warnings } = app.set({ dotDia: 1, dotCC: 2.6, cellCC: 6, lineCC: 10, capHeight: 10, gap: 5 });
  assert.equal(warnings.length >= 6, true);
  for (const w of warnings) assert.doesNotMatch(w, /dotDia|dotCC|cellCC|lineCC|capHeight|undefined|NaN/);
});
