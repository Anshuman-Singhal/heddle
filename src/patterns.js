// Pattern generators: classic weave structures plus one algorithmic guest.
//
// Every generator returns a complete draft (see draft.js). Color orders are
// built separately so structure and color can vary independently, which is
// how weavers actually think: the same twill in two color orders is two
// different cloths.

import { makeDraft } from "./draft.js";

const repeat = (sequence, length) =>
  Array.from({ length }, (_, i) => sequence[i % sequence.length]);

// Straight draw threading: 0,1,2,...,n-1,0,1,...
export const straightDraw = (shafts, ends) =>
  Array.from({ length: ends }, (_, i) => i % shafts);

// Point draw threading: 0,1,2,3,2,1,0,1,... (the basis of diamond twills).
export function pointDraw(shafts, ends) {
  if (shafts < 2) return straightDraw(shafts, ends);
  const period = [];
  for (let s = 0; s < shafts; s++) period.push(s);
  for (let s = shafts - 2; s >= 1; s--) period.push(s);
  return repeat(period, ends);
}

export function plainWeave({ ends = 48, picks = 48, warpColors, weftColors, name = "plain weave" } = {}) {
  return makeDraft({
    name,
    shafts: 2,
    treadles: 2,
    threading: straightDraw(2, ends),
    tieUp: [
      [true, false],
      [false, true],
    ],
    treadling: straightDraw(2, picks),
    warpColors,
    weftColors,
  });
}

// Basket weave: plain weave with paired ends and picks. Softer, drapier,
// and the pairs read as a checkerboard at cloth scale.
export function basketWeave({ ends = 48, picks = 48, warpColors, weftColors, name = "basket weave" } = {}) {
  const pairs = (length) => Array.from({ length }, (_, i) => Math.floor(i / 2) % 2);
  return makeDraft({
    name,
    shafts: 2,
    treadles: 2,
    threading: pairs(ends),
    tieUp: [
      [true, false],
      [false, true],
    ],
    treadling: pairs(picks),
    warpColors,
    weftColors,
  });
}

// Twill: treadle t lifts `up` consecutive shafts starting at t, so the
// interlacement point marches sideways one end per pick and draws the
// diagonal line twill is named for. up=2 on 4 shafts is the classic 2/2
// twill of denim; point=true mirrors threading and treadling into diamonds.
export function twill({
  shafts = 4,
  up,
  ends = 48,
  picks = 48,
  point = false,
  warpColors,
  weftColors,
  name,
} = {}) {
  up = up ?? Math.max(1, Math.floor(shafts / 2));
  if (!Number.isInteger(up) || up < 1 || up >= shafts) {
    throw new Error(`twill up must be an integer in 1..${shafts - 1}, got ${up}`);
  }
  const tieUp = Array.from({ length: shafts }, (_, treadle) =>
    Array.from({ length: shafts }, (_, shaft) => {
      const offset = (shaft - treadle + shafts) % shafts;
      return offset < up;
    }),
  );
  return makeDraft({
    name: name ?? `${up}/${shafts - up} twill${point ? " (point)" : ""}`,
    shafts,
    treadles: shafts,
    threading: point ? pointDraw(shafts, ends) : straightDraw(shafts, ends),
    tieUp,
    treadling: point ? pointDraw(shafts, picks) : straightDraw(shafts, picks),
    warpColors,
    weftColors,
  });
}

const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));

// Warp-faced satin: each pick binds under exactly one warp end, so long
// warp floats cover the surface and catch light. The binding point jumps
// by `step` ends per pick; step must be coprime with the shaft count and
// neither 1 nor shafts-1, or the binding points line up into a twill line
// and the satin sheen disappears. That one number theory constraint is
// the whole structure.
export function satin({ shafts = 5, step = 2, ends = 50, picks = 50, warpColors, weftColors, name } = {}) {
  if (!Number.isInteger(shafts) || shafts < 5) {
    throw new Error(`satin needs at least 5 shafts, got ${shafts}`);
  }
  // A step outside 2..shafts-2 either never binds (negative step makes
  // every binding index negative, so every shaft stays up) or reduces
  // modulo shafts to 1 or shafts-1, which is the twill line below.
  if (!Number.isInteger(step) || step < 2 || step > shafts - 2 || gcd(step, shafts) !== 1) {
    throw new Error(
      `satin step ${step} on ${shafts} shafts would form a twill line; ` +
        `step must be coprime with ${shafts} and not 1 or ${shafts - 1}`,
    );
  }
  const tieUp = Array.from({ length: shafts }, (_, treadle) => {
    const binding = (treadle * step) % shafts;
    return Array.from({ length: shafts }, (_, shaft) => shaft !== binding);
  });
  return makeDraft({
    name: name ?? `${shafts}-end satin (step ${step})`,
    shafts,
    treadles: shafts,
    threading: straightDraw(shafts, ends),
    tieUp,
    treadling: straightDraw(shafts, picks),
    warpColors,
    weftColors,
  });
}

