"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const { createApp, parseDxf } = require("./harness.js");

const plain = (v) => JSON.parse(JSON.stringify(v)); // objects from the app live in another realm

test("rows from Excel, typed rows and quoted cells are read the same way", async () => {
  const app = await createApp();
  const parse = (text, symbol = "") => plain(app.run("parseList")(text, symbol))
    .map(({ content, qty, errors }) => [content.texts, content.symbol, qty, errors.length]);
  const expected = [[["Omkläd", "Dam"], "woman", 2, 0], [["RWC"], "accessible", 3, 0], [["Kök; personal"], "", 1, 0]];
  assert.deepEqual(parse("Omkläd / Dam\tdam\t2\nRWC\trwc\t3\nKök; personal\t\t\n"), expected);
  assert.deepEqual(parse('"Omkläd\nDam"\tDam\t2 st\r\nRWC\t3\tRWC (rullstol)\r\nKök; personal\t\t1\r\n'), expected);
  assert.deepEqual(parse('Omkläd / Dam; 2; dam\nRWC; wheelchair; 3\n"Kök; personal"'), expected);
  assert.deepEqual(parse("Text;Symbol;Antal\nHiss;hiss;1"), [[["Hiss"], "lift", 1, 0]]);
});

test("texts that look like something else stay texts", async () => {
  const app = await createApp();
  const texts = (text) => plain(app.run("parseList")(text, "")).map((r) => r.content.texts);
  assert.deepEqual(texts("214\nToalett/Dusch\n12\" rör; ; 2\nHiss 1–4"), [["214"], ["Toalett/Dusch"], ['12" rör'], ["Hiss 1–4"]]);
  assert.deepEqual(texts('"Kök\nHiss'), [['"Kök'], ["Hiss"]]); // a lone quote does not swallow the list
});

test("a symbol for all rows, unless the row says otherwise", async () => {
  const app = await createApp();
  const rows = plain(app.run("parseList")("WC\nHiss;hiss\nKontor;-", "man")).map((r) => r.content.symbol);
  assert.deepEqual(rows, ["man", "lift", ""]);
});

test("all signs in a list are centered when any of them has a symbol", async () => {
  const app = await createApp();
  const aligns = (listtext) => app.setList({ listtext }).items.map(({ sign }) => sign.p.align).join();
  assert.equal(aligns("Kontor\nExpedition"), "left,left");
  assert.equal(aligns("Kontor\nWC; dam"), "center,center");
  app.fill({ align: "left" });
  assert.equal(aligns("Kontor\nWC; herr"), "left,left");
});

test("every symbol can be written with its name in both languages", async () => {
  const app = await createApp();
  for (const lang of ["sv", "en"]) {
    for (const [key, name] of Object.entries(app.run("STRINGS")[lang].symbolNames)) {
      assert.equal(app.run("symbolKey")(name.toUpperCase()), key, name);
    }
  }
});

test("own braille in a column of its own is used as it is", async () => {
  const app = await createApp();
  const { items, errors } = app.setList({ listtext: "Omkläd / Dam; dam; ⠕⠍ / ⠙⠁⠍; 2" });
  assert.deepEqual([...errors], []);
  assert.deepEqual(plain(items[0].sign.lines.map((l) => l.brl)), ["⠕⠍", "⠙⠁⠍"]);
});

test("mistakes in the list name the sign and close the export", async () => {
  const app = await createApp();
  for (const [row, pattern] of [["Kök; kylskåp", /Skylt 2.*kylskåp/], ["Kök; ; 0", /Skylt 2.*antalet/], ["; dam", /Skylt 2.*text saknas/], ["Лифт", /Skylt 2.*typsnittet/]]) {
    const { errors } = app.setList({ listtext: "Hiss\n" + row });
    assert.equal(errors.length, 1, row);
    assert.match(errors[0], pattern);
    assert.equal(app.exportOpen(), false, row);
  }
});

test("the same message for several signs is shown once", async () => {
  const app = await createApp();
  const warnings = (listtext, more = {}) => [...app.setList({ listtext, ...more }).warnings];
  assert.match(warnings("A ↑\nHiss\nB ↑")[0], /^Skylt 1, 3: /);
  assert.equal(warnings("A ↑\nHiss\nB ↑").length, 1);
  assert.doesNotMatch(warnings("Kök\nHiss", { cellCC: 7 })[0], /^Skylt/); // concerns all
});

const overlaps = (a, b, gap) => a.x < b.x + b.sign.W + gap - 1e-6 && b.x < a.x + a.sign.W + gap - 1e-6 &&
                                a.y < b.y + b.sign.H + gap - 1e-6 && b.y < a.y + a.sign.H + gap - 1e-6;

