/* list.js – many signs at once: reads the pasted rows, lays the signs out on
 * sheets and packs the files. No DOM access.
 */
"use strict";

// Names accepted for each symbol in a list, besides the ones shown in the menu
const SYMBOL_WORDS = {
  woman: "dam damer kvinna kvinnor woman women ladies",
  man: "herr herrar man män men gents",
  womanMan: "dam/herr herr/dam damherr unisex men/women women/men restroom",
  accessible: "rwc hwc rullstol handikapp accessible wheelchair",
  toilet: "toalett wc toilet",
  baby: "skötrum skötbord baby",
  changing: "omklädning omkläd omklädningsrum galge changing",
  shower: "dusch shower",
  lift: "hiss lift elevator",
  stairsUp: "trappa trapphus stairs",
  stairsDown: "",
  handrail: "ledstång räcke handrail",
  rest: "vilrum vila säng resting bed",
  cleaning: "städ städrum städning cleaning",
};

function symbolKey(name) {
  const word = name.trim().toLowerCase();
  if (/^(-|–|ingen|inget|none)$/.test(word)) return "";
  return Object.keys(SYMBOLS).find((key) => SYMBOL_WORDS[key].split(" ").includes(word) ||
    Object.values(STRINGS).some((s) => s.symbolNames[key].toLowerCase() === word));
}

// Cells from Excel (tabs) or typed rows (semicolons). A quoted cell may hold line breaks.
function splitCells(text, quotes = true) {
  const separator = text.includes("\t") ? "\t" : ";";
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], row = rows[rows.length - 1], last = row.length - 1;
    if (quoted) {
      if (ch !== '"') row[last] += ch;
      else if (text[i + 1] === '"') { row[last] += ch; i++; }
      else quoted = false;
    }
    else if (quotes && ch === '"' && row[last] === "") quoted = true;
    else if (ch === separator) row.push("");
    else if (ch === "\n") rows.push([""]);
    else if (ch !== "\r") row[last] += ch;
  }
  if (quoted) return splitCells(text, false); // a lone quote is just a character
  return rows.map((row) => row.map((cell) => cell.trim())).filter((row) => row.some(Boolean));
}

const HEADER = /^(text|skylt|skylttext|sign|symbol|antal|st|qty|quantity|pcs|punktskrift|braille)$/i;

/* One sign per row: text first, then symbol, number of copies and braille in any
 * order. " / " or a line break in the cell starts a new line on the sign.
 */
function parseList(text, defaultSymbol) {
  const rows = splitCells(text);
  if (rows.length && rows[0].length > 1 && rows[0].every((cell) => !cell || HEADER.test(cell))) rows.shift();
  const lines = (cell) => cell.split(/\n| \/ /).map((s) => s.trim()).filter(Boolean);
  return rows.map(([first, ...cells]) => {
    const row = { content: { texts: lines(first), symbol: defaultSymbol, braille: null }, qty: 1, errors: [] };
    for (const cell of cells.filter(Boolean)) {
      const number = cell.match(/^(\d+)\s*(st|pcs)?\.?$/i);
      if (number) row.qty = +number[1];
      else if (/^[\u2800-\u28ff\s/]+$/.test(cell)) row.content.braille = lines(cell);
      else if (symbolKey(cell) !== undefined) row.content.symbol = symbolKey(cell);
      else row.errors.push(t("errSymbol", cell));
    }
    if (row.qty < 1 || row.qty > 999) { row.errors.push(t("errCopies")); row.qty = 1; }
    return row;
  });
}

/* ---------- Sheets ---------- */

// Every copy placed in rows, tallest first. Signs are never turned. The gap is kept
// between signs and to the edge of the sheet. null when a sign is larger than the sheet.
function layoutSheets(items, sheetW, sheetH, gap) {
  const copies = items.flatMap(({ sign, qty }) => Array(qty).fill(sign)).sort((a, b) => b.H - a.H);
  const sheets = [];
  let x = Infinity, y = Infinity, rowH = 0;
  for (const sign of copies) {
    if (sign.W + 2 * gap > sheetW + 1e-6 || sign.H + 2 * gap > sheetH + 1e-6) return null;
    if (x + sign.W + gap > sheetW + 1e-6) { x = gap; y += rowH + gap; rowH = 0; }
    if (y + sign.H + gap > sheetH + 1e-6) { sheets.push([]); x = gap; y = gap; rowH = 0; }
    sheets[sheets.length - 1].push({ sign, x, y });
    x += sign.W + gap;
    rowH = Math.max(rowH, sign.H);
  }
  return sheets;
}

function sheetSvg(placed, sheetW, sheetH) {
  return svgDocument(sheetW, sheetH, placed.map(({ sign, x, y }) =>
    `<g transform="translate(${x.toFixed(3)} ${y.toFixed(3)})">${signBody(sign)}</g>`).join(""));
}

/* ---------- Files ---------- */

function fileName(sign) {
  return sign.lines.map((l) => l.raw).join(" ")
    .replace(/[←→↑↓↖↗↘↙]/g, (a) => ` ${t("arrowNames")[a]} `)
    .replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, " ").trim().slice(0, 60).replace(/[. ]+$/, "");
}

function listFiles(items, sheets, sheetW, sheetH) {
  const files = [];
  const add = (name, svg, dxf) => files.push({ name: name + ".svg", text: svg }, { name: name + ".dxf", text: dxf });
  sheets.forEach((placed, i) => add(t("sheetName", i + 1), sheetSvg(placed, sheetW, sheetH), placedDxf(placed, sheetH)));
  const digits = String(items.length).length;
  items.forEach(({ sign, qty }, i) => add(
    `${t("singleFolder")}/${String(i + 1).padStart(digits, "0")} ${fileName(sign)} - ${t("pieces", qty)}`, signSvg(sign), signDxf(sign)));
  return files;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
const crc32 = (bytes) => ~bytes.reduce((crc, b) => CRC_TABLE[(crc ^ b) & 255] ^ (crc >>> 8), -1) >>> 0;

// Uncompressed ZIP archive of text files
function zip(files, now = new Date()) {
  const utf8 = new TextEncoder();
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1;
  const date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  const parts = [], directory = [];
  let offset = 0;
  const record = (fields) => { // [value, bytes] pairs, little endian
    const out = new Uint8Array(fields.reduce((sum, [, size]) => sum + size, 0));
    const view = new DataView(out.buffer);
    let at = 0;
    for (const [value, size] of fields) {
      if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true);
      at += size;
    }
    return out;
  };
  for (const { name, text } of files) {
    const nameBytes = utf8.encode(name), data = utf8.encode(text);
    // version, flags (UTF-8 names), method (stored), time, date, crc, sizes, name length, extra length
    const common = [[20, 2], [0x0800, 2], [0, 2], [time, 2], [date, 2], [crc32(data), 4],
                    [data.length, 4], [data.length, 4], [nameBytes.length, 2], [0, 2]];
    const local = record([[0x04034b50, 4], ...common]);
    parts.push(local, nameBytes, data);
    directory.push(record([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const end = record([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]]);
  const all = [...parts, ...directory, end];
  const out = new Uint8Array(offset + size + end.length);
  let at = 0;
  for (const part of all) { out.set(part, at); at += part.length; }
  return out;
}
