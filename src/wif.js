// WIF (Weaving Information File) reader and writer.
//
// WIF 1.1 is the interchange format every weaving program speaks: an INI
// style text file with sections for threading, tie-up, treadling, and
// colors, all 1-based. Writing it means a draft designed here opens in
// Fiberworks, WeavePoint, or a dobby loom controller; reading it means
// drafts from anywhere else can be analyzed here. The parser covers the
// sections this tool emits plus the common variations other programs
// produce (spacing, case, comments, color ranges).

import { makeDraft } from "./draft.js";

const hexToRgb = (hex) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = ([r, g, b]) =>
  "#" +
  [r, g, b]
    .map((v) => Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, "0"))
    .join("");

export function writeWif(draft) {
  const palette = [...new Set([...draft.warpColors, ...draft.weftColors])];
  const colorIndex = (hex) => palette.indexOf(hex) + 1;
  const lines = [];
  const section = (name, entries) => {
    lines.push(`[${name}]`, ...entries, "");
  };

  section("WIF", ["Version=1.1", "Date=December 18, 2026", "Developers=heddle", "Source Program=heddle"]);
  section("CONTENTS", [
    "COLOR PALETTE=yes",
    "COLOR TABLE=yes",
    "WEAVING=yes",
    "WARP=yes",
    "WEFT=yes",
    "THREADING=yes",
    "TIEUP=yes",
    "TREADLING=yes",
    "WARP COLORS=yes",
    "WEFT COLORS=yes",
  ]);
  section("COLOR PALETTE", [`Entries=${palette.length}`, "Range=0,255"]);
  section(
    "COLOR TABLE",
    palette.map((hex, i) => `${i + 1}=${hexToRgb(hex).join(",")}`),
  );
  section("WEAVING", [
    `Shafts=${draft.shafts}`,
    `Treadles=${draft.treadles}`,
    "Rising Shed=yes",
  ]);
  section("WARP", [`Threads=${draft.threading.length}`]);
  section("WEFT", [`Threads=${draft.treadling.length}`]);
  section(
    "THREADING",
    draft.threading.map((shaft, end) => `${end + 1}=${shaft + 1}`),
  );
  section(
    "TIEUP",
    draft.tieUp.map((row, treadle) => {
      const lifted = row.flatMap((up, shaft) => (up ? [shaft + 1] : []));
      return `${treadle + 1}=${lifted.join(",")}`;
    }),
  );
  section(
    "TREADLING",
    draft.treadling.map((treadle, pick) => `${pick + 1}=${treadle + 1}`),
  );
  section(
    "WARP COLORS",
    draft.warpColors.map((hex, end) => `${end + 1}=${colorIndex(hex)}`),
  );
  section(
    "WEFT COLORS",
    draft.weftColors.map((hex, pick) => `${pick + 1}=${colorIndex(hex)}`),
  );
  return lines.join("\n");
}

function parseSections(text) {
  const sections = {};
  let current = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.split(";")[0].trim();
    if (!line) continue;
    const header = line.match(/^\[(.+)\]$/);
    if (header) {
      current = header[1].trim().toUpperCase();
      sections[current] = {};
      continue;
    }
    const eq = line.indexOf("=");
    if (current && eq > 0) {
      sections[current][line.slice(0, eq).trim().toUpperCase()] = line.slice(eq + 1).trim();
    }
  }
  return sections;
}

// Entries may be "12=3" or ranges "1-24=3". Expand both into an array.
function expandIndexed(section, length, fallback) {
  const out = Array(length).fill(fallback);
  for (const [key, value] of Object.entries(section ?? {})) {
    const range = key.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      for (let i = Number(range[1]); i <= Number(range[2]) && i <= length; i++) {
        out[i - 1] = value;
      }
    } else if (/^\d+$/.test(key)) {
      const i = Number(key);
      if (i >= 1 && i <= length) out[i - 1] = value;
    }
  }
  return out;
}

export function parseWif(text, name = "imported draft") {
  const sections = parseSections(text);
  const weaving = sections["WEAVING"] ?? {};
  const shafts = Number(weaving["SHAFTS"]);
  const treadles = Number(weaving["TREADLES"]);
  const ends = Number(sections["WARP"]?.["THREADS"]);
  const picks = Number(sections["WEFT"]?.["THREADS"]);
  if (!shafts || !treadles || !ends || !picks) {
    throw new Error("not a readable WIF: missing Shafts, Treadles, or thread counts");
  }

  const rangeParts = (sections["COLOR PALETTE"]?.["RANGE"] ?? "0,255")
    .split(",")
    .map(Number);
  const [rangeMin, rangeMax] =
    rangeParts.length === 2 && rangeParts.every(Number.isFinite) && rangeParts[1] > rangeParts[0]
      ? rangeParts
      : [0, 255];
  const scaleComponent = (v) => ((v - rangeMin) / (rangeMax - rangeMin)) * 255;
  const palette = expandIndexed(sections["COLOR TABLE"], 256, null).map((value) => {
    if (!value) return null;
    const parts = value.split(",").map(Number);
    if (parts.length !== 3 || !parts.every(Number.isFinite)) return null;
    return rgbToHex(parts.map(scaleComponent));
  });
  const colorAt = (value, fallback) => palette[Number(value) - 1] ?? fallback;

  const threading = expandIndexed(sections["THREADING"], ends, "1").map(
    (v) => Number(v.split(",")[0]) - 1,
  );
  const treadling = expandIndexed(sections["TREADLING"], picks, "1").map(
    (v) => Number(v.split(",")[0]) - 1,
  );
  const tieUp = expandIndexed(sections["TIEUP"], treadles, "").map((value) => {
    const lifted = new Set(
      value
        .split(",")
        .map((v) => Number(v.trim()) - 1)
        .filter((v) => v >= 0),
    );
    return Array.from({ length: shafts }, (_, shaft) => lifted.has(shaft));
  });
  const warpColors = expandIndexed(sections["WARP COLORS"], ends, "1").map((v) =>
    colorAt(v, "#1d3557"),
  );
  const weftColors = expandIndexed(sections["WEFT COLORS"], picks, "1").map((v) =>
    colorAt(v, "#f1faee"),
  );

  return makeDraft({ name, shafts, treadles, threading, tieUp, treadling, warpColors, weftColors });
}
