/* TactileFab Studio – the page itself: reads the fields, shows the result and
 * saves the files. Geometry is in sign.js, lists in list.js, UI strings in i18n.js.
 */
"use strict";

const ENTRY_FILES = ["unicode.dis", "sv-g0.utb", "en-ueb-g2.ctb", "en-ueb-g1.ctb"];
const TABLE_URL = "vendor/liblouis/tables/";

// Translation and standard a visitor starts with, per UI language
const LANG_DEFAULTS = {
  sv: { table: "sv", standard: "sv" },
  en: { table: "en-g2", standard: "ada" },
};

const NUMBERS = ["dotDia", "dotCC", "cellCC", "lineCC", "drillDia", "capHeight", "letterSpacing", "gap", "pad",
                 "plateW", "plateH", "cornerR", "holeDia", "holeEdge", "symbolH", "symbolGap",
                 "sheetW", "sheetH", "sheetGap"];
const FIELDS = [...NUMBERS, "mode", "signtext", "listtext", "brltext", "table", "standard", "lowercase", "showtext",
                "bold", "arrowbraille", "symbol", "symbolPos", "sizemode", "holes", "align", "override"];

const $ = (id) => document.getElementById(id);
const statusEl = $("status");
let current = null;  // what is shown: { items: [{ sign, qty }], sheets, errors, warnings, blocked }
let selected = 0;    // the row previewed in a list

/* ---------- Reading the fields ---------- */

function readParams() {
  const p = {};
  for (const id of NUMBERS) p[id] = parseFloat($(id).value) || 0;
  for (const id of ["sizemode", "holes", "align", "standard", "symbolPos"]) p[id] = $(id).value;
  p.tableKey = $("table").value;
  p.lowercase = $("lowercase").checked;
  p.showText = $("showtext").checked;
  p.bold = $("bold").checked;
  p.arrowBraille = $("arrowbraille").checked;
  return p;
}

const isList = () => $("mode").value === "list";
const show = (id, on) => { $(id).style.display = on ? "" : "none"; };

/* ---------- Showing the result ---------- */

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function messagesHtml(errors, warnings) {
  const block = (cls, icon, msgs) => msgs.length
    ? `<p class="${cls}">${icon} ${msgs.map(escapeHtml).join(`<br>${icon} `)}</p>` : "";
  return block("err", "⛔", errors) + block("warn", "⚠", warnings);
}

const strokeHtml = ({ p, stroke }) => p.showText
  ? "<br>" + t(STANDARDS[p.standard].strokeKey, stroke.mm.toFixed(1), stroke.pct.toFixed(1)) : "";

function signTable(sign) {
  const rows = sign.lines.map((l) => `
    <tr>
      <td>${escapeHtml(l.display)}</td>
      <td class="braille">${escapeHtml(l.brl)}</td>
      <td class="dim">${t("cellsWidth", l.dots.count, brailleLineWidth(l.dots.count, sign.p).toFixed(1))}</td>
    </tr>`).join("");
  return `<table>
      <tr><th>${t("thText")}</th><th>${t("thBraille")}</th><th></th></tr>${rows}
    </table>
    <p class="dim">${t("signSummary", sign.W.toFixed(1), sign.H.toFixed(1), sign.dots.length)}${strokeHtml(sign)}</p>`;
}

function listTable(items) {
  const rows = items.map(({ sign, qty, content }, i) => `
    <tr${i === selected ? ' class="selected"' : ""}>
      <td>${sign.errors.length ? "⛔ " : ""}${i + 1}</td>
      <td><button type="button" class="rowbtn" data-row="${i}">${escapeHtml(content.texts.join(" / ") || "–")}</button></td>
      <td class="braille">${escapeHtml(sign.lines.map((l) => l.brl).join(" / "))}</td>
      <td>${content.symbol ? escapeHtml(t("symbolNames")[content.symbol]) : ""}</td>
      <td>${qty}</td>
      <td class="dim">${sign.invalid ? "" : t("sizeWH", sign.W.toFixed(1), sign.H.toFixed(1))}</td>
    </tr>`).join("");
  return `<table>
      <tr>${["thNumber", "thText", "thBraille", "thSymbol", "thCopies", "thSize"].map((k) => `<th>${t(k)}</th>`).join("")}</tr>${rows}
    </table>`;
}

// The same message for several signs becomes one line with their numbers, or none when it concerns all
function groupMessages(items, kind) {
  const signs = new Map();
  items.forEach(({ sign }, i) => {
    for (const msg of new Set(sign[kind])) signs.set(msg, [...(signs.get(msg) || []), i + 1]);
  });
  return [...signs].map(([msg, numbers]) =>
    items.length > 1 && numbers.length === items.length ? msg : t("errSigns", numbers.join(", "), msg));
}

/* Errors block export unless the user explicitly overrides. From invalid values
 * there is nothing to export.
 */
