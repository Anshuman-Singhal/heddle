# heddle architecture

This document explains the system fully enough to understand, modify, or
recreate it from reading alone: the domain model, each module, the math
behind the structures, the analysis formulas, the WIF subset, the editor,
and what the tests do and do not establish.

## The domain in one page

A shaft loom weaves cloth from two thread systems. The **warp** is a set
of vertical threads held under tension; each warp thread is an **end**.
The **weft** is inserted horizontally, one row at a time; each row is a
**pick**. Ends are threaded through **heddles** mounted on **shafts**
(frames that move together). Pressing a **treadle** (foot pedal) lifts a
set of shafts, opening a gap (the shed) that the weft passes through.
Where a shaft is lifted, its warp ends sit on top of that pick; where it
is not, the weft covers them. The visible pattern, cell by cell, is the
**drawdown**.

A **draft** is the complete recipe, and it is three small structures plus
colors:

- **threading**: `threading[end] = shaft`, which shaft each end is on.
- **tie-up**: `tieUp[treadle][shaft] = bool`, which shafts each treadle
  lifts.
- **treadling**: `treadling[pick] = treadle`, which treadle each pick
  presses.
- **warpColors / weftColors**: one hex color per end and per pick.

The drawdown is then a pure function:

```
warpUp[pick][end] = tieUp[treadling[pick]][threading[end]]
```

Heddle uses the **rising shed** convention: `true` in the tie-up means
the shaft rises and warp shows on top. (Some looms and drafts use sinking
shed, the exact inverse; WIF records which one a file uses, and heddle
writes `Rising Shed=yes`.)

A **float** is a run of consecutive cells where one thread rides on the
surface without interlacing. Floats are where cloth snags and wears, so
float length is the main quality metric of a structure. **Sett** is warp
density (ends per centimeter in the reed). **Crimp** is the extra yarn
length consumed by threads bending over and under each other. **Loom
waste** is the unwoven warp needed to tie onto the loom.

## Module map

```
src/draft.js     model, validation, drawdown, cloth colors, summary
src/patterns.js  structure generators + color orders (pure functions)
src/analyze.js   float report, yarn usage, sett recommendation
src/wif.js       WIF 1.1 writer and parser
src/render.js    SVG (run-merged) and ASCII drawdown
bin/heddle.js    CLI: patterns / generate / analyze / render / sett
server.js        zero-dependency static server for the editor
web/             editor UI; imports /src/*.js directly, no build step
tests/           node:test suite (16 tests)
examples/        a generated WIF draft and an SVG cloth
```

The dependency rule: `src/` modules import only each other and use no
Node or browser APIs, so the identical files run in Node (CLI, tests) and
in the browser (editor). `server.js` serves `web/` at `/` and `src/` at
`/src/`, which is what makes the browser imports work without a bundler.

## Structures and their math

All generators in `patterns.js` return complete validated drafts.
Threading helpers: `straightDraw` repeats `0,1,...,n-1`; `pointDraw`
mirrors it (`0,1,2,3,2,1,0,...`), which is what turns twill diagonals
into diamonds.

- **Plain weave** (2 shafts): threading and treadling alternate, tie-up
  is the identity. Drawdown is a checkerboard; every float is length 1.
  The strongest, most stable structure, and the baseline everything else
  trades against.
- **Basket weave**: plain weave with ends and picks paired
  (`0,0,1,1,...`). Floats of 2, softer drape, checkerboard at cloth
  scale.
- **Twill**: treadle `t` lifts `up` consecutive shafts starting at `t`
  (mod shaft count). Because the lifted window advances one shaft per
  pick, the interlacement boundary marches sideways and draws the
  diagonal. `up` defaults to half the shafts (balanced twill: 2/2 on 4
  shafts is denim). `point: true` mirrors threading and treadling for
  diamond patterns. Note that point twill on many shafts inherently has
  longer floats near the turning points (an 8-shaft point twill reaches
  float 7); the analyzer reports this rather than hiding it.
- **Satin** (warp-faced): each treadle lifts every shaft except one
  binding shaft, and the binding point jumps by `step` shafts per pick:
  `binding(t) = (t * step) mod shafts`. Long warp floats cover the
  surface and reflect light evenly, which is the satin sheen. The
  constraint that makes it satin rather than twill: `step` must be
  coprime with the shaft count (otherwise some shafts never bind) and
  neither 1 nor `shafts - 1` (otherwise binding points form a diagonal
  twill line). The generator throws with the reason when violated. Satin
  needs at least 5 shafts; below that no valid step exists.
- **Cellular twill**: an elementary cellular automaton (Wolfram rule
  0-255, wraparound edges, seeded initial row via mulberry32) runs one
  generation per pick. When the center cell is alive, the phase of a
  point-twill treadling slips by one treadle. The cloth keeps the point
  twill rhythm but its diamond symmetry breaks at automaton-chosen
  points: rule 30 gives an irregular organic field, rule 90 gives nested
  self-similar breaks. An earlier design let the automaton steer a free
  walk through the treadles; that produced warp floats up to 20 picks
  because the walk could dwell away from a shaft for long stretches.
  Phase slips keep floats in the underlying structure's range while
  staying deterministic from (rule, shafts, seed).

