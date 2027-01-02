// The light that meets the end of a fibre: beams of a few shapes, dirt in their way, and how much of each pattern they feed.
// exp(iωt−iβz), SI units, x to the right and y up on the end, with the middle of the core at 0.

const TAU = 2*Math.PI;
const positive = x => Number.isFinite(x) && x > 0;
export const SHAPES = ["round", "lobes", "ring", "flat"];
const FLAT = 10; // the power of r/w in the exponent of a beam with a flat top
const FLATNESS = TAU/FLAT*2**(-2/FLAT)*4.590843711998803; // ∫exp(−2sᵖ)dA = (2π/p)2^(−2/p)Γ(2/p)

/**
 * A beam of power 1 on the end of the fibre. `waist` has its two 1/e² radii where it is narrowest, the first along `turn` in radians from x. `at` is its middle,
 * `tilt` the angles of its way in against the axis of the fibre, and `focus` how far behind the end it is narrowest: a beam that comes to its focus before it has that below 0.
 * `round` is a Gaussian, `lobes` has two halves of opposite sign, `ring` is dark in the middle with a phase that turns once about it, and `flat` is even inside its radius.
 * Gives { light, half }: light(x, y, out) writes the real and the imaginary part, and nothing that counts lies further than `half` from its middle.
 */
export function beam({shape = "round", waist, turn = 0, at = [0, 0], tilt = [0, 0], focus = 0, wavelength}) {
  const [a, b] = waist;
  if (!SHAPES.includes(shape) || ![a, b, wavelength].every(positive) || ![turn, focus, ...at, ...tilt].every(Number.isFinite)) throw new RangeError("Use a known shape and finite sizes above 0");
  const k = TAU/wavelength, [c, s] = [Math.cos(turn), Math.sin(turn)], [px, py] = tilt.map(angle => k*Math.sin(angle));
  const way = [a, b].map(w0 => {
    if (shape === "flat") return {w:w0, bend:0, gouy:0};
    const range = Math.PI*w0*w0/wavelength, z = -focus; // from the waist to the end
    return {w:w0*Math.hypot(1, z/range), bend:k*z/(2*(z*z+range*range)), gouy:Math.atan2(z, range)};
  });
  const [U, V] = way, size = Math.sqrt((shape === "flat" ? 1/FLATNESS : 2/Math.PI)/(U.w*V.w)), turns = way.map(({gouy}) => [Math.cos(gouy), Math.sin(gouy)]);
  return {
    half:Math.max(U.w, V.w)*{round:3.4, lobes:3.9, ring:3.9, flat:1.5}[shape], widths:[U.w, V.w],
    light(x, y, out) {
      x -= at[0]; y -= at[1];
      const u = (c*x+s*y)/U.w, v = (c*y-s*x)/V.w, far = u*u+v*v;
      const e = size*Math.exp(shape === "flat" ? -(far**(FLAT/2)) : -far), phase = -(px*x+py*y)-U.bend*(u*U.w)**2-V.bend*(v*V.w)**2;
      let re = 1, im = 0;
      if (shape === "lobes") [re, im] = [2*u*turns[0][0], 2*u*turns[0][1]];
      else if (shape === "ring") [re, im] = [Math.SQRT2*(u*turns[0][0]-v*turns[1][1]), Math.SQRT2*(u*turns[0][1]+v*turns[1][0])];
      const [p, q] = [Math.cos(phase), Math.sin(phase)];
      out[0] = e*(re*p-im*q);
      out[1] = e*(re*q+im*p);
    },
  };
}

const GREASE = 1.47; // index of skin oil, near that of glycerine
/**
 * What dirt on the end does to light: `specks` are { kind, x, y, r } with kind "dust", which stops it, or "grease", a smear up to `thick` high that only delays it.
 * Gives a function of x and y that writes the factor for the field, and is null for a clean end.
 */