// One step of an elementary cellular automaton (Wolfram rule 0..255),
// wraparound edges.
export function cellularStep(row, rule) {
  return row.map((_, i) => {
    const left = row[(i - 1 + row.length) % row.length] ? 1 : 0;
    const center = row[i] ? 1 : 0;
    const right = row[(i + 1) % row.length] ? 1 : 0;
    return Boolean((rule >> (left * 4 + center * 2 + right)) & 1);
  });
}

// Cellular treadling: run a cellular automaton and let its center column
// slip the phase of a point twill treadling. The treadling keeps the
// point twill rhythm (so the cloth stays in the same float range as the
// underlying structure), but each phase slip breaks the diamond symmetry
// at a point
// chosen by the automaton. Rule 30 (chaotic) gives an irregular, organic
// diamond field; rule 90 (Sierpinski) gives nested, self-similar breaks.
// Deterministic from the seed row, so a cloth is reproducible from three
// numbers: rule, shafts, seed.
export function cellularTwill({
  rule = 30,
  shafts = 8,
  ends = 64,
  picks = 64,
  seed = 1,
  warpColors,
  weftColors,
  name,
} = {}) {
  if (!Number.isInteger(rule) || rule < 0 || rule > 255) {
    throw new Error(`cellular rule must be an integer in 0..255, got ${rule}`);
  }
  // Seeded PRNG (mulberry32) so the initial row is reproducible.
  let state = seed >>> 0;
  const rand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let row = Array.from({ length: ends }, () => rand() < 0.5);
  const cycle = pointDraw(shafts, picks);
  const treadling = [];
  let phase = 0;
  for (let pick = 0; pick < picks; pick++) {
    treadling.push((cycle[pick] + phase) % shafts);
    row = cellularStep(row, rule);
    if (row[Math.floor(ends / 2)]) phase = (phase + 1) % shafts;
  }
  const base = twill({ shafts, up: Math.max(1, Math.floor(shafts / 2)), ends, picks, point: true });
  return makeDraft({
    name: name ?? `cellular twill (rule ${rule}, seed ${seed})`,
    shafts,
    treadles: shafts,
    threading: base.threading,
    tieUp: base.tieUp,
    treadling,
    warpColors,
    weftColors,
  });
}

// ---- Color orders -------------------------------------------------------

// Repeat a stripe sequence of [color, count] pairs to fill `length`.
export function stripeOrder(stripes, length) {
  const unit = stripes.flatMap(([color, count]) => {
    if (!Number.isInteger(count) || count < 1) {
      throw new Error(`stripe count must be a positive integer, got ${count}`);
    }
    return Array(count).fill(color);
  });
  if (unit.length === 0) throw new Error("stripeOrder needs at least one stripe");
  return repeat(unit, length);
}

// Fibonacci stripe widths (1,1,2,3,5,8,...) cycling through the palette.
// The proportions look designed rather than random, which is why weavers
// have used the sequence for color orders for decades.
export function fibonacciStripes(colors, length) {
  if (!colors || colors.length === 0) {
    throw new Error("fibonacciStripes needs at least one color");
  }
  const out = [];
  let a = 1;
  let b = 1;
  let i = 0;
  while (out.length < length) {
    const width = a;
    const color = colors[i % colors.length];
    for (let k = 0; k < width && out.length < length; k++) out.push(color);
    [a, b] = [b, a + b];
    if (a > 34) {
      a = 1;
      b = 1;
    }
    i++;
  }
  return out;
}

export const PATTERNS = {
  "plain-weave": plainWeave,
  "basket-weave": basketWeave,
  twill,
  "point-twill": (opts) => twill({ ...opts, point: true }),
  satin,
  "cellular-twill": cellularTwill,
};
