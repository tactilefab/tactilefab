# TactileFab Studio

**Braille translation is only the first step. This tool creates the actual
fabrication files.**

TactileFab Studio runs **entirely in your browser**: type the sign text →
correct braille via liblouis → true-to-scale geometry in millimeters → export
as SVG and DXF, ready for CNC routing, rotary engraving, laser work and raster
braille. No server, no account, no upload — nothing leaves your machine.

*Svensk version: [README.sv.md](README.sv.md).*

**Status:** beta. The braille geometry and text outlines are exact and the
correctness gates work; shop validation (drill calibration, produced test signs)
is still ahead. Don't treat output as standards-certified until then.

## Features

- **Translation:** Swedish uncontracted (`sv-g0` — the official table by the
  Swedish Braille Authority with number and letter signs built in), English UEB
  grade 2 (contracted — what ADA requires), UEB grade 1, or **paste verified
  braille** from your own translator (any language, no table dependency).
- **Dimensional standards as presets:** Swedish (MTM / SS-ISO 17049) and
  ADA 703.3, with sourced ranges and warnings when a value falls outside the
  selected standard. The English UI starts with UEB grade 2 and ADA, the Swedish
  UI with Swedish braille and Swedish measurements.
- **A list of signs in one go:** paste rows from Excel, or type
  `text; symbol; copies` with one sign per row (`Changing / Women; women; 2`).
  Every row is checked, all copies are laid out on sheets of your size, and one
  ZIP holds the sheets plus each sign on its own, as SVG and DXF.
- **Symbols:** women, men, both, wheelchair, toilet, baby care, changing room,
  shower, elevator, stairs up and down, handrail, resting room and cleaning.
  Centered above the text, left-aligned or to the left of the text. In ADA mode the
  150 mm field and the text below it (703.6) are checked.
- **Arrows** in eight directions, typed in the text or added with a button. They
  follow the cap height and stroke of the letters. The English braille tables have
  all eight, the Swedish one only ← and →, and the tool says so.
- **Tactile text as vector outlines** at exact cap height (measured from font
  metrics, not approximated), set in Atkinson Hyperlegible (Braille Institute
  of America, OFL) in regular or bold.
- **Plate size the way orders work:** auto (grow with content) or fixed
  (e.g. 100 × 50 mm) — if the content doesn't fit, export is blocked with a
  message stating what it needs. Accents (Å, Ö, É) and descenders (comma,
  brackets) are measured from the actual outlines and get their own room. Corner
  radius and mounting holes (2 or 4, custom diameter/edge distance) are included
  in both formats.
- **Export:** millimeter-true SVG (whole sign incl. text outlines) and minimal
  DXF R12 in millimeters (layer BRAILLE = drill circles, PLATE = contour incl.
  corner arcs, MOUNT = mounting holes, TEXT = tactile text and arrows, SYMBOL =
  symbol, both as closed polylines).
- **ADA checks on the raised text:** the gap between adjacent characters
  (703.2.7), the stroke width (703.2.6) and contracted braille (703.3) give a
  warning when they deviate.
- **Export gate:** known errors block export until fixed — or until the user
  explicitly checks "export despite errors". They include text or holes outside
  the plate, characters missing from the font, dots, cells or lines too close to
  tell apart, 8-dot cells, non-braille characters, missing/mismatched lines and
  failed translation.
- Lowercase conversion for braille (avoids capital indicators), cell count and
  width per line, UI in English and Swedish.

## Quick start

```bash
python3 -m http.server 8641 --directory .
```

Then open <http://localhost:8641>. HTTP is required (not `file://`) because
table files are fetched at startup.

Run the tests with Node 22 or later, no packages needed:

```bash
node --test
```

## Files

| Path | What |
|---|---|
| `index.html`, `app.js`, `i18n.js`, `style.css` | the page, no build step |
| `sign.js` | one sign: checks, geometry, SVG and DXF |
| `list.js` | many signs: reading the rows, sheets, ZIP |
| `symbols.js` | the symbols as outlines, written by `tools/build-symbols.js` (needs Inkscape, only to change a drawing) |
| `ll.js` | minimal wrapper around the liblouis C API (replaces the GPL easy-api) |
| `vendor/liblouis/` | liblouis 3.38.0 compiled to WebAssembly by us + all tables + LGPL license files |
| `vendor/opentype/` | opentype.js 1.3.4 (MIT) for text outlines |
| `vendor/fonts/` | Atkinson Hyperlegible Regular + Bold (OFL) |
| `tests/` | fixed translations, exact measurements and the export gate, run against the real app |

## Known limitations

- All signs in a list share the same measurements; make one list per plate size.
- Signs are placed in rows on the sheet and never turned, so it is not a nesting
  program.
- Symbols are meant for the eye. MTM advises against detailed pictograms for
  reading by touch, which is why they have a layer of their own. Separate
  parts are about 3% of the symbol height apart, 1.8 mm at 60 mm.
- The DXF has been opened in Adobe Illustrator (every layer, exact size) but not
  yet in a CAM program. Illustrator scales DXF files to the artboard by default:
  choose *Original Size* in the import dialog. The SVG opens in exact size.
- Dot height is standardized (SS-ISO 17049: 0.3–0.7 mm; ADA 703.3:
  0.64–0.94 mm) but is a Z dimension that 2D files cannot express — the shop
  achieves it via drill/milling depth and verifies by measurement. The app
  shows the standard's values in the note under the geometry fields.
- The ADA character-spacing check measures the horizontal gap between letters,
  which can over-warn for diagonal letter pairs.

## Standards sources

Swedish braille cell dimensions per
[MTM/the Swedish Braille Authority](https://www.mtm.se/punktskriftsnamnden/punktskrift/punktskriftcellens-matt-i-sverige/)
and [MTM: Signs and maps in public environments](https://www.mtm.se/punktskriftsnamnden/skrivregler-och-riktlinjer/skyltar-och-kartor-i-offentlig-miljo/)
(sign dot diameter and height: SS-ISO 17049:2017; tactile character height:
ISO 21542). US dimensions per
[ADA chapter 7: signs](https://www.access-board.gov/ada/guides/chapter-7-signs/).

## About

TactileFab is developed by [Lindströms Skylt](https://www.skyltar.org/), a
Swedish sign manufacturer that makes
[tactile signs](https://www.skyltar.org/taktila-skyltar/) in Linköping.

## License

MIT for the TactileFab code — see [LICENSE](LICENSE). Bundled third-party
components (liblouis LGPL-2.1+, opentype.js MIT, Atkinson Hyperlegible OFL-1.1)
are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
