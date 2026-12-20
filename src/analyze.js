// Cloth analysis: will it snag, how much yarn, how dense to sett it.
//
// These are the three questions a weaver asks before warping a loom, and
// each has a concrete computational answer from the draft alone.

import { drawdown } from "./draft.js";

// Measurements come from a ruler, so they are positive and finite. Anything
// else (zero wraps, a negative sett, NaN from a mistyped flag) would
// otherwise flow through the arithmetic and print as a plausible-looking
// recommendation instead of an error.
function requirePositive(name, value) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number, got ${value}`);
  }
}

function requireNonNegative(name, value) {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be 0 or more, got ${value}`);
  }
}

// A float is a run of consecutive cells where one thread rides on the
// surface without interlacing. Long floats snag, pill, and wear first;
// past about 5 ends or picks most weavers call a structure unstable for
// anything but decorative cloth.
export function floatReport(draft, { warnAbove = 5 } = {}) {
  const grid = drawdown(draft);
  const picks = grid.length;
  const ends = grid[0].length;

  let maxWarpFloat = 0;
  let maxWeftFloat = 0;
  const warpHistogram = {};
  const weftHistogram = {};

  for (let end = 0; end < ends; end++) {
    let run = 0;
    for (let pick = 0; pick <= picks; pick++) {
      if (pick < picks && grid[pick][end]) {
        run++;
      } else if (run > 0) {
        warpHistogram[run] = (warpHistogram[run] ?? 0) + 1;
        maxWarpFloat = Math.max(maxWarpFloat, run);
        run = 0;
      }
    }
  }
  for (let pick = 0; pick < picks; pick++) {
    let run = 0;
    for (let end = 0; end <= ends; end++) {
      if (end < ends && !grid[pick][end]) {
        run++;
      } else if (run > 0) {
        weftHistogram[run] = (weftHistogram[run] ?? 0) + 1;
        maxWeftFloat = Math.max(maxWeftFloat, run);
        run = 0;
      }
    }
  }

  const warpCells = grid.flat().filter(Boolean).length;
  const warnings = [];
  if (maxWarpFloat > warnAbove) {
    warnings.push(`warp floats reach ${maxWarpFloat} picks (snag risk above ${warnAbove})`);
  }
  if (maxWeftFloat > warnAbove) {
    warnings.push(`weft floats reach ${maxWeftFloat} ends (snag risk above ${warnAbove})`);
  }

  return {
    maxWarpFloat,
    maxWeftFloat,
    warpHistogram,
    weftHistogram,
    warpFaceRatio: warpCells / (ends * picks),
    warnings,
  };
}

// Yarn usage per color, in meters. Warp ends run the full cloth length
// plus crimp (the extra length consumed by going over and under weft)
// plus loom waste (the unwoven ends tied to the loom). Each pick crosses
// the cloth width plus crimp. Defaults are mid-range handweaving values;
// pass your own measurements for a real project.
export function yarnUsage(
  draft,
  { settPerCm = 8, picksPerCm = 8, crimpPct = 10, loomWasteCm = 60 } = {},
) {
  requirePositive("settPerCm", settPerCm);
  requirePositive("picksPerCm", picksPerCm);
  requireNonNegative("crimpPct", crimpPct);
  requireNonNegative("loomWasteCm", loomWasteCm);
  const ends = draft.threading.length;
  const picks = draft.treadling.length;
  const widthCm = ends / settPerCm;
  const lengthCm = picks / picksPerCm;
  const crimp = 1 + crimpPct / 100;

  const warpPerEndM = (lengthCm * crimp + loomWasteCm) / 100;
  const weftPerPickM = (widthCm * crimp) / 100;

  const tally = (colors, perThreadM) => {
    const byColor = {};
    for (const color of colors) {
      byColor[color] = (byColor[color] ?? 0) + perThreadM;
    }
    for (const color of Object.keys(byColor)) {
      byColor[color] = Math.round(byColor[color] * 10) / 10;
    }
    return byColor;
  };

  const warpByColor = tally(draft.warpColors, warpPerEndM);
  const weftByColor = tally(draft.weftColors, weftPerPickM);
  const total = (obj) => Math.round(Object.values(obj).reduce((a, b) => a + b, 0) * 10) / 10;

  return {
    widthCm: Math.round(widthCm * 10) / 10,
    lengthCm: Math.round(lengthCm * 10) / 10,
    warpByColor,
    weftByColor,
    warpTotalM: total(warpByColor),
    weftTotalM: total(weftByColor),
  };
}

// Sett: how many warp ends per centimeter to sley in the reed. The
// standard starting point is wraps per centimeter (how many times the
// yarn wraps side by side around a ruler) scaled by structure: plain
// weave needs room for the weft to pass every other end, twill packs
// denser because floats let ends sit closer.
const SETT_FACTORS = {
  "plain-weave": 0.5,
  "basket-weave": 0.5,
  twill: 0.62,
  "point-twill": 0.62,
  "cellular-twill": 0.62,
  satin: 0.75,
};

export function settFromWraps(wrapsPerCm, structure = "plain-weave") {
  requirePositive("wrapsPerCm", wrapsPerCm);
  const factor = SETT_FACTORS[structure];
  if (factor === undefined) {
    throw new Error(
      `unknown structure "${structure}"; known: ${Object.keys(SETT_FACTORS).join(", ")}`,
    );
  }
  const perCm = wrapsPerCm * factor;
  return {
    structure,
    wrapsPerCm,
    endsPerCm: Math.round(perCm * 10) / 10,
    endsPerInch: Math.round(perCm * 2.54),
  };
}
