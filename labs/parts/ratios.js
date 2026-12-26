// Integer molar parts in the order the two compounds appear in the answer.
// A tube has no intrinsic gain. Only the ratio of the two amounts matters.
export const ratios = [[1, 4], [1, 3], [1, 2], [2, 3], [1, 1], [3, 2], [2, 1], [3, 1], [4, 1]];

export function weightedGroups(sample, parts) {
  return sample.groups.map(group => ({ ...group, weight: parts }));
}

export const ratioKeys = ratios.map(pair => pair.join(":"));
export const area = g => g.h * (g.weight ?? 1);

// Use one peak from each substance to work out the ratio after a guess.
// Prefer a well separated group where possible, even if another is taller.
export function diagnostic(groups, all) {
  const gap = g => Math.min(...all.filter(other => other !== g).map(other => Math.abs(other.ppm - g.ppm)));
  return groups.reduce((best, g) => gap(g) > gap(best) ? g : best);
}