Color orders are separate from structure: `stripeOrder` repeats
`[color, count]` stripes; `fibonacciStripes` uses widths 1,1,2,3,5,...
(capped and restarted at 34) cycling through a palette.

## Analysis formulas (`analyze.js`)

- **Float report**: scans each column for runs of warp-up cells (warp
  floats) and each row for runs of weft-up cells (weft floats), returns
  maxima, full histograms, warp-face ratio (fraction of cells showing
  warp), and warnings when a maximum exceeds `warnAbove` (default 5,
  roughly the 6 mm snag threshold at typical sett; pass your own for
  fine or coarse yarn).
- **Yarn usage**: cloth width = ends / sett, length = picks / picks per
  cm. Warp per end = length * (1 + crimp) + loom waste; weft per pick =
  width * (1 + crimp). Totals are tallied per color in meters. Defaults
  (8 ends/cm, 8 picks/cm, 10% crimp, 60 cm waste) are mid-range
  handweaving values and are parameters, not constants baked into
  results.
- **Sett from wraps**: wraps per centimeter (yarn wrapped side by side
  around a ruler) times a structure factor: plain/basket 0.50, twill
  family 0.62, satin 0.75. Denser structures pack closer because floats
  let ends sit side by side; plain weave needs room for weft to pass
  every other end.

## WIF subset (`wif.js`)

WIF 1.1 is INI-style text, 1-based throughout. The writer emits `[WIF]`,
`[CONTENTS]`, `[COLOR PALETTE]`, `[COLOR TABLE]` (RGB triplets,
deduplicated palette), `[WEAVING]` (shafts, treadles, rising shed),
`[WARP]`/`[WEFT]` thread counts, `[THREADING]`, `[TIEUP]` (comma list of
lifted shafts per treadle), `[TREADLING]`, and `[WARP COLORS]` /
`[WEFT COLORS]` as palette indices.

The parser is deliberately more tolerant than the writer: section and
key matching tolerates spacing, `;` comments are stripped, and indexed
sections accept ranges (`1-24=3`) as well as single entries, because
other programs emit both. Missing sections fall back to shaft 1 / color 1
defaults; missing shaft, treadle, or thread counts are a hard error.
Round-trip property: `parseWif(writeWif(draft))` reproduces threading,
tie-up, treadling, and colors exactly (tested). Not covered: liftplan
drafts (no tie-up), multiple sheds, and non-RGB color spaces; those
files will parse partially or fail validation with a specific message.

## Rendering (`render.js`)

`renderSvg` emits one rect per horizontal run of equal color, so file
size scales with pattern complexity rather than cell count (a solid row
is one rect; a checkerboard is one rect per cell, unavoidably). Rows are
flipped so pick 0 is at the bottom, matching cloth as it comes off the
loom. `renderText` is the same flip in ASCII (`#` warp up, `.` weft up).

## Editor (`web/`)

Controls rebuild the draft through the same generators the CLI uses. The
cloth canvas paints `clothColors(draft)`; three smaller canvases paint
threading (shafts as rows, highest on top), tie-up (treadles as columns),
and treadling (picks as rows, first pick at the bottom). Clicking a grid
mutates the draft in place (rethread an end, toggle a tie-up cell, change
a pick's treadle) and redraws cloth plus stats. Downloads serialize the
current, possibly hand-edited, draft: WIF via `writeWif`, SVG via
`renderSvg`, PNG from the canvas. For satin, the editor picks the
smallest valid step for the chosen shaft count so every slider position
produces a real satin.

## Tests

16 tests with `node:test`, no framework. They pin the structures to
hand-computed drawdowns (plain weave checkerboard, basket pairs, twill
diagonal marching, point draw sequence), satin's one-binding-point-per-
pick property and its rejection cases, cellular rule semantics (rule 90
splitting a single cell, rules 0 and 255), seed determinism, float
measurement on plain weave (all 1s) and 8-end satin (warp float 7), yarn
arithmetic against hand-computed meters, Fibonacci widths, WIF
round-trip and range expansion, SVG run merging, and validation errors.

What they do not establish: that generated cloth matches any specific
commercial program's rendering (only that WIF round-trips through this
parser), physical drape or shrinkage (no fabric simulation is claimed),
and editor behavior in a real browser (the editor is thin canvas code
over tested modules, verified by serving it and checking the page and
module routes respond).

## Limits and honest edges

- Rising shed only; sinking-shed WIF files import inverted.
- No liftplan (jacquard-style) drafts: every pick goes through a treadle.
- Yarn and sett numbers are planning estimates with stated defaults, not
  measurements; real crimp depends on yarn and beat.
- Colors are flat hex; no yarn texture, twist, or sheen simulation. The
  drawdown shows structure and color order, which is what a draft is for.
