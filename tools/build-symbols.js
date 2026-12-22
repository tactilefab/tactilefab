/* Draws the pictograms and writes them to symbols.js as closed outlines.
 *
 *   node tools/build-symbols.js        (needs Inkscape on PATH)
 *
 * Every drawing sits in a box 100 units high, y pointing down, and as wide as the
 * drawing itself. Filled shapes and strokes may overlap: Inkscape joins them to one outline, which is what a
 * milling machine needs. Keep 3 units between separate parts, that is 1.8 mm when
 * the symbol is 60 mm high. The tests measure it.
 *
 * The figures follow the style of the public-domain DOT/AIGA symbol signs.
 * "accessible" follows figure 703.7.2.1 of the ADA Standards.
 */
"use strict";

const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const circle = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const rect = (x, y, w, h, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
const fill = (d) => `<path d="${d}"/>`;
const line = (d, w, cap = "round", join = "round") => `<path d="${d}" fill="none" stroke="#000" ` +
  `stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="${join}" stroke-miterlimit="10"/>`;
const right = (x, shapes) => `<g transform="translate(${x} 0)">${shapes}</g>`;

const man = circle(20.8, 8.3, 8.3) +
  fill("M0 28.2A8.6 8.6 0 0 1 8.6 19.6H33A8.6 8.6 0 0 1 41.6 28.2V35H0Z") +
  rect(0, 25, 7, 33.6, 3.5) + rect(34.6, 25, 7, 33.6, 3.5) + rect(10.4, 30, 20.8, 31) +
  rect(10.4, 50, 8.7, 50, 4) + rect(22.5, 50, 8.7, 50, 4);

const woman = circle(26, 8.3, 8.3) + fill("M15.9 19.6H36.1L34.4 29L44.8 68H7.2L17.6 29Z") +
  line("M15.9 23.3L4 50", 7.4) + line("M36.1 23.3L48 50", 7.4) +
  rect(16, 60, 8.3, 40, 4) + rect(27.7, 60, 8.3, 40, 4);

const steps = line("M0 93.5H20V72.5H40V51.5H60V30.5H80V9.5H100", 9, "butt", "miter");

const drops = [17, 30.5, 44].flatMap((x) => [51, 66.5, 82].map((y) => line(`M${x} ${y}V${y + 6.4}`, 6))).join("");

const DRAWINGS = {
  woman,
  man,
  womanMan: woman + rect(58, 0, 8, 100) + right(72, man),
  accessible: fill("M23.5 8.15A8.15 8.15 0 1 1 31.35 16.3L32.6 36.4H53.5V43.2H33L33.4 49.05H64.55L75.3 80.85L84.65 76.9L86.7 83.4L71.35 90L59.5 56.15H26.55Z") +
    fill("M22.47 35.88A32.91 32.91 0 1 0 63.84 78.33L60.47 69H58.87A26.03 26.03 0 1 1 22.79 43.11Z"),
  toilet: rect(2, 3, 22, 40.6, 4) + rect(12, 47, 64, 9, 4.5) +
    fill("M14 59.5H75C74 74 65 82.5 52 85L55 100H20L22.5 81C17 75 14.5 67 14 59.5Z"),
  baby: circle(35, 14.3, 14.3) + fill("M24 31.6H46L50.2 38V58H19.8V38Z") +
    line("M26.6 36.2L5 56", 10) + line("M43.4 36.2L65 56", 10) +
    line("M27 67.5L14 79L27.5 94.5", 10.6) + line("M43 67.5L56 79L42.5 94.5", 10.6),
  changing: line("M66 46L9 83H123Z", 9) + line("M79 24A13 13 0 1 0 66 37V46", 9),
  shower: line("M64 97V18A13.5 13.5 0 0 0 50.5 4.5H44A13.5 13.5 0 0 0 30.5 18V26", 8.6, "butt") +
    fill("M9 42A21.5 18 0 0 1 52 42Z") + drops,
  lift: line("M17 29.5V5M4.5 17.5L17 4.8L29.5 17.5", 8) + line("M53 4.5V29M40.5 16.5L53 29.2L65.5 16.5", 8) +
    line("M4 47V92A4 4 0 0 0 8 96H62A4 4 0 0 0 66 92V46A4 4 0 0 0 62 42H8A4 4 0 0 0 4 46Z", 8) +
    circle(35, 55.5, 4.8) + rect(26, 63.4, 18, 13, 3) + rect(29, 68, 4.4, 20, 2) + rect(36.6, 68, 4.4, 20, 2),
  stairsUp: steps + line("M67 94.5L93 68.5M75 66.8H94.8V86.6", 8.4),
  stairsDown: steps + line("M94.8 66.8L68.8 92.8M86.6 94.5H67V74.7", 8.4),
  handrail: line("M0 95.5H36V77H70V58.5H104", 9, "butt", "miter") +
    line("M51 46L99.5 19.5", 7.5) + line("M91 26V56", 7, "butt") +
    circle(27, 9, 8.6) + rect(18.5, 21.4, 17, 38.6, 6) + line("M31.4 26.6L50.5 45.5", 8.4) +
    line("M31.2 55.8L48 57.6L46.6 64.8", 8.4) + line("M22.7 55L18.6 83.2", 8.4),
  rest: line("M4.5 22V78M4.5 66H107.5M107.5 78V52", 9, "butt", "miter") + circle(23, 44.5, 9) +
    rect(36, 41, 63.5, 16.5, 6),
  cleaning: line("M30 2V52", 8, "butt") + rect(17, 48, 26, 11, 2) +
    fill("M15.5 62.6H44.5L56 98H45.6L41.6 76.5L38.2 77.1L41.8 98H31.8V76.8H28.2V98H18.2L21.8 77.1L18.4 76.5L14.4 98H4Z"),
};

function join(name, shapes, dir) {
  const src = path.join(dir, name + ".svg"), out = path.join(dir, name + "-joined.svg");
  fs.writeFileSync(src, `<svg xmlns="http://www.w3.org/2000/svg" width="150mm" height="100mm" viewBox="0 0 150 100">${shapes}</svg>`);
  execFileSync("inkscape", [src, "--actions=select-all;selection-ungroup;select-all:no-groups;" +
    "object-stroke-to-path;selection-ungroup;select-all:no-groups;path-union;" +
    `export-filename:${out};export-plain-svg;export-do`], { stdio: "pipe" });
  const found = [...fs.readFileSync(out, "utf8").matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]);
  if (found.length !== 1) throw new Error(`${name}: expected one joined path, got ${found.length}`);
  return found[0];
}

