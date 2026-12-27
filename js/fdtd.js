// One-dimensional transverse Maxwell–Lorentz system. SI field Eₓ, with
// h = Z₀Hᵧ on edges. Increasing index means +z. See docs/fdtd.md.
import { validateMaterial } from "./materials.js";

const c = 299792458, epsilon0 = 8.8541878128e-12;
const vacuum = { epsilonInf: 1 };

/** Advance staggered h from n−½ to n+½, then interior e from n to n+1.
 * current[i] = Σ ΔPₓ/ε₀ in V/m. Boundary and source terms follow here
 * in createFDTD, also when an accelerated version replaces this kernel. */
export function yee(e, h, current, epsilonInf, courant) {
  for (let i = 0; i < h.length; i++) h[i] += courant*(e[i]-e[i+1]);
  for (let i = 1; i < e.length-1; i++)
    e[i] += (courant*(h[i-1]-h[i]) - current[i])/epsilonInf[i];
}

function initial(values, length) {
  if (values === undefined) return new Float64Array(length);
  if (!(Array.isArray(values) || values instanceof Float64Array) ||
      values.length !== length || !values.every(Number.isFinite) ||
      (Array.isArray(values) && values.includes(undefined)))
    throw new RangeError("Expected one finite initial value per sample");
  return Float64Array.from(values);
}

/** cells counts electric nodes. Layers cover [start,end). P and Ṗ start
 * at zero. Optional initialE and initialH specify E and Z₀H at staggered
 * times 0 and −dt/2. Supply courant = c dt/dz or accept 80% of the limit. */
export function createFDTD({ cells:n, dz, courant, background = vacuum, layers = [],
  source = null, boundary = "mur", initialE, initialH, yee:kernel = yee }) {
  if (!Number.isSafeInteger(n) || n < 4 || !Number.isFinite(dz) || dz <= 0)
    throw new RangeError("Expected at least four nodes and a positive spacing");
  if (!Array.isArray(layers) || !["mur","pec"].includes(boundary) || typeof kernel !== "function")
    throw new TypeError("Expected layers, mur or pec boundaries and a step function");
  if (source !== null && (!Number.isInteger(source) || source <= 0 || source >= n-1))
    throw new RangeError("The source must be an interior node");

  const media = Array(n).fill(validateMaterial(background));
  const occupied = new Uint8Array(n);
  for (const layer of layers) {
    const { start, end, material } = layer;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > n || start >= end)
      throw new RangeError("Expected a nonempty half-open layer inside the grid");
    for (let i = start; i < end; i++) {
      if (occupied[i]) throw new RangeError("Overlapping layers");
      occupied[i] = 1;
    }
    media.fill(validateMaterial(material),start,end);
  }
  const eps = Float64Array.from(media,m => m.epsilonInf);
  if (boundary === "mur") {
    for (const i of [0,n-1]) {
      const j = i === 0 ? 1 : n-2;
      if (eps[i] !== eps[j] || media[i].oscillators?.length || media[j].oscillators?.length)
        throw new RangeError("Mur needs two matching nondispersive nodes at both ends");
    }
  }

  // Sufficient bulk stability bound from the cross term in the staggered
  // energy. Using extrema separately is conservative for mixed materials.
  let minEps = Infinity, maxStrength = 0, maxOmega = 0;
  for (let i = 1; i < n-1; i++) {
    minEps = Math.min(minEps,eps[i]);
    let total = 0;
    for (const o of media[i].oscillators ?? []) {
      maxOmega = Math.max(maxOmega,o.omega0);
      total += o.strength;
    }
    maxStrength = Math.max(maxStrength,total);
  }
  const dtMax = 2/Math.hypot(2*c/dz/Math.sqrt(minEps),Math.sqrt(maxStrength/minEps),maxOmega);
  const S = courant === undefined ? .8*dtMax*c/dz : courant;
  const dt = S*dz/c;
  if (!(Number.isFinite(dtMax) && Number.isFinite(S) && dt > 0 && dt < dtMax))
    throw new RangeError("Time step must be positive and below the bulk stability limit");

  const e = initial(initialE,n), h = initial(initialH,n-1);
  if (boundary === "pec" && (e[0] !== 0 || e[n-1] !== 0))
    throw new RangeError("PEC end nodes must have zero electric field");
  const prev = e.slice(), current = new Float64Array(n);
  const poles = [];
  for (let i = 1; i < n-1; i++) {
    prev[i] -= S*(h[i-1]-h[i])/eps[i];
    for (const o of media[i].oscillators ?? []) {
      const f = o.strength*dt*dt, w = (o.omega0*dt)**2, d = o.gamma*dt/2;
      if (!(f > 0 && Number.isFinite(d))) throw new RangeError("Unresolved oscillator coefficient");
      poles.push({ i,f,w,d,p:0,j:0 });
    }
  }

  const scale = epsilon0*dz/2;
  // The cross-time products give a half-step invariant with the full
  // magnetic energy. The two end nodes exchange work with the interior.
  function energy() {
    let sum = 0;
    for (let i = 1; i < n-1; i++) sum += eps[i]*e[i]*prev[i];
    for (let i = 0; i < n-1; i++) sum += h[i]*h[i];
    for (const { f,w,p,j } of poles) sum += (j*j + w*p*(p-j))/f;
    return sum * scale;
  }

  const startEnergy = energy();
  const mur = i => (S-Math.sqrt(eps[i]))/(S+Math.sqrt(eps[i]));
  const left = mur(0), right = mur(n-1);
  let steps = 0, previousDrive = 0, work = 0, absorbed = 0, escaped = 0;
  function step(drive = 0) {
    if (!Number.isFinite(drive) || (source === null && drive !== 0))
      throw new RangeError("A finite electric kick requires a source node");
    let loss = 0;
    current.fill(0);
    for (const pole of poles) {
      const { i,p,j,f,w,d } = pole;
      const next = ((1-d)*j + f*e[i] - w*p)/(1+d);
      loss += d*(next+j)**2/f;
      pole.p += next;
      pole.j = next;
      current[i] += next;
    }
    absorbed += scale*loss;
    prev.set(e);
    const hl = h[0], hr = h[n-2];
    kernel(e,h,current,eps,S);
    if (source !== null) {
      e[source] += drive;
      work += scale*eps[source]*prev[source]*(previousDrive+drive);
      previousDrive = drive;
    }
    escaped += scale*S*(prev[n-1]*(hr+h[n-2]) - prev[0]*(hl+h[0]));
    if (boundary === "mur") {
      e[0] = prev[1] + left*(e[1]-prev[0]);
      e[n-1] = prev[n-2] + right*(e[n-2]-prev[n-1]);
    }
    steps++;
  }

  function balance() {
    const stored = energy();
    if (![startEnergy,stored,work,absorbed,escaped].every(Number.isFinite))
      throw new RangeError("Energy outside finite range");
    return { steps, stored, startEnergy, work, absorbed, escaped,
      residual: stored - startEnergy - work + absorbed + escaped };
  }

  return { e,h,dt,dz,dtMax,courant:S,step,energy,balance };
}
