// Bonds use a 22 × 13 zigzag. Leave a gap at each explicit atom.
const atom = (x, y, symbol = "O") =>
  `<text x="${x}" y="${y}" dy=".35em" text-anchor="middle" font-family="Arial, sans-serif" font-size="15" font-weight="600" fill="${symbol === "O" ? "var(--accent)" : "currentColor"}">${symbol}</text>`;

const bonds = d => `<path d="${d}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
const place = (x, y, drawing) => `<g transform="translate(${x} ${y})">${drawing}</g>`;

// The carbonyl carbon is at the origin. Its oxygen points upwards.
const carbonyl = bonds("M-2 1V-16M2 1V-16") + atom(0, -25);
const methyl = "M0 0L-22 13";
const ethyl = methyl + "L-44 0";
const formyl = "M0 0L-14 8";
const tert = "M44 0L31 -22M44 0L66 -13M44 0L57 22";

function ester(x, left, branches = "") {
  const h = left === formyl ? atom(-22, 13, "H") : "";
  const chain = left + "M0 0L14 8M30 8L44 0" + branches;
  return place(x, branches === tert ? 36 : 38, carbonyl + h + bonds(chain) + atom(22, 13));
}

const diagrams = {
  "ethyl-acetate": ester(38, methyl, "L66 13"),
  "methyl-acetate": ester(49, methyl),
  "isopropyl-acetate": ester(38, methyl, "L66 13M44 0V-25"),
  "tert-butyl-acetate": ester(38, methyl, tert),
  "methyl-propanoate": ester(60, ethyl),
  "ethyl-propanoate": ester(49, ethyl, "L66 13"),
  "methyl-formate": ester(52, formyl),
  "ethyl-formate": ester(41, formyl, "L66 13"),

  acetone: place(60, 41, carbonyl + bonds(methyl + "M0 0L22 13")),
  "butan-2-one": place(49, 41, carbonyl + bonds(methyl + "M0 0L22 13L44 0")),
  "pentan-3-one": place(60, 41, carbonyl + bonds(ethyl + "M0 0L22 13L44 0")),
  "3-methylbutan-2-one": bonds("M36 56L49 33H76L89 10M76 33L89 56M48 35L38 18M51 33L41 16") + atom(36, 10),

  "diethyl-ether": bonds("M16 39L38 26L52 34M68 34L82 26L104 39") + atom(60, 39),
  mtbe: place(27, 32, bonds("M0 0L14 8M30 8L44 0" + tert) + atom(22, 13)),
  "p-xylene": bonds("M10 32H35L47.5 10.35H72.5L85 32L72.5 53.65H47.5L35 32M85 32H110"
    + "M50 14.5H70M80 32L70 49.5M50 49.5L40 32"),
};

// In the chemical shift order of samples.js, mark the carbon carrying each
// set of protons, or the explicit H in a formate. Coordinates are in the
// outer viewBox so the bond drawing can sit in front of every highlight.
const sites = {
  "ethyl-acetate": [[[82, 38]], [[16, 51]], [[104, 51]]],
  "methyl-acetate": [[[93, 38]], [[27, 51]]],
  "isopropyl-acetate": [[[82, 38]], [[16, 51]], [[82, 13], [104, 51]]],
  "tert-butyl-acetate": [[[16, 49]], [[69, 14], [104, 23], [95, 58]]],
  "methyl-propanoate": [[[104, 38]], [[38, 51]], [[16, 38]]],
  "ethyl-propanoate": [[[93, 38]], [[27, 51]], [[115, 51]], [[5, 38]]],
  "methyl-formate": [[[30, 51]], [[96, 38]]],
  "ethyl-formate": [[[19, 51]], [[85, 38]], [[107, 51]]],

  acetone: [[[38, 54], [82, 54]]],
  "butan-2-one": [[[71, 54]], [[27, 54]], [[93, 41]]],
  "pentan-3-one": [[[38, 54], [82, 54]], [[16, 41], [104, 41]]],
  "3-methylbutan-2-one": [[[76, 33]], [[36, 56]], [[89, 10], [89, 56]]],

  "diethyl-ether": [[[38, 26], [82, 26]], [[16, 39], [104, 39]]],
  mtbe: [[[27, 32]], [[58, 10], [93, 19], [84, 54]]],
  "p-xylene": [
    [[47.5, 10.35], [72.5, 10.35], [47.5, 53.65], [72.5, 53.65]],
    [[10, 32], [110, 32]],
  ],
};

export function structure(id, focus) {
  if (!Object.hasOwn(diagrams, id)) throw new RangeError(`Unknown molecule ${id}`);
  const points = Number.isInteger(focus) && sites[id][focus];
  const radius = id.endsWith("-formate") && focus === 0 ? 9.5 : 7.5;
  const halos = points ? points.map(([x, y]) =>
    `<circle cx="${x}" cy="${y}" r="${radius}" fill="var(--blue)" fill-opacity=".25" stroke="var(--blue)" stroke-width="1.8"/>`
  ).join("") : "";
  // The outer methyl groups can be closer to the viewBox edge than the radius.
  return `<svg viewBox="0 0 120 64" class="molecule" aria-hidden="true" fill="none"${halos ? ' overflow="visible"' : ""}>${halos}${diagrams[id]}</svg>`;
}
