// A round glass fibre with a step in its index, or one that falls off as a parabola towards the edge of the core: which patterns of light it holds, and how each travels. exp(iωt−iβz), SI units.
// The patterns are those of weak guidance, LP: one cross-polarised component ψ(r)cos(lφ). fundamental() has the exact vector wave to check them by.
import {besselJ, besselK} from "./bessel.js";

const C = 299792458, TAU = 2*Math.PI;
const positive = x => Number.isFinite(x) && x > 0;

/** Index of fused silica at 20 °C, I. H. Malitson, J. Opt. Soc. Am. 55, 1205 (1965), fitted from 0.21 to 3.71 μm. */
export function silica(wavelength) {
  const s = (wavelength*1e6)**2;
  if (!(s >= 0.21**2 && s <= 3.71**2)) throw new RangeError("The fit to fused silica holds from 0.21 to 3.71 μm");
  return Math.sqrt(1+0.6961663*s/(s-0.0684043**2)+0.4079426*s/(s-0.1162414**2)+0.8974794*s/(s-9.896161**2));
}

/**
 * The fibre at one wavelength. `aperture` is √(n₁²−n₂²) in the middle, and the cladding is fused silica unless its index is given. With `graded` the
 * square of the index falls as 1−R² from the middle to the edge of the core, and otherwise it is the same all over the core.
 */
export function fibre({radius, aperture, wavelength, graded = false, cladding = silica(wavelength)}) {
  if (![radius, aperture, wavelength, cladding].every(positive) || cladding < 1) throw new RangeError("Use positive sizes and an index of at least 1");
  const k = TAU/wavelength;
  return {radius, aperture, wavelength, graded, k, cladding, core:Math.hypot(cladding, aperture), V:k*radius*aperture};
}

/** Root of f between a and b, where it changes its sign once. */
function root(f, a, b) {
  let low = f(a);
  for (let turn = 0; turn < 200; turn++) {
    const c = (a+b)/2;
    if (c <= a || c >= b) break;
    const v = f(c);
    if (v === 0) return c;
    if ((v > 0) === (low > 0)) [a, low] = [c, v]; else b = c;
  }
  return (a+b)/2;
}
const LARGEST = 60; // the most V that is taken
const crossings = [];
/** Zeros of J_l up to a limit, 0 itself left out. */
function zeros(l, limit) {
  if (!crossings[l]) {
    const f = x => besselJ(l, x)[l], all = crossings[l] = [];
    for (let a = Math.max(l, 0.5), step = 0.5; a < LARGEST; a += step) if (f(a)*f(a+step) < 0) all.push(root(f, a, a+step));
  }
  return crossings[l].filter(x => x <= limit);
}

/** uJ₍ₗ₊₁₎/Jₗ = wK₍ₗ₊₁₎/Kₗ, cleared of its poles. */
function match(l, V) {
  return u => {
    const w = Math.sqrt(Math.max(1e-300, (V-u)*(V+u))), J = besselJ(l+1, u);
    if (w < 1e-7) return u*J[l+1]-(l ? 2*l : 0)*J[l];
    const K = besselK(l+1, w);
    return u*J[l+1]-w*K[l+1]/K[l]*J[l];
  };
}

/** Every LP pattern a fibre of normalised frequency V holds, in the order of their cutoffs: l, m, the u and w of its field, b = (w/V)², and the V where it starts. */
export function patterns(V, graded = false) {
  if (!positive(V) || V > LARGEST) throw new RangeError("Use 0 < V ≤ 60");
  const all = [];
  if (graded) {
    for (let l = 0; starts(l)[0] < V; l++) for (let m = 1, its = starts(l); its[m-1] < V; m++) all.push(lone(V, l, m, true));
    return all.sort((a, b) => a.cutoff-b.cutoff || a.l-b.l);
  }
  for (let l = 0; ; l++) {
    // LP_lm starts where J₍ₗ₋₁₎ has its mth zero, and for l = 0 the first of them is at 0.
    const begins = l ? zeros(l-1, V) : [0, ...zeros(1, V)], ends = zeros(l, V);
    if (!begins.length) break;
    begins.forEach((cutoff, i) => {
      if (cutoff >= V) return;
      all.push(solve(V, l, i+1, cutoff, ends[i] ?? V));
    });
  }
  return all.sort((a, b) => a.cutoff-b.cutoff || a.l-b.l);
}
const solve = (V, l, m, cutoff, stop) => pattern(V, l, m, root(match(l, V), cutoff || 1e-9*V, Math.min(stop, V*(1-4e-16))), cutoff); // w stays above 0
/** One pattern alone at V, which has to be above its start. */
export function lone(V, l, m, graded = false) {
  if (graded) {
    if (!(V > starts(l)[m-1] && V <= LARGEST)) throw new RangeError("The fibre doesn't hold this pattern");
    return bowl(V, l, m, starts(l)[m-1]);
  }
  const cutoff = l ? zeros(l-1, LARGEST)[m-1] : m > 1 ? zeros(1, LARGEST)[m-2] : 0;
  if (!(V > cutoff && V <= LARGEST)) throw new RangeError("The fibre doesn't hold this pattern");
  return solve(V, l, m, cutoff, zeros(l, LARGEST)[m-1] ?? V);
}
/** The l = 0, m = 1 pattern alone. It has no cutoff. */
export const first = (V, graded = false) => lone(V, 0, 1, graded);

