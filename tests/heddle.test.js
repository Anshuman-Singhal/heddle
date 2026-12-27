import { test } from "node:test";
import assert from "node:assert/strict";

import { drawdown, validateDraft } from "../src/draft.js";
import {
  plainWeave,
  basketWeave,
  twill,
  satin,
  cellularTwill,
  cellularStep,
  stripeOrder,
  fibonacciStripes,
  pointDraw,
} from "../src/patterns.js";
import { floatReport, yarnUsage, settFromWraps } from "../src/analyze.js";
import { writeWif, parseWif } from "../src/wif.js";
import { renderSvg, renderText } from "../src/render.js";

test("plain weave drawdown is a perfect checkerboard", () => {
  const grid = drawdown(plainWeave({ ends: 8, picks: 8 }));
  for (let pick = 0; pick < 8; pick++) {
    for (let end = 0; end < 8; end++) {
      assert.equal(grid[pick][end], (pick + end) % 2 === 0, `cell ${pick},${end}`);
    }
  }
});

test("basket weave pairs ends and picks", () => {
  const grid = drawdown(basketWeave({ ends: 8, picks: 8 }));
  assert.deepEqual(grid[0], [true, true, false, false, true, true, false, false]);
  assert.deepEqual(grid[0], grid[1]);
  assert.deepEqual(grid[2], grid[0].map((v) => !v));
});

test("2/2 twill interlacement marches one end per pick", () => {
  const grid = drawdown(twill({ shafts: 4, up: 2, ends: 8, picks: 4 }));
  assert.deepEqual(grid[0], [true, true, false, false, true, true, false, false]);
  assert.deepEqual(grid[1], [false, true, true, false, false, true, true, false]);
  assert.deepEqual(grid[2], [false, false, true, true, false, false, true, true]);
});

test("point draw mirrors at the turning points", () => {
  assert.deepEqual(pointDraw(4, 12), [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1]);
});

test("satin binds exactly once per pick and rejects twill-line steps", () => {
  const draft = satin({ shafts: 5, step: 2, ends: 5, picks: 5 });
  for (const row of drawdown(draft)) {
    assert.equal(row.filter((up) => !up).length, 1, "one binding point per pick");
  }
  assert.throws(() => satin({ shafts: 6, step: 2 }), /twill line/);
  assert.throws(() => satin({ shafts: 5, step: 1 }), /twill line/);
  assert.throws(() => satin({ shafts: 4, step: 3 }), /at least 5 shafts/);
});

test("cellular step implements Wolfram rules with wraparound", () => {
  // Rule 90 is XOR of neighbors: a single live cell splits in two.
  const row = [false, false, true, false, false];
  assert.deepEqual(cellularStep(row, 90), [false, true, false, true, false]);
  // Rule 0 kills everything, rule 255 fills everything.
  assert.deepEqual(cellularStep(row, 0), [false, false, false, false, false]);
  assert.deepEqual(cellularStep(row, 255), [true, true, true, true, true]);
});

test("cellular twill is deterministic from its seed", () => {
  const a = cellularTwill({ rule: 30, seed: 7, ends: 32, picks: 32 });
  const b = cellularTwill({ rule: 30, seed: 7, ends: 32, picks: 32 });
  const c = cellularTwill({ rule: 30, seed: 8, ends: 32, picks: 32 });
  assert.deepEqual(a.treadling, b.treadling);
  assert.notDeepEqual(a.treadling, c.treadling);
});

test("float report measures plain weave and satin correctly", () => {
  const plain = floatReport(plainWeave({ ends: 16, picks: 16 }));
  assert.equal(plain.maxWarpFloat, 1);
  assert.equal(plain.maxWeftFloat, 1);
  assert.equal(plain.warpFaceRatio, 0.5);
  assert.deepEqual(plain.warnings, []);

  const satinReport = floatReport(satin({ shafts: 8, step: 3, ends: 16, picks: 16 }));
  assert.equal(satinReport.maxWarpFloat, 7, "warp floats over 7 picks between bindings");
  assert.ok(satinReport.warnings.some((w) => w.includes("warp floats")));
});

