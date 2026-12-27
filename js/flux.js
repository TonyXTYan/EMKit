// Cartesian SI fields at one instant. Outward normals on the min/max faces
// point along the negative/positive coordinate axes. See js/README.md.
import { projectedAngle } from "./solid-angle.js";
export { rectangleSolidAngle } from "./solid-angle.js";

export const epsilon0 = 8.8541878128e-12; // F/m, same value as crystals.js
const axes = [0, 1, 2];
const labels = ["xMin", "xMax", "yMin", "yMax", "zMin", "zMax"];

function vector(v, label) {
  if (v?.length !== 3 || !axes.every(i => Number.isFinite(v[i]))) {
    throw new TypeError(label + " must have three finite components");
  }
  return v;
}

function finite(x) {
  if (!Number.isFinite(x)) throw new RangeError("Calculation outside the numeric range");
  return x === 0 ? 0 : x;
}

// Neumaier summation keeps the low-order part when opposing faces nearly
// cancel. It cannot recover detail already lost at a field sample.
function accumulator() {
  let sum = 0, correction = 0;
  return {
    add(x) {
      const next = sum + x;
      correction += Math.abs(sum) >= Math.abs(x) ? (sum-next)+x : (x-next)+sum;
      sum = next;
    },
    value() { return finite(sum + correction); }
  };
}

function total(values) {
  const s = accumulator();
  for (const x of values) s.add(x);
  return s.value();
}

function geometry({min, max}) {
  vector(min, "Minimum");
  vector(max, "Maximum");
  const span = axes.map(i => finite(max[i] - min[i]));
  if (span.some(x => x <= 0)) throw new RangeError("Box must have positive side lengths");
  return {min, max, span};
}

function measure(lengths) {
  const result = lengths.reduce((a, b) => a*b, 1);
  if (!(result > 0 && Number.isFinite(result))) throw new RangeError("Unrepresentable box measure");
  return result;
}

function facesOf(box, integrate) {
  const faces = {};
  for (let f = 0; f < 6; ++f) {
    const i = Math.floor(f/2), sign = f%2 ? 1 : -1;
    const at = sign < 0 ? box.min[i] : box.max[i];
    faces[labels[f]] = finite(integrate(i, (i+1)%3, (i+2)%3, sign, at));
  }
  return {faces, flux:total(Object.values(faces))};
}

// Equal weights on each subinterval. Reject a grid too fine to distinguish
// the interior nodes at this coordinate offset.
function nodes({min, max, span}, panels) {
  if (!Number.isInteger(panels) || panels < 1 || panels > 128)
    throw new RangeError("Use 1 to 128 panels per axis");
  return axes.map(i => {
    const points = [];
    let last = min[i];
    for (let p = 0; p < panels; p++) {
      for (const g of [-1/Math.sqrt(3), 1/Math.sqrt(3)]) {
        const t = (p + (1+g)/2) / panels;
        const x = t < .5 ? min[i] + t*span[i] : max[i] - (1-t)*span[i];
        if (!(last < x && x < max[i])) throw new RangeError("Unresolved quadrature nodes");
        points.push(x);
        last = x;
      }
    }
    return points;
  });
}

/** Integrate field(x,y,z) · n over each face by composite two-point
 * Gauss–Legendre quadrature. E in V/m gives V m, B in T gives Wb. */
export function surfaceFlux(box, field, {panels = 1} = {}) {
  const rect = geometry(box);
  const grid = nodes(rect, panels);
  return facesOf(rect, (i, j, k, sign, at) => {
    const point = [0,0,0], sum = accumulator();
    point[i] = at;
    for (const v of grid[k]) {
      point[k] = v;
      for (const u of grid[j]) {
        point[j] = u;
        const value = vector(field(...point), "Field sample");
        sum.add(value[i]);
      }
    }
    const area = measure([rect.span[j], rect.span[k]]);
    return sign * (sum.value() / grid[j].length**2) * area;
  });
}

/** Integrate density(x,y,z) independently over the volume, e.g. C/m³ → C. */
export function volumeIntegral(box, density, {panels = 1} = {}) {
  const rect = geometry(box);
  const [xs,ys,zs] = nodes(rect, panels);
  const sum = accumulator();
  for (const z of zs) for (const y of ys) for (const x of xs) {
    const value = density(x,y,z);
    if (!Number.isFinite(value)) throw new TypeError("Expected a finite scalar density");
    sum.add(value);
  }
  return finite((sum.value()/xs.length**3) * measure(rect.span));
}

