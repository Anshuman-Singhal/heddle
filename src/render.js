// SVG rendering of the drawdown, with horizontal run merging so a
// 200x200 cloth stays a small file instead of 40,000 rect elements.

import { clothColors } from "./draft.js";

export function renderSvg(draft, { cell = 10, title } = {}) {
  const colors = clothColors(draft);
  const picks = colors.length;
  const ends = colors[0].length;
  const rects = [];
  for (let pick = 0; pick < picks; pick++) {
    // Woven cloth reads bottom-up: pick 0 is the first row woven, at the
    // bottom. Flip so the SVG matches how the cloth comes off the loom.
    const y = (picks - 1 - pick) * cell;
    let runStart = 0;
    for (let end = 1; end <= ends; end++) {
      if (end === ends || colors[pick][end] !== colors[pick][runStart]) {
        rects.push(
          `<rect x="${runStart * cell}" y="${y}" width="${(end - runStart) * cell}" ` +
            `height="${cell}" fill="${colors[pick][runStart]}"/>`,
        );
        runStart = end;
      }
    }
  }
  const label = title ?? draft.name;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ends * cell}" height="${picks * cell}" ` +
      `viewBox="0 0 ${ends * cell} ${picks * cell}" role="img" aria-label="${label}">`,
    `<title>${label}</title>`,
    ...rects,
    "</svg>",
    "",
  ].join("\n");
}

// Plain-text drawdown for terminals: # is warp up, . is weft up.
export function renderText(draft) {
  return draft.treadling
    .map((treadle) => {
      const lifted = draft.tieUp[treadle];
      return draft.threading.map((shaft) => (lifted[shaft] ? "#" : ".")).join("");
    })
    .reverse()
    .join("\n");
}
