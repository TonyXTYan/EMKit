// Instantaneous 1D Maxwell system with transverse Eₓ and Hᵧ, SI units.
// d = Dₓ/ε₀ and h = Z₀Hᵧ are both in V/m. See docs/nonlinearMaxwell.md.
const c = 299792458, epsilon0 = 8.8541878128e-12;
const vacuum = {eps:1};

function finite(x) {
  if (!Number.isFinite(x)) throw new RangeError("Non-finite field or material value");
  return x;
}

function material({eps,chi3=0,beta=0}) {
  if (!(finite(eps)>0 && finite(chi3)>=0 && finite(beta)>=0))
    throw new RangeError("Expected positive eps and nonnegative chi3 and beta");
  return {eps,chi3,beta};
}

function displacement(e,eps,chi3,beta) {
  if (chi3 === 0) return eps*e;
  const t = finite(beta*e*e);
  return e*(eps + chi3*e*e/(1+t));
}

// Integrate E dD, including the nonlinear polarisation. For small t use
// the series of (t-log(1+t))/t² to retain the cubic limit accurately.
function electricEnergy(e,eps,chi3,beta) {
  if (chi3 === 0) return eps*e*e/2;
  const t = finite(beta*e*e);
  const factor = t < .001
    ? (1+t)*(.5-t*(1/3-t*(1/4-t*(1/5-t/6))))
    : (1+1/t)*(1-Math.log1p(t)/t);
  return e*e*(eps/2 + chi3*e*e/(1+t)*(1-factor/2));
}

/** d in V/m, differential relative permittivity and stored J/m³. */
export function constitutive(e,medium) {
  const {eps,chi3,beta} = material(medium);
  finite(e);
  const t = chi3 === 0 ? 0 : finite(beta*e*e);
  return {
    d:finite(displacement(e,eps,chi3,beta)),
    differential:finite(eps + chi3*e*e/(1+t)*(1+2/(1+t))),
    energy:finite(epsilon0*electricEnergy(e,eps,chi3,beta))
  };
}

function inverse(d,eps,chi3,beta) {
  if (!(finite(eps)>0 && finite(chi3)>=0 && finite(beta)>=0))
    throw new RangeError("Invalid constitutive parameters");
  const target = Math.abs(finite(d));
  let x = finite(target/eps);
  // In a subnormal pulse tail a relative residual can round to zero.
  // For nonzero d the smallest |d| is 2⁻¹⁰⁷⁴, so x < 2⁻¹⁰²² implies
  // eps ≥ 2⁻⁵² and even the largest finite chi3 gives chi3*x²/eps
  // below 2⁻⁹⁶⁸. Round the linear field directly, including to zero.
  if (x < 2**-1022 || chi3 === 0) return d/eps;

  // D/ε₀ is odd with slope at least eps. Start at its linear upper
  // bound and halve until within a factor two of the positive root.
  while (displacement(x/2,eps,chi3,beta)>target) x /= 2;
  let lo = 0, hi = x;
  for (let j=0; j<64; j++) {
    const t = finite(beta*x*x);
    const a = finite(chi3*x*x/(1+t));
    const residual = finite(x*(eps+a)-target);
    if (Math.abs(residual) <= 8*Number.EPSILON*target) return d<0 ? -x : x;
    if (residual>0) hi=x;
    else lo=x;
    const candidate = x-residual/(eps+a*(1+2/(1+t)));
    x = candidate>lo && candidate<hi ? candidate : lo+(hi-lo)/2;
  }
  throw new RangeError("Unresolved constitutive inverse");
}

/** Disjoint equal-length binary64 arrays. Only out is written. */
export function invertD(d,eps,chi3,beta,out) {
  const arrays = [d,eps,chi3,beta,out];
  for (let i=0; i<arrays.length; i++) {
    const a=arrays[i];
    if (!(a instanceof Float64Array) || !a.length || a.length!==d.length)
      throw new TypeError("Expected equal nonempty Float64Arrays");
    for (let j=0; j<i; j++) {
      const b=arrays[j];
      if (a.buffer===b.buffer && Math.abs(a.byteOffset-b.byteOffset)<a.byteLength)
        throw new RangeError("Overlapping constitutive arrays");
    }
  }
  const result = new Float64Array(out.length);
  invertInto(d,eps,chi3,beta,result);
  out.set(result);
}

// The time stepper already owns a separate trial buffer. Commit that
// buffer to the public fields only after the whole update succeeds.
function invertInto(d,eps,chi3,beta,out) {
  for (let i=0; i<out.length; i++) out[i]=inverse(d[i],eps[i],chi3[i],beta[i]);
}

function initial(input,n) {
  if (input === undefined) return new Float64Array(n);
  if (!(Array.isArray(input) || input instanceof Float64Array) || input.length !== n)
    throw new RangeError("Expected one initial value per grid sample");
  return Float64Array.from(input,finite);
}

/** One-dimensional full-field Yee solver. The initial staggering is
 * e,d at time 0 and h at −dt/2. Layer ranges use [start,end). */
