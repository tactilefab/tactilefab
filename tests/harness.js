/* Runs the real app in Node: the fields of index.html become a minimal DOM and
 * fetch reads from disk, so the tests exercise the same code as the browser.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file));

class El {
  constructor() {
    Object.assign(this, { style: {}, on: {}, value: "", checked: false, textContent: "", innerHTML: "" });
    this.classList = { add() {} };
  }
  addEventListener(type, fn) { (this.on[type] = this.on[type] || []).push(fn); }
  fire(type, event = {}) { for (const fn of this.on[type] || []) fn(event); }
}

function fieldsFromHtml(html) {
  const els = {};
  for (const [, attrs] of html.matchAll(/<\w+([^>]*\bid="[^"]+"[^>]*)>/g)) {
    const el = new El();
    el.value = (attrs.match(/\bvalue="([^"]*)"/) || [, ""])[1];
    el.checked = /\bchecked\b/.test(attrs);
    els[attrs.match(/\bid="([^"]+)"/)[1]] = el;
  }
  for (const [, id, body] of html.matchAll(/<select id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    els[id].value = (body.match(/value="([^"]+)" selected/) || body.match(/value="([^"]+)"/) || [, ""])[1];
  }
  for (const [, id, body] of html.matchAll(/<textarea id="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g)) els[id].value = body;
  return els;
}

async function createApp({ language = "sv-SE" } = {}) {
  const html = read("index.html").toString();
  const els = fieldsFromHtml(html);
  const stored = {};
  let init;
  const ctx = vm.createContext({
    console, TextDecoder, TextEncoder, Uint8Array,
    window: { addEventListener: (_, fn) => { init = fn; } },
    document: { getElementById: (id) => els[id] || null, querySelectorAll: () => [], documentElement: {} },
    navigator: { language },
    localStorage: { getItem: (k) => stored[k] || null, setItem: (k, v) => { stored[k] = v; } },
    fetch: async (url) => ({ ok: true, arrayBuffer: async () => new Uint8Array(read(url)).buffer }),
    opentype: require("../vendor/opentype/opentype.min.js"),
    createLiblouis: require("../vendor/liblouis/liblouis.js"),
  });
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) {
    if (!file.startsWith("vendor/")) vm.runInContext(read(file).toString(), ctx, { filename: file });
  }
  await init();

  const run = (code) => vm.runInContext(code, ctx);
  const app = {
    run,
    get: (id) => els[id].value,
    html: (id) => els[id].innerHTML,
    exportOpen: () => !els[els.mode.value === "list" ? "dlzip" : "dlsvg"].disabled,
    // The sign shown, with the files it would save
    sign: () => {
      const sign = run("current.items[selected].sign");
      return Object.assign(Object.create(sign), sign.invalid ? {} : { svg: run("signSvg")(sign), dxf: run("signDxf")(sign) });
    },
    list: () => run("current"),
    files: () => run("listFiles(current.items, current.sheets, readParams().sheetW, readParams().sheetH)"),
    fill(values) {
      for (const [id, v] of Object.entries(values)) {
        if (typeof v === "boolean") els[id].checked = v; else els[id].value = String(v);
        els[id].fire("input");
      }
    },
    set(values) { app.fill(values); return app.sign(); },
    setList(values) { app.fill({ mode: "list", ...values }); return app.list(); },
  };
  return app;
}

// Entities of a DXF as [type, {groupCode: value}]
function parseDxf(text) {
  const rows = text.trimEnd().split("\n");
  const entities = [];
  for (let i = 0; i < rows.length; i += 2) {
    if (rows[i] === "0") entities.push([rows[i + 1], {}]);
    else entities[entities.length - 1][1][rows[i]] = rows[i + 1];
  }
  return entities;
}

// Closed polylines on a layer, y down from the top of an area H high
function contoursOf(dxf, layer, H) {
  const contours = [];
  for (const [type, g] of parseDxf(dxf)) {
    if (g[8] !== layer) continue;
    if (type === "POLYLINE") contours.push([]);
    if (type === "VERTEX") contours[contours.length - 1].push([+g[10], H - +g[20]]);
  }
  return contours;
}

function bounds(contours) {
  const xs = contours.flat().map((p) => p[0]), ys = contours.flat().map((p) => p[1]);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

module.exports = { read, createApp, parseDxf, contoursOf, bounds };