function balance(surface, enclosedCharge) {
  const fluxCharge = finite(epsilon0 * surface.flux);
  const residual = finite(fluxCharge - enclosedCharge);
  const scale = finite(Math.abs(enclosedCharge) +
    total(Object.values(surface.faces).map(x => epsilon0 * Math.abs(x))));
  return {...surface, enclosedCharge, fluxCharge, residual,
    scaledResidual:scale === 0 ? 0 : Math.abs(residual) / scale};
}

/** Compare the two sides of Gauss's law for smooth E and total charge density. */
export function gaussLaw(box, electric, density, options) {
  return balance(surfaceFlux(box, electric, options), volumeIntegral(box, density, options));
}

/** Closed form for E(x) = centreField + gradient · (x − box centre).
 * gradient[i][j] = ∂Eᵢ/∂xⱼ in V/m². Tangential variations integrate to zero. */
export function affineFlux(box, centreField, gradient) {
  const rect = geometry(box);
  vector(centreField, "Centre field");
  if (gradient?.length !== 3) throw new TypeError("Expected a 3 by 3 gradient");
  const diagonal = axes.map(i => vector(gradient[i], "Gradient row")[i]);
  const surface = facesOf(rect, (i, j, k, sign) => {
    const normal = sign*centreField[i] + diagonal[i]*(rect.span[i]/2);
    return normal * measure([rect.span[j], rect.span[k]]);
  });
  return balance(surface, finite(epsilon0 * total(diagonal) * measure(rect.span)));
}

// A zero-strength entry contributes nothing, even on the boundary.
function sources(charges) {
  if (!Array.isArray(charges)) throw new TypeError("Expected an array of point charges");
  return Array.from(charges, ({position, charge}) => {
    if (!Number.isFinite(charge)) throw new TypeError("Expected a finite charge in coulombs");
    return {position:Array.from(vector(position, "Source position")), charge};
  }).filter(source => source.charge !== 0);
}

/** Construct a vacuum E(x,y,z) callback for static point charges. */
export function coulombField(charges) {
  const points = sources(charges);
  return (x,y,z) => {
    const p = vector([x,y,z], "Observation point"), sum = axes.map(accumulator);
    for (const {position, charge} of points) {
      const delta = axes.map(i => finite(p[i] - position[i]));
      const r = finite(Math.hypot(...delta));
      if (r === 0) throw new RangeError("Field undefined at a point charge");
      const strength = finite(((charge/r) / (4*Math.PI*epsilon0)) / r);
      if (strength === 0) throw new RangeError("Field below the numeric range");
      for (const i of axes) sum[i].add(strength * (delta[i]/r));
    }
    return sum.map(s => s.value());
  };
}

/** Analytic vacuum flux of static point charges. A nonzero charge anywhere
 * on the closed boundary is singular. No tolerance moves a charge across it. */
export function pointChargeFlux(box, charges) {
  const rect = geometry(box), points = sources(charges);
  const enclosed = accumulator();
  for (const {position:p, charge} of points) {
    if (axes.every(i => rect.min[i] <= p[i] && p[i] <= rect.max[i])) {
      if (axes.some(i => p[i] === rect.min[i] || p[i] === rect.max[i]))
        throw new RangeError("Point charge on box boundary");
      enclosed.add(charge);
    }
  }
  const surface = facesOf(rect, (i,j,k,sign,at) => {
    const sum = accumulator();
    for (const {position:p, charge} of points) {
      const angle = projectedAngle(finite(sign*(at-p[i])),
        finite(rect.min[j]-p[j]), finite(rect.max[j]-p[j]),
        finite(rect.min[k]-p[k]), finite(rect.max[k]-p[k]), rect.span[j], rect.span[k]);
      const term = charge * (angle / (4*Math.PI*epsilon0));
      if (term === 0 && angle !== 0) throw new RangeError("Flux below the numeric range");
      sum.add(term);
    }
    return sum.value();
  });
  return balance(surface, enclosed.value());
}