export function veil(specks, wavelength) {
  if (!specks.length) return null;
  const k = TAU/wavelength*(GREASE-1);
  return (x, y, out) => {
    let size = 1, phase = 0;
    for (const {kind, x:cx, y:cy, r, thick = 1.5e-6} of specks) {
      const u = (x-cx)/r, v = (y-cy)/r, far = u*u+v*v;
      if (kind === "dust") { if (far < 1.15) size *= Math.sqrt(Math.min(1, Math.max(0, (Math.sqrt(far)-0.93)/0.14))); } // an edge over which the power rises evenly, so that it hardly matters how the grid lies on it
      else if (far < 1) phase -= k*thick*(1-far)**2*(1+0.5*Math.sin(7*u+3*v)*Math.cos(5*v-2*u+1));
    }
    out[0] = size*Math.cos(phase);
    out[1] = size*Math.sin(phase);
  };
}

/** The patterns on `count` steps of the radius out to `reach` core radii, each scaled to power 1. Worked out once, it serves every beam. */
export function tabulate(all, {reach, count = 384}) {
  const step = reach/count;
  return {step, count, reach, all:all.map(its => {
    const size = 1/Math.sqrt(its.norm*(its.l ? Math.PI : TAU)), list = Float64Array.from({length:count+2}, (_, i) => i > count ? 0 : its.at(Math.max(i*step, 1e-9))*size);
    return {l:its.l, list};
  })};
}

/**
 * How a beam splits over the patterns of a fibre. `table` comes from tabulate(). For each pattern it gives the amplitudes [re, im] of its two directions: `c` goes as cos lφ and `s` as sin lφ,
 * with φ from y towards x. Their squares add up to the share of the beam that the fibre holds; `passed` is the share that gets past the dirt.
 * It sums over a square grid: each cell goes to the two nearest radii of the table, and only then to the patterns, so that hundreds of them cost little more than one.
 */
export function take(table, {radius}, its, {at, dirt = null, cells = 200}) {
  const {step, count, all} = table, most = all.reduce((v, {l}) => Math.max(v, l), 0), wide = most+1, rings = new Float64Array(4*wide*(count+2));
  const d = 2*its.half/cells, out = [0, 0], cut = [1, 0];
  let sent = 0, passed = 0;
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const x = at[0]-its.half+(i+0.5)*d, y = at[1]-its.half+(j+0.5)*d;
    its.light(x, y, out);
    let [re, im] = out;
    sent += re*re+im*im;
    if (dirt) { dirt(x, y, cut); [re, im] = [re*cut[0]-im*cut[1], re*cut[1]+im*cut[0]]; }
    passed += re*re+im*im;
    const r = Math.hypot(x, y), place = r/radius/step, low = Math.floor(place);
    if (low >= count) continue;
    const part = place-low, [C, S] = r > 0 ? [y/r, x/r] : [1, 0];
    let [p, q] = [1, 0];
    for (let l = 0, n = 4*wide*low, o = n+4*wide; l < wide; l++, n += 4, o += 4) {
      const [a, b, e, f] = [re*p, im*p, re*q, im*q];
      rings[n] += a*(1-part); rings[n+1] += b*(1-part); rings[n+2] += e*(1-part); rings[n+3] += f*(1-part);
      rings[o] += a*part; rings[o+1] += b*part; rings[o+2] += e*part; rings[o+3] += f*part;
      [p, q] = [p*C-q*S, q*C+p*S];
    }
  }
  const scale = d/radius/Math.sqrt(sent);
  return {passed:passed/sent, amounts:all.map(({l, list}) => {
    const sum = [0, 0, 0, 0];
    for (let i = 0; i <= count; i++) for (let k = 0, n = 4*(wide*i+l); k < 4; k++) sum[k] += list[i]*rings[n+k];
    return {c:[sum[0]*scale, sum[1]*scale], s:l ? [sum[2]*scale, sum[3]*scale] : [0, 0]};
  })};
}
