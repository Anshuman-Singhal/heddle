// Interactive draft editor. Imports the same engine modules as the CLI:
// no duplicated logic, no build step.

import { PATTERNS, stripeOrder, fibonacciStripes } from "/src/patterns.js";
import { clothColors } from "/src/draft.js";
import { floatReport, yarnUsage } from "/src/analyze.js";
import { writeWif } from "/src/wif.js";
import { renderSvg } from "/src/render.js";

const $ = (id) => document.getElementById(id);
const controls = ["pattern", "ends", "picks", "shafts", "rule", "seed", "color-order", "warp-a", "warp-b", "weft"];

let draft = null;

function buildDraft() {
  const ends = Number($("ends").value);
  const picks = Number($("picks").value);
  const warpPalette = [$("warp-a").value, $("warp-b").value];
  const order = $("color-order").value;
  const warpColors =
    order === "fibonacci"
      ? fibonacciStripes(warpPalette, ends)
      : order === "solid"
        ? Array(ends).fill(warpPalette[0])
        : stripeOrder(warpPalette.map((c) => [c, 4]), ends);
  const weftColors = Array(picks).fill($("weft").value);

  const pattern = $("pattern").value;
  const shafts = Number($("shafts").value);
  // Satin needs a step coprime with the shaft count; pick the smallest
  // valid one so every shaft count on the slider produces a real satin.
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const satinShafts = Math.max(5, shafts);
  let step = 2;
  while (step < satinShafts - 1 && gcd(step, satinShafts) !== 1) step++;
  draft = PATTERNS[pattern]({
    ends,
    picks,
    shafts: pattern === "satin" ? satinShafts : shafts,
    up: Math.max(1, Math.floor(shafts / 2)),
    step,
    rule: Number($("rule").value),
    seed: Number($("seed").value),
    warpColors,
    weftColors,
  });
  for (const id of ["ends", "picks", "shafts", "rule", "seed"]) {
    $(`${id}-value`).textContent = `(${$(id).value})`;
  }
  draw();
}

function paintGrid(canvas, cols, rows, cellColor) {
  const cell = 8;
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const ctx = canvas.getContext("2d");
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = cellColor(c, r);
      ctx.fillRect(c * cell, r * cell, cell, cell);
    }
  }
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath();
    ctx.moveTo(c * cell + 0.5, 0);
    ctx.lineTo(c * cell + 0.5, rows * cell);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * cell + 0.5);
    ctx.lineTo(cols * cell, r * cell + 0.5);
    ctx.stroke();
  }
}

const PAPER = "#ece7dd";
const INK = "#23262f";

function draw() {
  const ends = draft.threading.length;
  const picks = draft.treadling.length;
  const colors = clothColors(draft);

  // Cloth, pick 0 at the bottom as it comes off the loom.
  paintGrid($("cloth"), ends, picks, (end, row) => colors[picks - 1 - row][end]);
  $("cloth-caption").textContent = `${draft.name}: ${ends} ends x ${picks} picks`;

  // Threading: rows are shafts, highest at the top.
  paintGrid($("threading"), ends, draft.shafts, (end, row) =>
    draft.threading[end] === draft.shafts - 1 - row ? INK : PAPER,
  );
  // Tie-up: columns are treadles, rows are shafts.
  paintGrid($("tieup"), draft.treadles, draft.shafts, (treadle, row) =>
    draft.tieUp[treadle][draft.shafts - 1 - row] ? INK : PAPER,
  );
  // Treadling: columns are treadles, rows are picks, first pick at bottom.
  paintGrid($("treadling"), draft.treadles, picks, (treadle, row) =>
    draft.treadling[picks - 1 - row] === treadle ? INK : PAPER,
  );

  const floats = floatReport(draft);
  const yarn = yarnUsage(draft);
  $("stats").innerHTML = [
    `<strong>${draft.shafts} shafts, ${draft.treadles} treadles</strong>`,
    `max float: warp ${floats.maxWarpFloat}, weft ${floats.maxWeftFloat}`,
    `warp face: ${(floats.warpFaceRatio * 100).toFixed(0)}%`,
    `cloth at default sett: ${yarn.widthCm} x ${yarn.lengthCm} cm`,
    `yarn: warp ${yarn.warpTotalM} m, weft ${yarn.weftTotalM} m`,
    ...floats.warnings.map((w) => `<span class="warn">warning: ${w}</span>`),
  ].join("<br>");
}

// Click-to-edit on the three draft grids.
function gridClick(canvas, cols, rows, handler) {
  canvas.addEventListener("click", (event) => {
    const rect = canvas.getBoundingClientRect();
    const col = Math.floor(((event.clientX - rect.left) / rect.width) * cols());
    const row = Math.floor(((event.clientY - rect.top) / rect.height) * rows());
    if (col >= 0 && col < cols() && row >= 0 && row < rows()) {
      handler(col, row);
      draw();
    }
  });
}

gridClick($("threading"), () => draft.threading.length, () => draft.shafts, (end, row) => {
  draft.threading[end] = draft.shafts - 1 - row;
});
gridClick($("tieup"), () => draft.treadles, () => draft.shafts, (treadle, row) => {
  const shaft = draft.shafts - 1 - row;
  draft.tieUp[treadle][shaft] = !draft.tieUp[treadle][shaft];
});
gridClick($("treadling"), () => draft.treadles, () => draft.treadling.length, (treadle, row) => {
  draft.treadling[draft.treadling.length - 1 - row] = treadle;
});

function download(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

$("download-wif").addEventListener("click", () =>
  download("heddle-draft.wif", new Blob([writeWif(draft)], { type: "text/plain" })),
);
$("download-svg").addEventListener("click", () =>
  download("heddle-cloth.svg", new Blob([renderSvg(draft)], { type: "image/svg+xml" })),
);
$("download-png").addEventListener("click", () =>
  $("cloth").toBlob((blob) => download("heddle-cloth.png", blob)),
);

for (const id of controls) $(id).addEventListener("input", buildDraft);
buildDraft();
