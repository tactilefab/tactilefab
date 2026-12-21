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
  constructor(tag) {
    Object.assign(this, { tag, attrs: {}, children: [], style: {}, on: {}, value: "", checked: false, textContent: "" });
    this.classList = { add() {} };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(type, fn) { (this.on[type] = this.on[type] || []).push(fn); }
  fire(type) { for (const fn of this.on[type] || []) fn({}); }
  get innerHTML() { return this.html || ""; }
  set innerHTML(v) { this.html = v; this.children = []; }
  toString() {
    const attrs = Object.entries(this.attrs).map(([k, v]) => ` ${k}="${v}"`).join("");
    return `<${this.tag}${attrs}>${this.children.join("")}</${this.tag}>`;
  }
}

function fieldsFromHtml(html) {
  const els = {};
  for (const [, tag, attrs] of html.matchAll(/<(\w+)([^>]*\bid="[^"]+"[^>]*)>/g)) {
    const el = new El(tag);
    el.value = (attrs.match(/\bvalue="([^"]*)"/) || [, ""])[1];
    el.checked = /\bchecked\b/.test(attrs);
    els[attrs.match(/\bid="([^"]+)"/)[1]] = el;
  }
  for (const [, id, body] of html.matchAll(/<select id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    els[id].value = (body.match(/value="([^"]+)" selected/) || body.match(/value="([^"]+)"/))[1];
  }
  for (const [, id, body] of html.matchAll(/<textarea id="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g)) els[id].value = body;
  return els;
}

async function createApp({ language = "sv-SE" } = {}) {
  const els = fieldsFromHtml(read("index.html").toString());
  const stored = {};
  let init;
  const ctx = vm.createContext({
    console, TextDecoder, Uint8Array,
    window: { addEventListener: (_, fn) => { init = fn; } },
    document: {
      getElementById: (id) => els[id] || null,
      createElementNS: (_, tag) => new El(tag),
      querySelectorAll: () => [],
      documentElement: {},
    },
    navigator: { language },
    localStorage: { getItem: (k) => stored[k] || null, setItem: (k, v) => { stored[k] = v; } },
    XMLSerializer: class { serializeToString(el) { return String(el); } },
    fetch: async (url) => ({ ok: true, arrayBuffer: async () => new Uint8Array(read(url)).buffer }),
    opentype: require("../vendor/opentype/opentype.min.js"),
    createLiblouis: require("../vendor/liblouis/liblouis.js"),
  });
  for (const file of ["i18n.js", "ll.js", "app.js"]) vm.runInContext(read(file).toString(), ctx, { filename: file });
  await init();

  const app = {
    get: (id) => els[id].value,
    exportOpen: () => !els.dlsvg.disabled,
    state: () => ctx.window.__taktil,
    click(id) { els[id].fire("click"); return app; },
    set(values) {
      for (const [id, v] of Object.entries(values)) {
        if (typeof v === "boolean") els[id].checked = v; else els[id].value = String(v);
        els[id].fire("input");
      }
      return ctx.window.__taktil;
    },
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

module.exports = { ROOT, read, createApp, parseDxf };
