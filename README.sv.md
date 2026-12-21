# TactileFab Studio

**Punktskriftsöversättning är bara första steget. Det här verktyget skapar de
faktiska produktionsfilerna.**

TactileFab Studio körs **helt i webbläsaren**: skriv skylttexten → korrekt
punktskrift via liblouis → skalriktig geometri i millimeter → export som SVG
och DXF, redo för CNC-fräs, rotationsgravyr, laser och raster braille. Ingen
server, inget konto, ingen uppladdning — inget lämnar din dator.

*English version: [README.md](README.md).*

**Status:** beta. Punktskriftsgeometrin och textkonturerna är exakta och
korrekthetsspärrarna fungerar; verkstadsvalidering (borrkalibrering, producerade
provskyltar) återstår. Betrakta inte utdata som standardcertifierad före det.

## Funktioner

- **Översättning:** svensk oavkortad (`sv-g0` — Punktskriftsnämndens officiella
  tabell med siffertecken och bokstavstecken inbyggt), engelsk UEB grade 2
  (kontrakterad — det ADA kräver), UEB grade 1, eller **klistra in färdig
  punktskrift** från er egen verifierade översättning (alla språk).
- **Måttstandarder som förval:** Svensk (MTM / SS-ISO 17049) och ADA 703.3, med
  källhänvisade intervall och varningar utanför vald standard. Svenskt gränssnitt
  startar med svensk punktskrift och svenska mått, engelskt med UEB grade 2 och ADA.
- **Taktil text som vektorkonturer** med exakt versalhöjd (ur typsnittets
  metrik), satt i Atkinson Hyperlegible (Braille Institute of America, OFL).
- **Skyltstorlek som beställningen:** auto eller fast mått (t.ex. 100 × 50 mm) —
  ryms inte innehållet blockeras exporten med besked om vad som krävs.
  Prickar och ringar (Å, Ä, Ö) och det som sticker ner (komma, parentes) mäts på
  de verkliga konturerna och får egen plats. Hörnradie och monteringshål ingår i
  båda filformaten.
- **Export:** mm-äkta SVG och minimal DXF R12 i millimeter (lager BRAILLE, PLATE,
  MOUNT samt TEXT med den taktila texten som slutna polylinjer).
- **ADA-kontroll av relieftexten:** luckan mellan tecken (703.2.7), stapelbredden
  (703.2.6) och kontrakterad punktskrift (703.3) ger varning när de avviker.
- **Exportspärr:** kända fel blockerar export tills de åtgärdas, eller tills
  användaren uttryckligen bockar i "exportera trots fel". Dit hör text eller hål
  utanför skylten, tecken som saknas i typsnittet, punkter, celler eller rader som
  går ihop samt fel i punktskriften.
- Gränssnitt på svenska och engelska.

## Köra

```bash
python3 -m http.server 8641 --directory .
```

Öppna sedan <http://localhost:8641>. Kräver HTTP (inte `file://`) eftersom
tabellfilerna hämtas vid start.

Testerna körs med Node 22 eller senare, inga paket behövs:

```bash
node --test
```

## Kända begränsningar

- Inga symboler eller pilar, och en skylt i taget (ingen lista).
- DXF:en är öppnad i Adobe Illustrator (fyra lager, exakt storlek) men inte i något
  CAM-program än. Illustrator skalar DXF-filer till ritbordet som standard: välj
  *Original Size* i importrutan. SVG:n öppnas i exakt storlek.
- Punkthöjden är standardiserad (SS-ISO 17049: 0,3–0,7 mm; ADA: 0,64–0,94 mm)
  men är ett Z-mått som 2D-filer inte kan uttrycka — verkstaden uppnår den via
  borr-/fräsdjup och verifierar med mätning.
- ADA-kontrollen av teckenmellanrum är approximativ: den mäter horisontella
  luckor via teckenboxar (kerning ignoreras) och kan övervarna för diagonala
  teckenpar.

## Om

TactileFab utvecklas av [Lindströms Skylt](https://www.skyltar.org/), som
tillverkar [taktila skyltar](https://www.skyltar.org/taktila-skyltar/) i Linköping.

## Licens

MIT för TactileFab-koden — se [LICENSE](LICENSE). Bundlade tredjepartsdelar
(liblouis LGPL-2.1+, opentype.js MIT, Atkinson Hyperlegible OFL-1.1) listas i
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
