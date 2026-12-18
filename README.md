# heddle

A weaving draft engine. Design cloth the way a shaft loom actually makes
it (threading, tie-up, treadling), generate classic structures and one
algorithmic guest, check whether the cloth will snag and how much yarn it
eats, and export WIF, the interchange format real loom software opens.
Zero dependencies, zero API keys, zero build step.

For the full internals (draft model, structure math, float analysis, WIF
subset, what the tests do and do not prove), see
[ARCHITECTURE.md](ARCHITECTURE.md).

## Why this exists

A woven cloth is a program. The threading is a lookup table from warp ends
to shafts, the tie-up is a boolean matrix, the treadling is an instruction
stream, and the drawdown (the cloth) is what falls out when you run it.
Weavers have been writing these programs for centuries, and the structures
have real math in them: satin only works when its step is coprime with the
shaft count, twill diagonals are modular arithmetic, and a point draw is a
mirrored sequence. Heddle implements that model directly, then adds a
cellular automaton that slips the phase of a point twill treadling, so rule
30 and rule 90 become cloth.

## Quick start

Requires Node 18 or newer. Nothing to install.

```bash
# Interactive draft editor (click the grids to edit the draft)
node server.js
# then open http://localhost:4173

# Generate a cloth and see its analysis
node bin/heddle.js generate --pattern cellular-twill --rule 30 --seed 7 --show

# Export for real loom software, or as an image
node bin/heddle.js generate --pattern point-twill --shafts 8 \
  --color-order fibonacci --warp "#264653,#2a9d8f,#e9c46a" --weft "#14213d" \
  --out my-cloth.wif
node bin/heddle.js generate --pattern satin --shafts 8 --step 3 --out satin.svg

# Analyze a draft from anywhere (WIF or JSON)
node bin/heddle.js analyze examples/point-twill.wif

# Sett recommendation from yarn wraps
node bin/heddle.js sett --wraps 16 --structure twill

# Tests and the scripted demo
npm test
bash demo.sh
```

## What it does

- **Structures**: plain weave, basket weave, twill (any shaft count, any
  lift), point twill diamonds, warp-faced satin with the coprime-step rule
  enforced, and cellular twill (Wolfram rules 0 to 255 steering treadling
  phase slips, deterministic from a seed).
- **Color orders**: stripe sequences and Fibonacci stripe widths, kept
  independent of structure the way weavers think about them.
- **Analysis**: float report (longest warp and weft floats, histograms,
  snag warnings), yarn usage per color in meters including crimp and loom
  waste, and sett recommendations from wraps per centimeter.
- **Interchange**: WIF 1.1 writer and parser (round-trips exactly, expands
  ranges, tolerates comments), SVG rendering with run merging, ASCII
  drawdown for terminals, PNG export from the editor.
- **Editor**: live drawdown canvas plus clickable threading, tie-up, and
  treadling grids. Editing any grid redraws the cloth and the stats
  immediately. The browser imports the same `src/` modules as the CLI and
  tests, served as-is with no bundler.

## Tech stack

Vanilla JavaScript ES modules on Node 18+, `node:test` for the suite, a
zero-dependency static server, and canvas for the editor. The engine
modules (`src/`) have no Node imports, so they run unchanged in the
browser.

## What a recruiter should notice

The domain model is the real one: a draft is three small data structures
and the cloth is a pure function of them, which is why the same engine
powers a CLI, a test suite, and a click-to-edit web UI with no duplicated
logic. The interesting constraints are enforced where they belong (satin
rejects steps that would collapse into a twill line, with the reason in
the error), and the output speaks WIF, the standard format, so the tool
interoperates with the ecosystem instead of being a closed demo. The
cellular treadling is the playful part, but it is still deterministic:
rule, shafts, and seed reproduce a cloth exactly.