function gate({ errors, items }) {
  const invalid = items.some(({ sign }) => sign.invalid);
  show("overriderow", errors.length > 0 && !invalid);
  if (!errors.length) $("override").checked = false;
  const open = !errors.length || (!invalid && $("override").checked);
  for (const id of ["dlsvg", "dldxf", "dlzip"]) $(id).disabled = !open;
  return !open;
}

function showEmpty() {
  current = null;
  $("preview").innerHTML = ""; $("sheets").innerHTML = "";
  $("readback").innerHTML = `<p class="dim">${t("emptyPrompt")}</p>`;
  show("overriderow", false);
  for (const id of ["dlsvg", "dldxf", "dlzip"]) $(id).disabled = true;
}

function renderSingle(p) {
  const lines = (id) => $(id).value.trimEnd().split("\n");
  if (!$("signtext").value.trim()) return showEmpty();
  const sign = buildSign(p, {
    texts: lines("signtext"), symbol: $("symbol").value,
    braille: p.tableKey === "paste" ? lines("brltext").map((s) => s.trim()) : null,
  });
  const { errors, warnings } = sign;
  current = { items: [{ sign, qty: 1 }], sheets: [], errors, warnings };
  $("preview").innerHTML = sign.invalid ? "" : signSvg(sign);
  $("readback").innerHTML = (sign.invalid ? "" : signTable(sign)) + messagesHtml(errors, warnings);
  $("sheets").innerHTML = "";
  current.blocked = gate(current);
}

function renderList(p, rows) {
  const items = rows.map((row) => {
    const sign = buildSign(p, row.content);
    sign.errors.push(...row.errors);
    return { ...row, sign };
  });
  if (!items.length) return showEmpty();
  selected = Math.min(selected, items.length - 1);

  const errors = groupMessages(items, "errors"), warnings = groupMessages(items, "warnings");
  let sheets = [];
  if (p.sheetW <= 0 || p.sheetH <= 0) errors.push(t("errNotPositive", t("sheetWHLabel")));
  else if (p.sheetGap < 0) errors.push(t("errNegative", t("sheetGapLabel")));
  else if (!items.some(({ sign }) => sign.invalid)) {
    sheets = layoutSheets(items, p.sheetW, p.sheetH, p.sheetGap) || [];
    if (!sheets.length) errors.push(t("errSheet"));
  }
  current = { items, sheets, errors, warnings };

  const { sign } = items[selected];
  const copies = items.reduce((sum, { qty }) => sum + qty, 0);
  $("preview").innerHTML = sign.invalid ? "" : signSvg(sign);
  $("readback").innerHTML = listTable(items) +
    (sheets.length ? `<p class="dim">${t("listSummary", items.length, copies, sheets.length)}${strokeHtml(sign)}</p>` : "") +
    messagesHtml(errors, warnings);
  $("sheets").innerHTML = sheets.map((placed, i) =>
    `<figure><figcaption>${t("sheetCaption", i + 1, placed.length)}</figcaption>${sheetSvg(placed, p.sheetW, p.sheetH)}</figure>`).join("");
  current.blocked = gate(current);
  // Without sheets there is no complete set of files to save
  if (!sheets.length) { current.blocked = true; $("dlzip").disabled = true; }
}

// A symbol above the text starts in the middle of the sign, everything else from
// the left, until the user has chosen
let alignTouched = false;
function applyAlignDefault(hasSymbol) {
  if (!alignTouched) $("align").value = hasSymbol && $("symbolPos").value === "above" ? "center" : "left";
}

function render() {
  const list = isList(), rows = list ? parseList($("listtext").value, $("symbol").value) : [];
  applyAlignDefault(list ? rows.some(({ content }) => content.symbol) : $("symbol").value !== "");
  const p = readParams();
  const text = $(list ? "listtext" : "signtext").value;
  for (const id of ["singlewrap", "dlsvg", "dldxf"]) show(id, !list);
  for (const id of ["listwrap", "sheetwrap", "dlzip"]) show(id, list);
  show("brlwrap", !list && p.tableKey === "paste");
  show("platewrap", p.sizemode === "fixed");
  show("arrowwrap", p.tableKey !== "paste" && /[←→↑↓↖↗↘↙]/.test(cleanText(text)));
  for (const id of ["symbolwrap", "symbolposwrap"]) show(id, list || $("symbol").value !== "");
  $("symbollabel").textContent = t(list ? "symbolLabelList" : "symbolLabel");
  $("listhelp").textContent = t("listHelp", Object.values(t("symbolNames")).map((s) => s.toLowerCase()).join(", ")) +
    (p.tableKey === "paste" ? " " + t("listHelpBraille") : "");
  if (list) renderList(p, rows); else renderSingle(p);
}

/* ---------- Saving files ---------- */

function download(name, data, mime) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type: mime }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function saveSign(extension, mime, write) {
  if (!current || current.blocked) return;
  const { sign } = current.items[0];
  download(`${fileName(sign) || t("signName")}.${extension}`, write(sign), mime);
}

