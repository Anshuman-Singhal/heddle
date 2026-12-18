// Core weaving draft model.
//
// A draft is the complete recipe for a woven cloth on a shaft loom:
//
//   threading   which shaft each warp end (vertical thread) is threaded on
//   tieUp       which shafts each treadle (foot pedal) lifts
//   treadling   which treadle is pressed for each pick (horizontal weft row)
//   warpColors  one color per warp end
//   weftColors  one color per pick
//
// The drawdown is the cloth itself: cell (pick, end) shows warp on top when
// the treadle pressed for that pick lifts the shaft that end is threaded on.
// This module uses the rising-shed convention (tieUp true means shaft up,
// warp visible). Everything here is pure and deterministic: same draft in,
// same cloth out, on every machine.

export function makeDraft({
  name = "untitled",
  shafts,
  treadles,
  threading,
  tieUp,
  treadling,
  warpColors,
  weftColors,
}) {
  const draft = {
    name,
    shafts,
    treadles,
    threading: [...threading],
    tieUp: tieUp.map((row) => [...row]),
    treadling: [...treadling],
    warpColors: warpColors ? [...warpColors] : threading.map(() => "#1d3557"),
    weftColors: weftColors ? [...weftColors] : treadling.map(() => "#f1faee"),
  };
  validateDraft(draft);
  return draft;
}

export function validateDraft(draft) {
  const fail = (msg) => {
    throw new Error(`invalid draft "${draft.name}": ${msg}`);
  };
  if (!Number.isInteger(draft.shafts) || draft.shafts < 1) fail("shafts must be a positive integer");
  if (!Number.isInteger(draft.treadles) || draft.treadles < 1) fail("treadles must be a positive integer");
  if (draft.threading.length === 0) fail("threading is empty");
  if (draft.treadling.length === 0) fail("treadling is empty");
  draft.threading.forEach((shaft, end) => {
    if (!Number.isInteger(shaft) || shaft < 0 || shaft >= draft.shafts) {
      fail(`threading[${end}] = ${shaft} is outside 0..${draft.shafts - 1}`);
    }
  });
  if (draft.tieUp.length !== draft.treadles) {
    fail(`tieUp has ${draft.tieUp.length} rows but treadles = ${draft.treadles}`);
  }
  draft.tieUp.forEach((row, treadle) => {
    if (row.length !== draft.shafts) {
      fail(`tieUp[${treadle}] has ${row.length} entries but shafts = ${draft.shafts}`);
    }
  });
  draft.treadling.forEach((treadle, pick) => {
    if (!Number.isInteger(treadle) || treadle < 0 || treadle >= draft.treadles) {
      fail(`treadling[${pick}] = ${treadle} is outside 0..${draft.treadles - 1}`);
    }
  });
  if (draft.warpColors.length !== draft.threading.length) {
    fail("warpColors must have one color per warp end");
  }
  if (draft.weftColors.length !== draft.treadling.length) {
    fail("weftColors must have one color per pick");
  }
  return draft;
}

// drawdown(draft)[pick][end] === true when the warp end is on top of the cloth.
export function drawdown(draft) {
  validateDraft(draft);
  return draft.treadling.map((treadle) => {
    const lifted = draft.tieUp[treadle];
    return draft.threading.map((shaft) => Boolean(lifted[shaft]));
  });
}

// The color visible at every cell of the cloth.
export function clothColors(draft) {
  return drawdown(draft).map((row, pick) =>
    row.map((warpUp, end) => (warpUp ? draft.warpColors[end] : draft.weftColors[pick])),
  );
}

export function draftSummary(draft) {
  return {
    name: draft.name,
    shafts: draft.shafts,
    treadles: draft.treadles,
    ends: draft.threading.length,
    picks: draft.treadling.length,
    warpColorCount: new Set(draft.warpColors).size,
    weftColorCount: new Set(draft.weftColors).size,
  };
}
