#!/usr/bin/env node
// heddle CLI: generate, analyze, and render weaving drafts.
//
//   node bin/heddle.js patterns
//   node bin/heddle.js generate --pattern cellular-twill --rule 90 --out cloth.wif
//   node bin/heddle.js generate --pattern twill --ends 64 --picks 64 --show
//   node bin/heddle.js analyze cloth.wif
//   node bin/heddle.js render cloth.json --out cloth.svg
//   node bin/heddle.js sett --wraps 16 --structure twill

import { readFileSync, writeFileSync } from "node:fs";
import { PATTERNS, stripeOrder, fibonacciStripes } from "../src/patterns.js";
import { floatReport, yarnUsage, settFromWraps } from "../src/analyze.js";
import { writeWif, parseWif } from "../src/wif.js";
import { renderSvg, renderText } from "../src/render.js";
import { draftSummary } from "../src/draft.js";

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      const key = argv[i].slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    } else {
      args._.push(argv[i]);
    }
  }
  return args;
}

const num = (value, fallback) => (value === undefined ? fallback : Number(value));

function report(draft) {
  const summary = draftSummary(draft);
  const floats = floatReport(draft);
  const yarn = yarnUsage(draft);
  console.log(`${summary.name}`);
  console.log(
    `  ${summary.ends} ends x ${summary.picks} picks, ${summary.shafts} shafts, ${summary.treadles} treadles`,
  );
  console.log(
    `  max float: warp ${floats.maxWarpFloat}, weft ${floats.maxWeftFloat}; ` +
      `warp face ${(floats.warpFaceRatio * 100).toFixed(0)}%`,
  );
  for (const warning of floats.warnings) console.log(`  warning: ${warning}`);
  console.log(
    `  cloth ${yarn.widthCm} x ${yarn.lengthCm} cm at default sett; ` +
      `yarn: warp ${yarn.warpTotalM} m, weft ${yarn.weftTotalM} m`,
  );
  for (const [color, meters] of Object.entries(yarn.warpByColor)) {
    console.log(`    warp ${color}: ${meters} m`);
  }
  for (const [color, meters] of Object.entries(yarn.weftByColor)) {
    console.log(`    weft ${color}: ${meters} m`);
  }
}

function loadDraft(path) {
  const text = readFileSync(path, "utf8");
  if (path.endsWith(".wif")) return parseWif(text, path);
  return JSON.parse(text);
}

function saveDraft(draft, out) {
  if (out.endsWith(".wif")) writeFileSync(out, writeWif(draft));
  else if (out.endsWith(".svg")) writeFileSync(out, renderSvg(draft));
  else writeFileSync(out, JSON.stringify(draft, null, 2) + "\n");
  console.log(`wrote ${out}`);
}

const args = parseArgs(process.argv.slice(2));
const command = args._[0];

try {
  if (command === "patterns") {
    console.log(Object.keys(PATTERNS).join("\n"));
  } else if (command === "generate") {
    const patternName = args.pattern ?? "twill";
    const generator = PATTERNS[patternName];
    if (!generator) {
      throw new Error(`unknown pattern "${patternName}"; try: ${Object.keys(PATTERNS).join(", ")}`);
    }
    const ends = num(args.ends, 64);
    const picks = num(args.picks, 64);
    const warpPalette = (args.warp ?? "#1d3557,#457b9d").split(",");
    const weftPalette = (args.weft ?? "#f1faee").split(",");
    const warpColors =
      args["color-order"] === "fibonacci"
        ? fibonacciStripes(warpPalette, ends)
        : stripeOrder(warpPalette.map((c) => [c, num(args.stripe, 4)]), ends);
    const weftColors = stripeOrder(weftPalette.map((c) => [c, num(args.stripe, 4)]), picks);
    const draft = generator({
      ends,
      picks,
      shafts: num(args.shafts, undefined),
      up: num(args.up, undefined),
      step: num(args.step, undefined),
      rule: num(args.rule, undefined),
      seed: num(args.seed, undefined),
      warpColors,
      weftColors,
    });
    report(draft);
    if (args.show) console.log("\n" + renderText(draft));
    if (args.out) saveDraft(draft, args.out);
  } else if (command === "analyze") {
    if (!args._[1]) throw new Error("usage: heddle analyze <draft.json|draft.wif>");
    report(loadDraft(args._[1]));
  } else if (command === "render") {
    if (!args._[1] || !args.out) throw new Error("usage: heddle render <draft> --out <file.svg>");
    saveDraft(loadDraft(args._[1]), args.out);
  } else if (command === "sett") {
    const result = settFromWraps(num(args.wraps, 16), args.structure ?? "twill");
    console.log(
      `${result.structure}: ${result.wrapsPerCm} wraps/cm -> sett ${result.endsPerCm} ends/cm ` +
        `(${result.endsPerInch} epi)`,
    );
  } else {
    console.log(
      [
        "heddle: a weaving draft engine",
        "",
        "commands:",
        "  patterns                     list pattern generators",
        "  generate --pattern NAME      build a draft (add --out file.wif|.svg|.json, --show for ASCII)",
        "  analyze <draft>              floats, warnings, yarn usage",
        "  render <draft> --out f.svg   render the drawdown as SVG",
        "  sett --wraps N               sett recommendation from wraps per cm",
        "",
        "generate options: --ends --picks --shafts --up --step --rule --seed",
        "                  --warp #hex,#hex --weft #hex --stripe N --color-order fibonacci",
      ].join("\n"),
    );
    if (command) process.exitCode = 1;
  }
} catch (error) {
  console.error(`error: ${error.message}`);
  process.exitCode = 1;
}