function saveList() {
  if (!current || current.blocked) return;
  const { sheetW, sheetH } = readParams();
  download(t("zipName") + ".zip", zip(listFiles(current.items, current.sheets, sheetW, sheetH)), "application/zip");
}

/* ---------- Init ---------- */

function applyStandard() {
  for (const [k, v] of Object.entries(STANDARDS[$("standard").value].values)) $(k).value = v;
}

// Translation, standard and measurements follow the UI language until the user
// has chosen any of them. The example list follows until it is edited.
let profileTouched = false, listTouched = false;
function applyLangDefaults() {
  if (!listTouched) $("listtext").value = t("listExample");
  if (profileTouched) return;
  $("table").value = LANG_DEFAULTS[LANG].table;
  $("standard").value = LANG_DEFAULTS[LANG].standard;
  applyStandard();
}

function updateHints() {
  const std = STANDARDS[$("standard").value];
  for (const [k, txt] of Object.entries(t(std.hintsKey))) if ($("r-" + k)) $("r-" + k).textContent = txt;
  $("stdnote").textContent = t(std.noteKey);
}

function fillMenus() {
  const symbol = $("symbol").value;
  $("symbol").innerHTML = `<option value="">${t("symbolNone")}</option>` + Object.keys(SYMBOLS)
    .map((key) => `<option value="${key}">${escapeHtml(t("symbolNames")[key])}</option>`).join("");
  $("symbol").value = symbol;
  $("arrows").innerHTML = Object.keys(ARROWS).map((arrow) => {
    const name = escapeHtml(t("arrowInsert", t("arrowNames")[arrow]));
    return `<button type="button" data-arrow="${arrow}" title="${name}" aria-label="${name}">${arrow}</button>`;
  }).join("");
}

// At the cursor, or last when the text has not been touched
let caretKnown = false;
function insertArrow(arrow) {
  const box = $(isList() ? "listtext" : "signtext");
  const [from, to] = caretKnown ? [box.selectionStart, box.selectionEnd] : [box.value.length, box.value.length];
  const spaced = (ch) => (ch && !/\s/.test(ch) ? " " : "");
  box.setRangeText(spaced(box.value[from - 1]) + arrow + spaced(box.value[to]), from, to, "end");
  box.focus();
}

async function init() {
  applyStaticStrings();
  document.documentElement.lang = LANG;
  fillMenus();
  applyLangDefaults();
  try {
    statusEl.textContent = t("statusLoading");
    const [ll, regular, bold] = await Promise.all([
      llCreate({ tableUrl: TABLE_URL, entryFiles: ENTRY_FILES }),
      loadFont("vendor/fonts/AtkinsonHyperlegible-Regular.ttf"),
      loadFont("vendor/fonts/AtkinsonHyperlegible-Bold.ttf"),
    ]);
    LL = ll;
    FONTS = { regular, bold };
    statusEl.textContent = t("statusReady");
  } catch (e) {
    statusEl.textContent = t("initError", e && e.message || e);
    statusEl.classList.add("err");
    return;
  }
  const rerender = () => { try { render(); } catch (e) {
    $("readback").innerHTML = `<p class="err">${escapeHtml(t("renderError", e && e.message || e))}</p>`;
  } };
  for (const id of ["table", "standard", ...Object.keys(STANDARDS.sv.values)]) {
    $(id).addEventListener("input", () => { profileTouched = true; });
  }
  $("listtext").addEventListener("input", () => { listTouched = true; });
  $("align").addEventListener("input", () => { alignTouched = true; });
  $("standard").addEventListener("input", updateHints);
  for (const id of FIELDS) $(id).addEventListener("input", rerender);
  for (const id of ["signtext", "listtext"]) $(id).addEventListener("focus", () => { caretKnown = true; });
  $("mode").addEventListener("input", () => { caretKnown = false; });
  $("arrows").addEventListener("click", (e) => {
    const { arrow } = e.target.dataset;
    if (!arrow) return;
    insertArrow(arrow);
    if (isList()) listTouched = true;
    rerender();
  });
  $("readback").addEventListener("click", (e) => {
    if (e.target.dataset.row === undefined) return;
    selected = +e.target.dataset.row;
    rerender();
  });
  $("applystd").addEventListener("click", () => {
    profileTouched = true;
    applyStandard();
    rerender();
  });
  $("lang").addEventListener("input", () => {
    setLang($("lang").value);
    fillMenus();
    applyLangDefaults();
    updateHints();
    statusEl.textContent = t("statusReady");
    rerender();
  });
  updateHints();
  $("dlsvg").addEventListener("click", () => saveSign("svg", "image/svg+xml", signSvg));
  $("dldxf").addEventListener("click", () => saveSign("dxf", "application/dxf", signDxf));
  $("dlzip").addEventListener("click", saveList);
  rerender();
}

async function loadFont(url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error("Could not fetch font: " + url);
  return opentype.parse(await resp.arrayBuffer());
}

window.addEventListener("DOMContentLoaded", init);