function pattern(V, l, m, u, cutoff) {
  const w = Math.sqrt((V-u)*(V+u)), J = besselJ(l+2, u), K = besselK(l+2, w);
  const before = (list, sign) => l ? list[l-1] : sign*list[1]; // J₋₁ = −J₁ and K₋₁ = K₁
  // ∫ψ²RdR inside and outside, with ψ = 1 at the edge.
  const inside = (1-before(J, -1)*J[l+1]/J[l]**2)/2, outside = (before(K, 1)*K[l+1]/K[l]**2-1)/2;
  return {
    name:`LP${l}${m}`, l, m, u, w, V, cutoff, b:(w/V)**2, inCore:inside/(inside+outside), norm:inside+outside,
    /** ψ at a radius R counted in core radii, 1 at the edge of the core. */
    at:R => R <= 1 ? besselJ(l, u*R)[l]/J[l] : besselK(l, w*R)[l]/K[l]*Math.exp(w*(1-R)),
  };
}

// --- a core whose index falls off as a parabola ---
// Inside, ψ = Rˡexp(−VR²/2)M(a, l+1, VR²) with Kummer's function and a = (l+1)/2−u²/(4V). Outside it is Kₗ as ever.
const kummer = (a, c, x) => { let v = 1, sum = 1; for (let n = 0; n < 1000 && Math.abs(v) > 1e-18*Math.abs(sum); n++) sum += v *= (a+n)*x/((c+n)*(n+1)); return sum; };
/** What is zero where the two sides join: R dψ/dR inside less the same outside, over ψ outside, times exp(V/2). `w2` is w², which is 0 at the start of a pattern. */
function join(V, l, w2) {
  const a = (l+1)/2-(V*V-w2)/(4*V), M = kummer(a, l+1, V), w = Math.sqrt(w2);
  let outer = 2*l;
  if (w > 1e-9) { const K = besselK(l+1, w); outer = w*K[l+1]/K[l]; }
  return (outer-V)*M+2*V*a/(l+1)*kummer(a+1, l+2, V);
}
const begun = [];
/** The V at which each graded pattern with l lines through the middle starts, in order. */
function starts(l) {
  if (!begun[l]) {
    const f = V => join(V, l, 0), all = begun[l] = l ? [] : [0], step = 0.25;
    for (let V = Math.max(1, 2*l), low = f(V); V < LARGEST+4; V += step) { const high = f(V+step); if (low*high < 0) all.push(root(f, V, V+step)); low = high; }
    all.push(Infinity);
  }
  return begun[l];
}
function bowl(V, l, m, cutoff) {
  // The patterns of an endless parabola have u² = 2V(2m+l−1), and the cladding moves them down a little, so the mth is found by counting from below.
  const f = square => join(V, l, Math.max(0, V*V-square)), step = V/2, top = V*V*(1-1e-15);
  let a = 2*V*l+V/4, low = f(a), found = 0, square = top;
  while (a < top) {
    const b = Math.min(a+step, top), high = f(b);
    if (low*high < 0 && ++found === m) { square = root(f, a, b); break; }
    [a, low] = [b, high];
  }
  const u = Math.sqrt(square), w = Math.sqrt(Math.max(V*V-square, 1e-24*V*V)), index = (l+1)/2-square/(4*V), edge = kummer(index, l+1, V), K = besselK(l+2, w);
  const at = R => R <= 1 ? R**l*Math.exp(V*(1-R*R)/2)*kummer(index, l+1, V*R*R)/edge : besselK(l, w*R)[l]/K[l]*Math.exp(w*(1-R));
  const parts = Math.max(4, Math.ceil(V/4)), inside = integral(R => at(R)**2*R, 0, 1, parts), lent = integral(R => at(R)**2*R*(1-R*R), 0, 1, parts);
  const outside = ((l ? K[l-1] : K[1])*K[l+1]/K[l]**2-1)/2, norm = inside+outside;
  return {name:`LP${l}${m}`, l, m, u, w, V, cutoff, b:(w/V)**2, inCore:inside/norm, lent:lent/norm, norm, at};
}

