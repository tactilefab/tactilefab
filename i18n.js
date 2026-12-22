/* i18n.js – ui strings for TactileFab Studio (sv/en).
 * Static labels use data-i18n attributes in index.html; dynamic messages are
 * produced via t(). Language defaults to the browser locale, is user-switchable
 * and persisted in localStorage.
 */
"use strict";

const comma = (v) => String(v).replace(".", ","); // Swedish decimals

const STRINGS = {
  sv: {
    tag: "BETA",
    tagline: "Öppen källkod för taktila skyltar — från text till CNC-färdig SVG och DXF.",
    modeLabel: "Vad vill du göra?",
    modeSingle: "En skylt",
    modeList: "En lista med skyltar",
    signtextLabel: "Text på skylten (en rad per skyltrad)",
    listtextLabel: "Skyltar (en per rad: text; symbol; antal)",
    listHelp: (names) => `Klistra in från Excel eller skriv själv. Snedstreck med mellanslag ger en ny rad på skylten: Omkläd / Dam. Symboler: ${names}.`,
    listHelpBraille: "Egen punktskrift läggs i en egen kolumn.",
    listExample: "Omkläd / Dam; dam; 2\nOmkläd / Herr; herr; 2\nRWC; rwc; 3\nKonferens →",
    arrowNames: { "←": "vänster", "→": "höger", "↑": "upp", "↓": "ner", "↖": "snett upp vänster", "↗": "snett upp höger", "↙": "snett ner vänster", "↘": "snett ner höger" },
    arrowInsert: (name) => `Lägg till pil ${name}`,
    arrowbrailleLabel: "Pilar även i punktskriften",
    symbolLabel: "Symbol",
    symbolLabelList: "Symbol på rader utan egen",
    symbolNone: "Ingen",
    symbolNames: { woman: "Dam", man: "Herr", womanMan: "Dam och herr", accessible: "RWC (rullstol)", toilet: "Toalett", baby: "Skötrum", changing: "Omklädning", shower: "Dusch", lift: "Hiss", stairsUp: "Trappa upp", stairsDown: "Trappa ner", handrail: "Ledstång", rest: "Vilrum", cleaning: "Städ" },
    symbolHLabel: "Symbolhöjd (mm)",
    symbolGapLabel: "Avstånd symbol → text (mm)",
    symbolPosLabel: "Symbolens plats",
    symbolAbove: "Ovanför texten",
    symbolLeft: "Till vänster om texten",
    sheetHeader: "Ark",
    sheetWHLabel: "Arkets bredd × höjd (mm)",
    sheetGapLabel: "Avstånd mellan skyltar och till kanten (mm)",
    tableLabel: "Översättning",
    tableOptSv: "Svensk – oavkortad (sv-g0, Punktskriftsnämnden)",
    tableOptEnG2: "Engelsk – UEB grade 2, kontrakterad (ADA)",
    tableOptEnG1: "Engelsk – UEB grade 1, okontrakterad",
    tableOptPaste: "Klistra in färdig punktskrift (unicode)",
    brltextLabel: "Punktskrift (en rad per skyltrad, från er verifierade översättning)",
    lowercaseLabel: "Gemener i punktskriften (undviker versaltecken)",
    showtextLabel: "Visa taktil text (versaler)",
    boldLabel: "Fet stil (taktil text)",
    plateHeader: "Skylt",
    sizemodeLabel: "Storlek",
    sizeAuto: "Auto – efter innehåll",
    sizeFixed: "Fast (beställningsmått)",
    plateWHLabel: "Bredd × höjd (mm)",
    cornerRLabel: "Hörnradie (mm)",
    holesLabel: "Monteringshål",
    holesNone: "Inga",
    holes2: "2 st – vänster/höger",
    holes4: "4 st – hörnen",
    holeDiaLabel: "Håldiameter (mm)",
    holeEdgeLabel: "Hålens kantavstånd, c/c (mm)",
    geoHeader: "Geometri (mm)",
    standardLabel: "Måttstandard",
    stdOptSv: "Svensk – MTM / SS-ISO 17049",
    stdOptAda: "ADA 703.3 (USA)",
    applyStd: "Använd standardens typvärden",
    dotDiaLabel: "Punktdiameter",
    dotCCLabel: "Punktavstånd i cell, c/c",
    cellCCLabel: "Cellavstånd, c/c",
    lineCCLabel: "Radavstånd punktskrift, c/c",
    drillDiaLabel: "Borrdiameter i DXF",
    drillHint: "kalibreras i verkstad",
    capHeightLabel: "Versalhöjd, taktil text",
    letterSpacingLabel: "Teckenmellanrum, tillägg",
    gapLabel: "Avstånd text → punktskrift",
    padLabel: "Marginal (plattkant)",
    alignLabel: "Justering",
    alignLeft: "Vänsterställd",
    alignCenter: "Centrerad",
    overrideLabel: "Exportera trots fel (jag tar ansvar för resultatet)",
    dlSvg: "Ladda ner SVG",
    dlDxf: "Ladda ner DXF",
    dlZip: "Ladda ner allt (ZIP)",
    emptyPrompt: "Skriv text ovan.",
    thText: "Text",
    thBraille: "Punktskrift",
    thNumber: "Nr",
    thSymbol: "Symbol",
    thCopies: "Antal",
    thSize: "Mått (mm)",
    listSummary: (kinds, copies, sheets) => `${kinds} olika skyltar, ${copies} st på ${sheets} ark`,
    sheetCaption: (nr, copies) => `Ark ${nr}: ${copies} st`,
    sheetName: (nr) => `Ark ${nr}`,
    singleFolder: "enskilda skyltar",
    zipName: "skyltar",
    signName: "skylt",
    pieces: (n) => `${n} st`,
    statusLoading: "Laddar punktskriftsmotorn …",
    statusReady: () => "Allt körs lokalt i webbläsaren — din text lämnar aldrig datorn.",
    initError: (m) => "Fel vid initiering: " + m,
    renderError: (m) => "Renderingsfel: " + m,
    errNotBraille: (ch, hex) => `Tecknet "${ch}" (U+${hex}) är inte punktskrift`,
    err8dot: (n) => `Cell ${n} använder 8-punktsskrift (punkt 7/8) – hör inte hemma på skylt`,
    errLineCount: (a, b) => `Antal rader skiljer: ${a} textrader men ${b} punktskriftsrader`,
    errMissingBraille: (raw) => `Rad "${raw}": punktskrift saknas`,
    errRow: (raw, msg) => `Rad "${raw}": ${msg}`,
    errTranslateFail: (raw, m) => `Rad "${raw}": översättningen misslyckades – ${m}`,
    errNoFit: (nw, nh, W, H) => `Innehållet ryms inte på skylten: kräver ca ${nw} × ${nh} mm inkl. marginaler, skylten är ${comma(W)} × ${comma(H)} mm — dela texten på fler rader, minska versalhöjd, symbol eller marginaler, eller öka skylten`,
    errNoText: "text saknas",
    errNoBraille: "Skylten får ingen punktskrift – skriv även ett ord",
    errSymbol: (name) => `symbolen "${name}" finns inte`,
    errCopies: "antalet måste vara mellan 1 och 999",
    errSheet: "Minst en skylt är större än arket",
    errSigns: (numbers, msg) => `Skylt ${numbers}: ${msg}`,
    errNotPositive: (k) => `${k}: måste vara större än 0`,
    errNegative: (k) => `${k}: får inte vara mindre än 0`,
    errDotsMerge: (cc, dia) => `Punkterna går ihop: avståndet i cellen är ${comma(cc)} mm men punkten eller borren är ${comma(dia)} mm`,
    errCellsMerge: (v, min) => `Tecknen går ihop: cellavståndet är ${comma(v)} mm och måste vara mer än ${comma(min)} mm`,
    errRowsMerge: (v, min) => `Punktskriftsraderna går ihop: radavståndet är ${comma(v)} mm och måste vara mer än ${comma(min)} mm`,
    errNoGlyph: (chars) => `finns inte i typsnittet och kan inte bli relieftext: ${chars}`,
    errOutside: "Text eller punktskrift hamnar utanför skylten",
    errHoleOutside: "Monteringshål hamnar utanför skyltens kant – öka kantavståndet eller minska hålet",
    warnRange: (k, v, min, max, std) => `${k}: ${comma(v)} mm ligger utanför intervallet ${comma(min)}–${comma(max)} mm (${std})`,
    warnTypical: (k, v, typ) => `${k}: ${comma(v)} mm avviker mer än 10 % från MTM:s riktvärde, ca ${comma(typ)} mm`,
    warnHoleOverlap: "Monteringshål överlappar text/punktskrift – flytta hålen eller ändra layouten",
    warnCharGap: (gap) => `Minsta lucka mellan taktila tecken är ca ${comma(gap)} mm – ADA 703.2.7 kräver minst 3,2 mm; öka teckenmellanrummet`,
    warnCharGapMax: (gap, max) => `Största lucka mellan taktila tecken är ca ${comma(gap)} mm – ADA 703.2.7 tillåter högst ${comma(max)} mm; minska teckenmellanrummet`,
    warnStroke: (pct) => `Bokstäverna är för tjocka: stapelbredden är ${comma(pct)} % av versalhöjden – ADA 703.2.6 tillåter högst 15 %; stäng av fet stil`,
    warnGrade: "ADA kräver kontrakterad punktskrift (grade 2) – välj engelsk UEB grade 2 ovan",
    warnArrowBraille: (arrows) => `Punktskriften har inget tecken för ${arrows}, så pilen finns bara i relief – skriv riktningen med ord om den behövs`,
    warnPictoField: (mm) => `ADA 703.6.1 kräver minst 150 mm höjd för symbolen med marginaler, här är den ${mm} mm`,
    warnPictoBelow: "ADA 703.6.3 kräver att texten står direkt under symbolen – välj plats ovanför texten",
    signSummary: (W, H, n) => `Skylt: ${comma(W)} × ${comma(H)} mm · ${n} punkter (borrhål)`,
    strokeSv: (mm) => `Stapelbredd ${comma(mm)} mm (ISO 21542 rekommenderar cirka 1,5–2 mm)`,
    strokeAda: (mm, pct) => `Stapelbredd ${comma(mm)} mm, ${comma(pct)} % av versalhöjden (ADA tillåter högst 15 %)`,
    cellsWidth: (n, mm) => `${n} celler, ${comma(mm)} mm`,
    sizeWH: (W, H) => `${comma(W)} × ${comma(H)}`,
    stdLabelSv: "svensk standard",
    stdLabelAda: "ADA 703.3",
    stdNoteSv: "Punkthöjd på skylt enligt SS-ISO 17049: 0,3–0,7 mm (styr fräsdjup/kulhöjd). Enstaka tecken som våningsnummer får vara 40–70 mm höga (ISO 21542).",
    stdNoteAda: "Punkthöjd enligt ADA 703.3: 0,64–0,94 mm. ADA kräver kontrakterad punktskrift (grade 2) – välj engelsk UEB grade 2 ovan.",
    hintsSv: { dotDia: "1,0–1,7 (SS-ISO 17049)", dotCC: "ca 2,5 (MTM)", cellCC: "ca 6 (MTM)", lineCC: "ca 10 (MTM)", capHeight: "15–40 (ISO 21542)", gap: "–", letterSpacing: "–", symbolH: "", symbolGap: "" },
    hintsAda: { dotDia: "1,5–1,6", dotCC: "2,29–2,54", cellCC: "6,12–7,62", lineCC: "10,03–10,16", capHeight: "15,9–50,8", gap: "min 9,5", letterSpacing: "lucka ≥ 3,2 (703.2.7)", symbolH: "fält ≥ 150 (703.6)", symbolGap: "min 9,5" },
    noteHtml: `Punktskriftsgeometrin är exakt i mm (SVG/DXF). Den taktila texten
      exporteras som vektorkonturer med exakt versalhöjd, satt i Atkinson
      Hyperlegible (Braille Institute of America, OFL-licens). DXF:en har egna
      lager för punktskrift, text, symbol, plattkontur och monteringshål. Symbolen
      ligger för sig eftersom den läses med synen mer än med fingrarna.<br>
      Källor: svenska cellmått enligt
      <a href="https://www.mtm.se/punktskriftsnamnden/punktskrift/punktskriftcellens-matt-i-sverige/" target="_blank" rel="noopener">MTM/Punktskriftsnämnden</a> och
      <a href="https://www.mtm.se/punktskriftsnamnden/skrivregler-och-riktlinjer/skyltar-och-kartor-i-offentlig-miljo/" target="_blank" rel="noopener">MTM: Skyltar och kartor i offentlig miljö</a>
      (punktdiameter och punkthöjd för skylt: SS-ISO 17049:2017; relieftextens
      versalhöjd: ISO 21542). Amerikanska mått enligt
      <a href="https://www.access-board.gov/ada/guides/chapter-7-signs/" target="_blank" rel="noopener">ADA 703.2/703.3</a>.<br>
      Punktskriftsmotor: liblouis 3.38.0 under LGPL-2.1+ —
      <a href="vendor/liblouis/COPYING.LESSER" target="_blank" rel="noopener">licens</a> och
      <a href="third_party_sources/liblouis-3.38.0.tar.gz" rel="noopener">fullständig källkod</a>.<br>
      TactileFab utvecklas av
      <a href="https://www.skyltar.org/" target="_blank" rel="noopener">Lindströms Skylt</a>,
      som tillverkar <a href="https://www.skyltar.org/taktila-skyltar/" target="_blank" rel="noopener">taktila skyltar</a>
      i Linköping. Öppen källkod (MIT) — kod och felrapporter på
      <a href="https://github.com/tactilefab/tactilefab" target="_blank" rel="noopener">GitHub</a>.`,
  },
  en: {
    tag: "BETA",
    tagline: "Open-source production tool for tactile and braille signage — from text to CNC-ready SVG and DXF.",
    modeLabel: "What do you want to make?",
    modeSingle: "One sign",
    modeList: "A list of signs",
    signtextLabel: "Sign text (one line per sign row)",
    listtextLabel: "Signs (one per row: text; symbol; copies)",
    listHelp: (names) => `Paste from Excel or type. A slash with spaces starts a new line on the sign: Changing / Women. Symbols: ${names}.`,
    listHelpBraille: "Your own braille goes in a column of its own.",
    listExample: "Women; women; 2\nMen; men; 2\nRestroom; accessible; 3\nConference →",
    arrowNames: { "←": "left", "→": "right", "↑": "up", "↓": "down", "↖": "up left", "↗": "up right", "↙": "down left", "↘": "down right" },
    arrowInsert: (name) => `Add arrow ${name}`,
    arrowbrailleLabel: "Arrows in the braille too",
    symbolLabel: "Symbol",
    symbolLabelList: "Symbol for rows without one",
    symbolNone: "None",
    symbolNames: { woman: "Women", man: "Men", womanMan: "Women and men", accessible: "Accessible", toilet: "Toilet", baby: "Baby care", changing: "Changing room", shower: "Shower", lift: "Elevator", stairsUp: "Stairs up", stairsDown: "Stairs down", handrail: "Handrail", rest: "Resting room", cleaning: "Cleaning" },
    symbolHLabel: "Symbol height (mm)",
    symbolGapLabel: "Symbol → text separation (mm)",
    symbolPosLabel: "Symbol position",
    symbolAbove: "Above the text",
    symbolLeft: "Left of the text",
    sheetHeader: "Sheet",
    sheetWHLabel: "Sheet width × height (mm)",
    sheetGapLabel: "Gap between signs and to the edge (mm)",
    tableLabel: "Translation",
    tableOptSv: "Swedish – uncontracted (sv-g0, Swedish Braille Authority)",
    tableOptEnG2: "English – UEB grade 2, contracted (ADA)",
    tableOptEnG1: "English – UEB grade 1, uncontracted",
    tableOptPaste: "Paste verified braille (unicode)",
    brltextLabel: "Braille (one line per sign row, from your verified translation)",
    lowercaseLabel: "Lowercase for braille (avoids capital indicators)",
    showtextLabel: "Show tactile text (uppercase)",
    boldLabel: "Bold tactile text",
    plateHeader: "Plate",
    sizemodeLabel: "Size",
    sizeAuto: "Auto – fit to content",
    sizeFixed: "Fixed (as ordered)",
    plateWHLabel: "Width × height (mm)",
    cornerRLabel: "Corner radius (mm)",
    holesLabel: "Mounting holes",
    holesNone: "None",
    holes2: "2 – left/right",
    holes4: "4 – corners",
    holeDiaLabel: "Hole diameter (mm)",
    holeEdgeLabel: "Hole edge distance, c/c (mm)",
    geoHeader: "Geometry (mm)",
    standardLabel: "Dimensional standard",
    stdOptSv: "Swedish – MTM / SS-ISO 17049",
    stdOptAda: "ADA 703.3 (USA)",
    applyStd: "Apply standard's typical values",
    dotDiaLabel: "Dot diameter",
    dotCCLabel: "Dot spacing within cell, c/c",
    cellCCLabel: "Cell spacing, c/c",
    lineCCLabel: "Braille line spacing, c/c",
    drillDiaLabel: "Drill diameter in DXF",
    drillHint: "calibrate in the shop",
    capHeightLabel: "Cap height, tactile text",
    letterSpacingLabel: "Extra letter spacing",
    gapLabel: "Text → braille separation",
    padLabel: "Margin (plate edge)",
    alignLabel: "Alignment",
    alignLeft: "Left",
    alignCenter: "Centered",
    overrideLabel: "Export despite errors (I take responsibility)",
    dlSvg: "Download SVG",
    dlDxf: "Download DXF",
    dlZip: "Download all (ZIP)",
    emptyPrompt: "Type sign text above.",
    thText: "Text",
    thBraille: "Braille",
    thNumber: "No.",
    thSymbol: "Symbol",
    thCopies: "Copies",
    thSize: "Size (mm)",
    listSummary: (kinds, copies, sheets) => `${kinds} different signs, ${copies} pcs on ${sheets} sheet${sheets === 1 ? "" : "s"}`,
    sheetCaption: (nr, copies) => `Sheet ${nr}: ${copies} pcs`,
    sheetName: (nr) => `Sheet ${nr}`,
    singleFolder: "single signs",
    zipName: "signs",
    signName: "sign",
    pieces: (n) => `${n} pcs`,
    statusLoading: "Loading the braille engine …",
    statusReady: () => "Everything runs locally in your browser — your text never leaves your device.",
    initError: (m) => "Initialization error: " + m,
    renderError: (m) => "Render error: " + m,
    errNotBraille: (ch, hex) => `Character "${ch}" (U+${hex}) is not braille`,
    err8dot: (n) => `Cell ${n} uses 8-dot braille (dot 7/8) – does not belong on signage`,
    errLineCount: (a, b) => `Line count mismatch: ${a} text lines but ${b} braille lines`,
    errMissingBraille: (raw) => `Line "${raw}": braille missing`,
    errRow: (raw, msg) => `Line "${raw}": ${msg}`,
    errTranslateFail: (raw, m) => `Line "${raw}": translation failed – ${m}`,
    errNoFit: (nw, nh, W, H) => `Content does not fit the plate: needs approx. ${nw} × ${nh} mm incl. margins, plate is ${W} × ${H} mm — split the text into more lines, reduce cap height, symbol or margins, or enlarge the plate`,
    errNoText: "text missing",
    errNoBraille: "The sign gets no braille – add a word as well",
    errSymbol: (name) => `there is no symbol called "${name}"`,
    errCopies: "the number of copies must be between 1 and 999",
    errSheet: "At least one sign is larger than the sheet",
    errSigns: (numbers, msg) => `Sign ${numbers}: ${msg}`,
    errNotPositive: (k) => `${k}: must be greater than 0`,
    errNegative: (k) => `${k}: must not be less than 0`,
    errDotsMerge: (cc, dia) => `Dots merge: spacing within the cell is ${cc} mm but the dot or drill is ${dia} mm`,
    errCellsMerge: (v, min) => `Braille cells merge: cell spacing is ${v} mm and must be more than ${min} mm`,
    errRowsMerge: (v, min) => `Braille lines merge: line spacing is ${v} mm and must be more than ${min} mm`,
    errNoGlyph: (chars) => `not in the font and cannot become raised text: ${chars}`,
    errOutside: "Text or braille falls outside the plate",
    errHoleOutside: "Mounting hole breaks the plate edge – increase the edge distance or reduce the hole",
    warnRange: (k, v, min, max, std) => `${k}: ${v} mm is outside the ${min}–${max} mm range (${std})`,
    warnTypical: (k, v, typ) => `${k}: ${v} mm is more than 10% off MTM's guide value of approx. ${typ} mm`,
    warnHoleOverlap: "Mounting hole overlaps text/braille – move the holes or adjust the layout",
    warnCharGap: (gap) => `Smallest gap between tactile characters is approx. ${gap} mm – ADA 703.2.7 requires at least 3.2 mm; increase letter spacing`,
    warnCharGapMax: (gap, max) => `Largest gap between tactile characters is approx. ${gap} mm – ADA 703.2.7 allows at most ${max} mm; reduce letter spacing`,
    warnStroke: (pct) => `Letters are too heavy: stroke width is ${pct}% of cap height – ADA 703.2.6 allows at most 15%; turn off bold`,
    warnGrade: "ADA requires contracted braille (grade 2) – choose English UEB grade 2 above",
    warnArrowBraille: (arrows) => `The braille has no sign for ${arrows}, so the arrow is raised only – write the direction in words if it is needed`,
    warnPictoField: (mm) => `ADA 703.6.1 requires a field at least 150 mm high for the symbol, here it is ${mm} mm`,
    warnPictoBelow: "ADA 703.6.3 requires the text directly below the symbol – choose the position above the text",
    signSummary: (W, H, n) => `Plate: ${W} × ${H} mm · ${n} dots (drill holes)`,
    strokeSv: (mm) => `Stroke width ${mm} mm (ISO 21542 recommends approx. 1.5–2 mm)`,
    strokeAda: (mm, pct) => `Stroke width ${mm} mm, ${pct}% of cap height (ADA allows at most 15%)`,
    cellsWidth: (n, mm) => `${n} cells, ${mm} mm`,
    sizeWH: (W, H) => `${W} × ${H}`,
    stdLabelSv: "Swedish standard",
    stdLabelAda: "ADA 703.3",
    stdNoteSv: "Dot height on signage per SS-ISO 17049: 0.3–0.7 mm (governs milling depth/sphere height). Single characters such as floor numbers may be 40–70 mm tall (ISO 21542).",
    stdNoteAda: "Dot height per ADA 703.3: 0.64–0.94 mm. ADA requires contracted braille (grade 2) – choose English UEB grade 2 above.",
    hintsSv: { dotDia: "1.0–1.7 (SS-ISO 17049)", dotCC: "approx. 2.5 (MTM)", cellCC: "approx. 6 (MTM)", lineCC: "approx. 10 (MTM)", capHeight: "15–40 (ISO 21542)", gap: "–", letterSpacing: "–", symbolH: "", symbolGap: "" },
    hintsAda: { dotDia: "1.5–1.6", dotCC: "2.29–2.54", cellCC: "6.12–7.62", lineCC: "10.03–10.16", capHeight: "15.9–50.8", gap: "min 9.5", letterSpacing: "gap ≥ 3.2 (703.2.7)", symbolH: "field ≥ 150 (703.6)", symbolGap: "min 9.5" },
    noteHtml: `Braille geometry is exact in mm (SVG/DXF). Tactile text is exported
      as vector outlines at exact cap height, set in Atkinson Hyperlegible
      (Braille Institute of America, OFL license). The DXF has separate layers
      for braille, text, symbol, plate contour and mounting holes. The symbol has
      its own layer because it is read by eye more than by touch.<br>
      Sources: Swedish cell dimensions per
      <a href="https://www.mtm.se/punktskriftsnamnden/punktskrift/punktskriftcellens-matt-i-sverige/" target="_blank" rel="noopener">MTM/the Swedish Braille Authority</a> and
      <a href="https://www.mtm.se/punktskriftsnamnden/skrivregler-och-riktlinjer/skyltar-och-kartor-i-offentlig-miljo/" target="_blank" rel="noopener">MTM: Signs and maps in public environments</a>
      (sign dot diameter and height: SS-ISO 17049:2017; tactile character height:
      ISO 21542). US dimensions per
      <a href="https://www.access-board.gov/ada/guides/chapter-7-signs/" target="_blank" rel="noopener">ADA 703.2/703.3</a>.<br>
      Braille engine: liblouis 3.38.0 under LGPL-2.1-or-later —
      <a href="vendor/liblouis/COPYING.LESSER" target="_blank" rel="noopener">license</a> and
      <a href="third_party_sources/liblouis-3.38.0.tar.gz" rel="noopener">corresponding source</a>.<br>
      TactileFab is developed by
      <a href="https://www.skyltar.org/" target="_blank" rel="noopener">Lindströms Skylt</a>,
      a Swedish manufacturer of <a href="https://www.skyltar.org/taktila-skyltar/" target="_blank" rel="noopener">tactile signs</a>.
      Open source (MIT) — code and issue tracker on
      <a href="https://github.com/tactilefab/tactilefab" target="_blank" rel="noopener">GitHub</a>.`,
  },
};

let LANG = (() => {
  const saved = localStorage.getItem("tactilefab-lang");
  if (saved === "sv" || saved === "en") return saved;
  return (navigator.language || "en").toLowerCase().startsWith("sv") ? "sv" : "en";
})();

function t(key, ...args) {
  const v = STRINGS[LANG][key];
  return typeof v === "function" ? v(...args) : v;
}

function setLang(lang) {
  LANG = lang;
  localStorage.setItem("tactilefab-lang", lang);
  document.documentElement.lang = lang;
  applyStaticStrings();
}

function applyStaticStrings() {
  for (const el of document.querySelectorAll("[data-i18n]")) {
    el.textContent = t(el.getAttribute("data-i18n"));
  }
  const note = document.getElementById("note");
  if (note) note.innerHTML = t("noteHtml");
  const langSel = document.getElementById("lang");
  if (langSel) langSel.value = LANG;
}