// Quarter-circle pieces of an SVG arc as cubic curves
function arcToCubics(x1, y1, rx, ry, large, sweep, x2, y2) {
  const mx = (x1 - x2) / 2, my = (y1 - y2) / 2;
  const grow = Math.max(1, Math.sqrt((mx / rx) ** 2 + (my / ry) ** 2));
  rx *= grow; ry *= grow;
  const q = (rx * my) ** 2 + (ry * mx) ** 2;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * ry) ** 2 - q) / q);
  const ux = k * rx * my / ry, uy = -k * ry * mx / rx;
  const cx = ux + (x1 + x2) / 2, cy = uy + (y1 + y2) / 2;
  const start = Math.atan2((my - uy) / ry, (mx - ux) / rx);
  let turn = Math.atan2((-my - uy) / ry, (-mx - ux) / rx) - start;
  if (sweep && turn < 0) turn += 2 * Math.PI;
  if (!sweep && turn > 0) turn -= 2 * Math.PI;
  const n = Math.ceil(Math.abs(turn) / (Math.PI / 2) - 1e-9), step = turn / n, h = 4 / 3 * Math.tan(step / 4);
  return Array.from({ length: n }, (_, i) => {
    const a = start + i * step, b = a + step;
    return [cx + rx * (Math.cos(a) - h * Math.sin(a)), cy + ry * (Math.sin(a) + h * Math.cos(a)),
            cx + rx * (Math.cos(b) + h * Math.sin(b)), cy + ry * (Math.sin(b) - h * Math.cos(b)),
            cx + rx * Math.cos(b), cy + ry * Math.sin(b)];
  });
}

// Any SVG path -> absolute M, L, C and Z with two decimals
function simplify(d) {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+)(?:e-?\d+)?/g);
  const out = [];
  const num = (v) => String(+v.toFixed(2));
  const emit = (type, ...v) => out.push(type + v.map(num).join(" "));
  let i = 0, x = 0, y = 0, sx = 0, sy = 0, cmd = "";
  const next = () => +tokens[i++];
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case "M": x = ox + next(); y = oy + next(); sx = x; sy = y; emit("M", x, y); cmd = rel ? "l" : "L"; break;
      case "L": x = ox + next(); y = oy + next(); emit("L", x, y); break;
      case "H": x = ox + next(); emit("L", x, y); break;
      case "V": y = oy + next(); emit("L", x, y); break;
      case "C": {
        const v = [next(), next(), next(), next(), next(), next()].map((n, k) => n + (k % 2 ? oy : ox));
        emit("C", ...v); [x, y] = v.slice(4); break;
      }
      case "A": {
        const [rx, ry, , large, sweep, ex, ey] = [next(), next(), next(), next(), next(), next(), next()];
        for (const c of arcToCubics(x, y, rx, ry, large, sweep, ox + ex, oy + ey)) emit("C", ...c);
        x = ox + ex; y = oy + ey; break;
      }
      case "Z": out.push("Z"); x = sx; y = sy; break;
      default: throw new Error("unexpected path command " + cmd);
    }
  }
  return out.join("");
}

// The width is measured, so that a centered symbol stands in the middle of the sign
// and a left-aligned one in line with the text
function fitBox(d) {
  const parts = [...d.matchAll(/([MLCZ])([^MLCZ]*)/g)].map(([, type, v]) => [type, v ? v.split(" ").map(Number) : []]);
  let x = 0;
  const xs = parts.flatMap(([type, v]) => {
    if (type === "Z") return [];
    const from = x;
    x = v[v.length - 2];
    return type !== "C" ? [x] : Array.from({ length: 65 }, (_, i) => {
      const b = i / 64, a = 1 - b;
      return a ** 3 * from + 3 * a * a * b * v[0] + 3 * a * b * b * v[2] + b ** 3 * x;
    });
  });
  const left = Math.min(...xs), num = (v) => String(+v.toFixed(2));
  return { w: num(Math.max(...xs) - left),
           d: parts.map(([type, v]) => type + v.map((n, i) => num(i % 2 ? n : n - left)).join(" ")).join("") };
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "symbols-"));
const rows = Object.entries(DRAWINGS).map(([name, shapes]) => {
  const { w, d } = fitBox(simplify(join(name, shapes, dir)));
  return `  ${name}: { w: ${w}, d: "${d}" },`;
});
fs.rmSync(dir, { recursive: true });
fs.writeFileSync(path.join(__dirname, "..", "symbols.js"), `/* symbols.js – pictograms as closed outlines in a box 100 units high, y down.
 * Generated by tools/build-symbols.js, where the drawings are.
 */
"use strict";

const SYMBOLS = {
${rows.join("\n")}
};
`);
console.log(`${rows.length} symbols written`);