test("yarn usage splits by color and includes loom waste", () => {
  const draft = plainWeave({
    ends: 80,
    picks: 80,
    warpColors: stripeOrder([["#ff0000", 40], ["#0000ff", 40]], 80),
    weftColors: Array(80).fill("#00ff00"),
  });
  const yarn = yarnUsage(draft, { settPerCm: 8, picksPerCm: 8, crimpPct: 10, loomWasteCm: 60 });
  assert.equal(yarn.widthCm, 10);
  assert.equal(yarn.lengthCm, 10);
  // Per end: (10 cm * 1.1 + 60 cm) = 71 cm; 40 ends per color = 28.4 m.
  assert.equal(yarn.warpByColor["#ff0000"], 28.4);
  assert.equal(yarn.warpByColor["#0000ff"], 28.4);
  // Per pick: 10 cm * 1.1 = 11 cm; 80 picks = 8.8 m.
  assert.equal(yarn.weftByColor["#00ff00"], 8.8);
});

test("sett scales wraps by structure", () => {
  assert.equal(settFromWraps(16, "plain-weave").endsPerCm, 8);
  assert.ok(settFromWraps(16, "satin").endsPerCm > settFromWraps(16, "twill").endsPerCm);
  assert.throws(() => settFromWraps(16, "chainmail"), /unknown structure/);
});

test("sett and yarn usage reject measurements that cannot be real", () => {
  assert.throws(() => settFromWraps(0), /wrapsPerCm must be a positive number/);
  assert.throws(() => settFromWraps(-3), /wrapsPerCm must be a positive number/);
  assert.throws(() => settFromWraps(Number.NaN), /wrapsPerCm must be a positive number/);
  const draft = plainWeave({ ends: 8, picks: 8 });
  assert.throws(() => yarnUsage(draft, { settPerCm: 0 }), /settPerCm must be a positive number/);
  assert.throws(() => yarnUsage(draft, { picksPerCm: -1 }), /picksPerCm must be a positive number/);
  assert.throws(() => yarnUsage(draft, { crimpPct: -5 }), /crimpPct must be 0 or more/);
  assert.throws(() => yarnUsage(draft, { loomWasteCm: Number.NaN }), /loomWasteCm must be 0 or more/);
});

test("fibonacci stripes use fibonacci widths", () => {
  const order = fibonacciStripes(["a", "b"], 12);
  assert.deepEqual(order, ["a", "b", "a", "a", "b", "b", "b", "a", "a", "a", "a", "a"]);
});

test("WIF round-trips a draft exactly", () => {
  const draft = cellularTwill({
    rule: 90,
    seed: 3,
    ends: 24,
    picks: 24,
    warpColors: stripeOrder([["#1d3557", 4], ["#e63946", 4]], 24),
    weftColors: Array(24).fill("#f1faee"),
  });
  const restored = parseWif(writeWif(draft));
  assert.equal(restored.shafts, draft.shafts);
  assert.deepEqual(restored.threading, draft.threading);
  assert.deepEqual(restored.tieUp, draft.tieUp);
  assert.deepEqual(restored.treadling, draft.treadling);
  assert.deepEqual(restored.warpColors, draft.warpColors);
  assert.deepEqual(restored.weftColors, draft.weftColors);
  assert.deepEqual(drawdown(restored), drawdown(draft));
});