/**
 * Group index of a pattern: how much later than light in vacuum a pulse in it arrives. From the wave equation, N = (n₂N₂+NA²Γ)/n, with Γ the mean over the
 * pattern of the profile, 1 in the middle and 0 in the cladding. For a step that is the part of the power in the core. The aperture is taken as the same at all wavelengths.
 */
export function groupIndex(its, {k, cladding, aperture, wavelength}) {
  const h = 1e-4*wavelength, glass = cladding-wavelength*(silica(wavelength-2*h)-8*silica(wavelength-h)+8*silica(wavelength+h)-silica(wavelength+2*h))/(12*h);
  return (cladding*glass+aperture**2*(its.lent ?? its.inCore))/travel(its, {k, cladding, aperture}).index;
}

/** Wavenumber of a pattern in its fibre, in m⁻¹, and its index n = β/k. */
export function travel(its, {k, cladding, aperture}) {
  const index = Math.sqrt(cladding**2+its.b*aperture**2);
  return {beta:k*index, index};
}

/** Exact fundamental mode HE₁₁ of the vector wave equations, without weak guidance. K. Okamoto, Fundamentals of Optical Waveguides, section 3.3. */
export function fundamental(its) {
  const {V, k, radius, core, cladding, aperture} = its, n1 = core**2, n2 = cladding**2;
  const f = u => {
    const w = Math.sqrt((V-u)*(V+u)), J = besselJ(1, u), K = besselK(1, w);
    const outer = -(K[0]/K[1]+1/w)/w; // K₁′/(wK₁)
    const index = n1-(u/(k*radius))**2, both = 1/u**2+1/w**2; // index is (β/k)²
    const mean = (n1+n2)/(2*n1)*outer, split = Math.sqrt(((n1-n2)/(2*n1)*outer)**2+index/n1*both**2);
    return J[0]/u-J[1]*(1/u**2-mean-split);
  };
  const u = root(f, 1e-6*V, Math.min(V*(1-1e-15), 3.8317059702075125)), w = Math.sqrt((V-u)*(V+u));
  return {u, w, b:(w/V)**2, ...travel({b:(w/V)**2}, {k, cladding, aperture})};
}

/** Widths of the LP01 pattern, in metres: `field` is the mode field diameter by Petermann's second definition, as makers give it, and `area` is (∫|ψ|²dA)²/∫|ψ|⁴dA in m². */
export function spot(its, {radius}) {
  if (its.lent !== undefined) { // ∫ψ′²RdR follows from the wave equation
    const fourth = integral(R => its.at(R)**4*R, 0, 1, 8)+integral(s => { const R = 1+s/its.w; return its.at(R)**4*R/its.w; }, 0, 10, 8);
    return {field:2*radius*Math.sqrt(2/(its.V**2*its.lent-its.w**2)), area:TAU*radius**2*its.norm**2/fourth};
  }
  const {u, w} = its, J = besselJ(2, u), K = besselK(2, w);
  // ∫ψ′²RdR, with ψ′ = −uJ₁(uR)/J₀(u) inside and −wK₁(wR)/K₀(w) outside.
  const slope = (u**2*(J[1]**2-J[0]*J[2])/J[0]**2+w**2*(K[0]*K[2]-K[1]**2)/K[0]**2)/2;
  const fourth = integral(R => its.at(R)**4*R, 0, 1, 4)+integral(s => { const R = 1+s/w; return its.at(R)**4*R/w; }, 0, 10, 8);
  return {field:2*radius*Math.sqrt(2*its.norm/slope), area:TAU*radius**2*its.norm**2/fourth};
}
const NODES = [[0.1834346424956498, 0.362683783378362], [0.525532409916329, 0.3137066458778873], [0.7966664774136267, 0.2223810344533745], [0.9602898564975363, 0.1012285362903763]];
/** Gauss and Legendre's rule of 8 points in each of `parts` equal parts. */
export function integral(f, a, b, parts) {
  const h = (b-a)/(2*parts);
  let sum = 0;
  for (let i = 0; i < parts; i++) for (const [x, weight] of NODES) sum += weight*(f(a+h*(2*i+1-x))+f(a+h*(2*i+1+x)));
  return sum*h;
}

