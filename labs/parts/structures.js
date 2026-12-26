// Bonds use a 22 × 13 zigzag. Leave a gap at each explicit atom.
const atom = (x, y, symbol = "O") =>
  `<text x="${x}" y="${y}" dy=".35em" text-anchor="middle" font-family="Arial, sans-serif" font-size="15" font-weight="600" fill="${symbol === "H" ? "currentColor" : "var(--accent)"}">${symbol}</text>`;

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

// Number the six vertices clockwise. Use the same points for the bonds
// and their assignments, including the bent tails of the two ethyl groups.
function benzene(substituted, radius, { centre = 60, start = 180, ethyl = false } = {}) {
  const round = v => Number(v.toFixed(2));
  const point = (i, r, x = centre, y = 32) => {
    const angle = (start + 60 * i) * Math.PI / 180;
    return [round(x + r * Math.cos(angle)), round(y + r * Math.sin(angle))];
  };
  const ring = Array.from({ length: 6 }, (_, i) => point(i, radius));
  const path = points => "M" + points.map(p => p.join(" ")).join("L");
  const inside = i => point(i, radius - 4.5);
  let drawing = bonds(path([...ring, ring[0]]));
  for (const i of [1, 3, 5]) drawing += bonds(path([inside(i), inside(i + 1)]));
  const sites = [ring.filter((_, i) => !substituted.includes(i))];
  for (const i of substituted) {
    const end = point(i, 2 * radius);
    (sites[1] ??= []).push(end);
    drawing += bonds(path([ring[i], end]));
    if (ethyl) {
      const tip = point(i + 1, radius, ...end);
      (sites[2] ??= []).push(tip);
      drawing += bonds(path([end, tip]));
    }
  }
  return { drawing, sites };
}

const rings = {
  benzene: benzene([], 25),
  "p-xylene": benzene([0, 3], 25),
  mesitylene: benzene([0, 2, 4], 16, { centre: 68 }),
  durene: benzene([1, 2, 4, 5], 22, { start: -90 }),
  "p-diethylbenzene": benzene([0, 3], 21, { ethyl: true }),
};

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
  pinacolone: bonds("M26 56L39 33H66H92M66 33V7M66 33V59M38 35L28 18M41 33L31 16") + atom(26, 10),

  "dimethyl-ether": bonds("M38 23L52 31M68 31L82 23") + atom(60, 36),
  methoxyethane: bonds("M26 26L40 34M56 34L70 26L92 39") + atom(48, 39),
  "diethyl-ether": bonds("M16 39L38 26L52 34M68 34L82 26L104 39") + atom(60, 39),
  "diisopropyl-ether": bonds("M16 49L38 36L52 44M38 36V11M68 44L82 36L104 49M82 36V11") + atom(60, 49),
  mtbe: place(27, 32, bonds("M0 0L14 8M30 8L44 0" + tert) + atom(22, 13)),

  dichloromethane: bonds("M44 33L60 23L76 33") + atom(35, 38, "Cl") + atom(85, 38, "Cl"),
  chloroethane: bonds("M36 39L60 25L76 34") + atom(85, 39, "Cl"),
  "2-chloropropane": bonds("M38 53L60 40L82 53M60 40V23") + atom(60, 14, "Cl"),
  "1-2-dichloroethane": bonds("M31 34L47 25L73 39L89 30") + atom(22, 39, "Cl") + atom(98, 25, "Cl"),
  "1-1-dichloroethane": bonds("M37 32H63L72 16M63 32L72 48") + atom(78, 8, "Cl") + atom(78, 56, "Cl"),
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
  pinacolone: [[[26, 56]], [[66, 7], [92, 33], [66, 59]]],

  "dimethyl-ether": [[[38, 23], [82, 23]]],
  methoxyethane: [[[70, 26]], [[26, 26]], [[92, 39]]],
  "diethyl-ether": [[[38, 26], [82, 26]], [[16, 39], [104, 39]]],
  "diisopropyl-ether": [[[38, 36], [82, 36]], [[16, 49], [38, 11], [82, 11], [104, 49]]],
  mtbe: [[[27, 32]], [[58, 10], [93, 19], [84, 54]]],

  dichloromethane: [[[60, 23]]],
  chloroethane: [[[60, 25]], [[36, 39]]],
  "2-chloropropane": [[[60, 40]], [[38, 53], [82, 53]]],
  "1-2-dichloroethane": [[[47, 25], [73, 39]]],
  "1-1-dichloroethane": [[[63, 32]], [[37, 32]]],
};

export function structure(id, focus) {
  if (!Object.hasOwn(diagrams, id) && !Object.hasOwn(rings, id)) throw new RangeError(`Unknown molecule ${id}`);
  const drawing = rings[id]?.drawing ?? diagrams[id];
  const points = Number.isInteger(focus) && (rings[id]?.sites ?? sites[id])[focus];
  const radius = id.endsWith("-formate") && focus === 0 ? 9.5 : 7.5;
  const halos = points ? points.map(([x, y]) =>
    `<circle cx="${x}" cy="${y}" r="${radius}" fill="var(--blue)" fill-opacity=".25" stroke="var(--blue)" stroke-width="1.8"/>`
  ).join("") : "";
  // The outer methyl groups can be closer to the viewBox edge than the radius.
  return `<svg viewBox="0 0 120 64" class="molecule" aria-hidden="true" fill="none"${halos ? ' overflow="visible"' : ""}>${halos}${drawing}</svg>`;
}