test("all copies lie on the sheets with the gap around them", async () => {
  const app = await createApp();
  for (const values of [
    { listtext: "WC / Dam; dam; 7\nWC / Herr; herr; 7\nRWC; rwc; 3\nStädrum; städ; 2\nVilrum; vilrum; 2", sizemode: "fixed", plateW: 150, plateH: 150, symbolH: 50, capHeight: 15 },
    { listtext: "A →; 9\nReception; 4\nOmkläd / Dam; dam; 5\nKonferensrum 214; 12", sizemode: "auto", sheetW: 600, sheetH: 400, sheetGap: 6 },
  ]) {
    const { items, sheets, errors } = app.setList(values);
    assert.deepEqual([...errors], []);
    const { sheetW, sheetH, sheetGap: gap } = app.run("readParams()");
    assert.equal(sheets.flat().length, items.reduce((sum, i) => sum + i.qty, 0));
    for (const { sign, qty } of items) assert.equal(sheets.flat().filter((c) => c.sign === sign).length, qty);
    for (const sheet of sheets) {
      sheet.forEach((a, i) => {
        assert.ok(a.x >= gap - 1e-6 && a.y >= gap - 1e-6, "edge");
        assert.ok(a.x + a.sign.W + gap <= sheetW + 1e-6 && a.y + a.sign.H + gap <= sheetH + 1e-6, "edge");
        for (const b of sheet.slice(i + 1)) assert.ok(!overlaps(a, b, gap), "overlap");
      });
    }
    assert.ok(sheets.length > 0 && app.exportOpen());
  }
});

test("a sign larger than the sheet closes the export, also with the override", async () => {
  const app = await createApp();
  const { errors } = app.setList({ listtext: "Reception", sheetW: 200, sheetH: 200 });
  assert.equal(errors.length, 1);
  app.fill({ override: true });
  assert.equal(app.exportOpen(), false);
});

test("the sheet drawing holds every sign at its place, in every layer", async () => {
  const app = await createApp();
  app.setList({ listtext: "WC; dam; 3\nA →; 2", sizemode: "fixed", plateW: 100, plateH: 120, capHeight: 15, symbolH: 50, holes: "4", cornerR: 4, sheetW: 500, sheetH: 300 });
  const { items } = app.list();
  const entities = parseDxf(app.files()[1].text);
  const count = (type, layer) => entities.filter(([ty, g]) => ty === type && g[8] === layer).length;
  assert.equal(count("ARC", "PLATE"), 5 * 4);
  assert.equal(count("CIRCLE", "MOUNT"), 5 * 4);
  assert.equal(count("CIRCLE", "BRAILLE"), items[0].sign.dots.length * 3 + items[1].sign.dots.length * 2);
  assert.equal(count("POLYLINE", "SYMBOL"), items[0].sign.contours.symbol.length * 3);
  for (const [, g] of entities) {
    for (const [code, max] of [[10, 500], [11, 500], [20, 300], [21, 300]]) {
      if (g[code] !== undefined) assert.ok(+g[code] >= 0 && +g[code] <= max, `${code}: ${g[code]}`);
    }
  }
});

test("file names are safe, and only single signs carry the number of copies", async () => {
  const app = await createApp();
  app.setList({ listtext: "WC Dam/Herr; dam/herr; 7\nA →\nKök: \"nya\" ...; ; 2" });
  assert.deepEqual(plain(app.files().map((f) => f.name).filter((n) => n.endsWith(".dxf"))), [
    "Ark 1.dxf", "enskilda skyltar/1 WC Dam-Herr - 7 st.dxf",
    "enskilda skyltar/2 A höger - 1 st.dxf", "enskilda skyltar/3 Kök- -nya- - 2 st.dxf",
  ]);
});

test("the ZIP holds the files unchanged", async () => {
  const app = await createApp();
  app.setList({ listtext: "Ärende →; 2\nHiss; hiss" });
  const files = app.files();
  const archive = Buffer.from(app.run("zip")(files));
  let at = archive.readUInt32LE(archive.length - 6); // start of the directory
  assert.equal(archive.readUInt16LE(archive.length - 12), files.length);
  for (const { name, text } of files) {
    assert.equal(archive.readUInt32LE(at), 0x02014b50);
    const [crc, size, nameLength] = [archive.readUInt32LE(at + 16), archive.readUInt32LE(at + 24), archive.readUInt16LE(at + 28)];
    const local = archive.readUInt32LE(at + 42);
    assert.equal(archive.toString("utf8", at + 46, at + 46 + nameLength), name);
    const data = archive.subarray(local + 30 + nameLength, local + 30 + nameLength + size);
    assert.equal(data.toString("utf8"), text);
    assert.equal(zlib.crc32(data), crc);
    at += 46 + nameLength;
  }
});

test("the example list works in both languages", async () => {
  for (const language of ["sv-SE", "en-US"]) {
    const app = await createApp({ language });
    const { items, errors, warnings } = app.setList({});
    assert.equal(items.length, 4);
    assert.deepEqual([...errors, ...warnings], [], language);
    assert.equal(app.exportOpen(), true);
  }
});