export function createNonlinearMaxwell({
  cells:n, dz, background=vacuum, layers=[], courant, boundary="mur", source=null,
  initialE, initialH, invertD:solve=invertInto
}) {
  if (!Number.isSafeInteger(n) || n<4 || !(finite(dz)>0))
    throw new RangeError("Expected at least four nodes and positive grid spacing");
  if (!Array.isArray(layers) || !["pec","mur"].includes(boundary) || typeof solve!=="function")
    throw new TypeError("Expected a layer array, pec or mur ends and an inversion kernel");
  if (source!==null && !(Number.isInteger(source) && source>0 && source<n-1))
    throw new RangeError("The impressed source needs an interior index");

  const base = material(background);
  const eps = new Float64Array(n).fill(base.eps);
  const chi3 = new Float64Array(n).fill(base.chi3);
  const beta = new Float64Array(n).fill(base.beta);
  const occupied = new Uint8Array(n);
  for (const {start,end,material:medium} of layers) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start<0 || end>n || start>=end)
      throw new RangeError("Invalid layer extent");
    const m=material(medium);
    for (let i=start; i<end; i++) {
      if (occupied[i]) throw new RangeError("Overlapping layers");
      occupied[i]=1;
      eps[i]=m.eps;
      chi3[i]=m.chi3;
      beta[i]=m.beta;
    }
  }

  if (boundary==="mur") {
    for (const i of [0,n-1]) {
      const j = i===0 ? 1 : n-2;
      if (eps[i]!==eps[j] || chi3[i] || chi3[j])
        throw new RangeError("Mur needs two identical linear nodes at each end");
    }
  }
  const speedLimit = Math.sqrt(eps.reduce((a,b) => Math.min(a,b)));
  const S = courant === undefined ? .8*speedLimit : finite(courant);
  const dt = finite(S*dz/c);
  if (!(dt>0 && S<speedLimit)) throw new RangeError("Courant ratio outside the bulk CFL limit");
  const mur = i => (S-Math.sqrt(eps[i]))/(S+Math.sqrt(eps[i]));
  const left = mur(0), right = mur(n-1);

  const e = initial(initialE,n), h = initial(initialH,n-1);
  if (boundary==="pec" && (e[0]!==0 || e[n-1]!==0))
    throw new RangeError("PEC electric endpoints must be zero");
  const d = e.map((x,i) => finite(displacement(x,eps[i],chi3[i],beta[i])));
  const nextE = new Float64Array(n), nextD = new Float64Array(n), nextH = new Float64Array(n-1);
  const scale = epsilon0*dz;

  function energy() {
    let sum = 0;
    for (let i=1; i<n-1; i++) sum += electricEnergy(e[i],eps[i],chi3[i],beta[i]);
    for (let i=0; i<n-1; i++) sum += h[i]*(h[i]+S*(e[i]-e[i+1]))/2;
    return finite(scale*sum);
  }

  const startEnergy = energy();
  let steps = 0, work = 0, escaped = 0;
  // drive is an additive ΔD/ε₀ in V/m, evaluated on the source node.
  function step(drive=0) {
    if (!Number.isFinite(drive) || (drive!==0 && source===null))
      throw new RangeError("A finite displacement kick requires a source node");
    for (let i=0; i<n-1; i++) nextH[i] = h[i]+S*(e[i]-e[i+1]);
    for (let i=1; i<n-1; i++) nextD[i] = d[i]+S*(nextH[i-1]-nextH[i]);
    if (source!==null) nextD[source] += drive;
    nextD[0] = nextD[n-1] = 0;
    solve(nextD,eps,chi3,beta,nextE);
    if (boundary==="mur") {
      nextE[0] = e[1] + left*(nextE[1]-e[0]);
      nextE[n-1] = e[n-2] + right*(nextE[n-2]-e[n-1]);
      nextD[0] = finite(eps[0]*nextE[0]);
      nextD[n-1] = finite(eps[n-1]*nextE[n-1]);
    }
    const input = source===null ? 0 : scale*(e[source]+nextE[source])*drive/2;
    const outward = scale*S*((e[n-1]+nextE[n-1])*nextH[n-2] - (e[0]+nextE[0])*nextH[0])/2;
    finite(work+input);
    finite(escaped+outward);
    work += input;
    escaped += outward;
    e.set(nextE);
    d.set(nextD);
    h.set(nextH);
    steps++;
  }

  function balance() {
    const stored = energy();
    let inversionError = 0;
    for (let i=0; i<n; i++) {
      const expected = displacement(e[i],eps[i],chi3[i],beta[i]);
      inversionError = Math.max(inversionError,Math.abs(expected-d[i]));
    }
    return {steps,startEnergy,stored,work,escaped,inversionError:finite(inversionError),
      residual:finite(stored-startEnergy-work+escaped)};
  }

  return {e,h,d,dz,dt,courant:S,dtMax:finite(speedLimit*dz/c),step,energy,balance};
}