test("WIF parser expands ranges and tolerates comments", () => {
  const text = [
    "[WEAVING]",
    "Shafts=2",
    "Treadles=2",
    "[WARP]",
    "Threads=4",
    "[WEFT]",
    "Threads=2",
    "[COLOR TABLE]",
    "1=255,0,0",
    "2=0,0,255",
    "[THREADING]",
    "1-2=1 ; first pair on shaft 1",
    "3-4=2",
    "[TIEUP]",
    "1=1",
    "2=2",
    "[TREADLING]",
    "1=1",
    "2=2",
    "[WARP COLORS]",
    "1-4=1",
    "[WEFT COLORS]",
    "1-2=2",
  ].join("\n");
  const draft = parseWif(text);
  assert.deepEqual(draft.threading, [0, 0, 1, 1]);
  assert.deepEqual(draft.warpColors, ["#ff0000", "#ff0000", "#ff0000", "#ff0000"]);
  assert.deepEqual(draft.weftColors, ["#0000ff", "#0000ff"]);
});

test("SVG render merges runs and flips pick order", () => {
  const svg = renderSvg(plainWeave({ ends: 4, picks: 4 }), { cell: 10 });
  assert.ok(svg.includes('width="40" height="40"'));
  // Checkerboard: no run merging possible, 16 cells.
  assert.equal((svg.match(/<rect/g) ?? []).length, 16);
  const solid = renderSvg(
    plainWeave({ ends: 4, picks: 2, warpColors: Array(4).fill("#111111"), weftColors: Array(2).fill("#111111") }),
  );
  assert.equal((solid.match(/<rect/g) ?? []).length, 2, "one rect per row when solid");
});

test("text render shows the twill diagonal", () => {
  const lines = renderText(twill({ shafts: 4, up: 2, ends: 8, picks: 4 })).split("\n");
  assert.equal(lines[3], "##..##..");
  assert.equal(lines[0], "#..##..#");
});

test("validation catches out-of-range shafts and treadles", () => {
  const draft = plainWeave({ ends: 4, picks: 4 });
  draft.threading[0] = 7;
  assert.throws(() => validateDraft(draft), /outside/);
});

test("pattern generators reject parameters that cannot make the named cloth", () => {
  // A negative satin step used to leave every shaft up on most picks.
  assert.throws(() => satin({ shafts: 5, step: -2 }), /twill line/);
  // Step 6 on 5 shafts is step 1 modulo 5, also a twill line.
  assert.throws(() => satin({ shafts: 5, step: 6 }), /twill line/);
  assert.throws(() => twill({ shafts: 4, up: 1.5 }), /twill up/);
  assert.throws(() => cellularTwill({ rule: 30.5 }), /cellular rule/);
  assert.throws(() => stripeOrder([["red", 0]], 4), /stripe count/);
  assert.throws(() => fibonacciStripes([], 4), /at least one color/);
});

test("WIF parser accepts lowercase keys and scales colors by the palette range", () => {
  // Section names were matched case-insensitively but keys were not, so
  // shafts= failed where Shafts= worked. And a palette declared as
  // Range=0,1000 stores components up to 1000; reading them as 0-255
  // gave invalid hex like #3e81f400 for 1000,500,0.
  const text = [
    "[weaving]",
    "shafts=2",
    "treadles=2",
    "[warp]",
    "threads=2",
    "[weft]",
    "threads=2",
    "[color palette]",
    "entries=1",
    "range=0,1000",
    "[color table]",
    "1=1000,500,0",
    "[threading]",
    "1=1",
    "2=2",
    "[tieup]",
    "1=1",
    "2=2",
    "[treadling]",
    "1=1",
    "2=2",
    "[warp colors]",
    "1-2=1",
    "[weft colors]",
    "1-2=1",
  ].join("\n");
  const draft = parseWif(text);
  assert.equal(draft.shafts, 2);
  assert.deepEqual(draft.threading, [0, 1]);
  // 1000 scales to 255 (ff), 500 to 128 (80), 0 stays 0.
  assert.deepEqual(draft.warpColors, ["#ff8000", "#ff8000"]);
  assert.deepEqual(draft.weftColors, ["#ff8000", "#ff8000"]);
});