/**
 * How a short pulse in LP01 travels: the group index, β₂ in s²/m, β₃ in s³/m and D = −2πcβ₂/λ² in s/m², from β at seven
 * frequencies about the carrier. The glass and the pattern both change with the frequency, and the aperture is taken as the same at all of them.
 */
export function dispersion({radius, aperture, wavelength, graded = false}) {
  const carrier = TAU*C/wavelength, h = 0.008*carrier;
  const beta = Array.from({length:7}, (_, i) => {
    const its = fibre({radius, aperture, graded, wavelength:TAU*C/(carrier+(i-3)*h)});
    return travel(first(its.V, graded), its).beta;
  });
  const sum = (list, over) => list.reduce((s, c, i) => s+c*(beta[i]-beta[3]), 0)/over; // less the middle one, which keeps the digits
  const beta2 = sum([2, -27, 270, -490, 270, -27, 2], 180*h**2);
  return {groupIndex:C*sum([-1, 9, -45, 0, 45, -9, 1], 60*h), beta2, beta3:sum([1, -8, 13, 0, -13, 8, -1], 8*h**3), D:-TAU*C*beta2/wavelength**2};
}

/**
 * Birefringence that a force across a fibre of silica gives it, for a force in N on each metre of its length. Pressed between two plates, a round rod has the stresses f/(πr) and −3f/(πr)
 * in its middle, and the index differs between the two directions by 3.36 × 10⁻¹² for each pascal between them, as Xu and others take it for silica at 1550 nm, 2020.
 */
export const pressed = (force, radius = 62.5e-6) => 3.36e-12*4*force/(Math.PI*radius);

/** Kerr coefficient γ = 2πn₂/(λA) in W⁻¹m⁻¹. n₂ of silica is 2.6 × 10⁻²⁰ m²/W within a tenth or so, G. P. Agrawal, Nonlinear Fiber Optics. */
export const kerr = (area, wavelength, n2 = 2.6e-20) => TAU*n2/(wavelength*area);

/**
 * A round Gaussian spot on the end of the fibre, flat in phase: exp(−|r−r₀|²/width²) at `offset` along x. Gives the amplitude with which
 * it enters each pattern, for a spot of power 1. Their squares add up to what the fibre holds, and the rest leaves through the cladding.
 */
export function launch(all, {radius}, {width, offset = 0}) {
  if (!positive(width) || !Number.isFinite(offset)) throw new RangeError("Use a spot of positive width");
  const s = width/radius, x = Math.abs(offset)/radius, most = Math.max(...all.map(({l}) => l));
  const low = Math.max(0, x-5.5*s), high = x+5.5*s, sums = new Float64Array(all.length);
  // By radius, in parts that end at the edge of the core, and about the circle by the trapezium rule, which is exact to rounding for a ring.
  const cuts = [low, ...(low < 1 && high > 1 ? [1] : []), high];
  const turns = Math.max(48, 2*most+16, Math.ceil(7*Math.sqrt(2*high*x)/s)), angle = Array.from({length:turns+1}, (_, i) => Math.PI*i/turns);
  for (let c = 1; c < cuts.length; c++) {
    const [a, b] = [cuts[c-1], cuts[c]], parts = Math.ceil(Math.max((b-a)/s*2, (b-a)*all.at(-1).V/2, 2)), h = (b-a)/(2*parts);
    for (let i = 0; i < parts; i++) for (const [node, weight] of NODES) for (const R of [a+h*(2*i+1-node), a+h*(2*i+1+node)]) {
      const ring = new Float64Array(most+1), size = Math.exp(-(((R-x)/s)**2));
      angle.forEach((phi, j) => {
        const v = Math.exp(-4*R*x/s**2*Math.sin(phi/2)**2)*(j === 0 || j === turns ? 0.5 : 1);
        let [p, q] = [1, Math.cos(phi)];
        const two = 2*q;
        for (let l = 0; l <= most; l++) { ring[l] += v*p; [p, q] = [q, two*q-p]; }
      });
      all.forEach((its, n) => { sums[n] += weight*h*R*size*its.at(R)*ring[its.l]*TAU/turns; });
    }
  }
  const spotPower = Math.PI*s**2/2;
  return Array.from(sums, (v, n) => (offset < 0 && all[n].l%2 ? -1 : 1)*v/Math.sqrt(spotPower*all[n].norm*(all[n].l ? Math.PI : TAU)));
}
