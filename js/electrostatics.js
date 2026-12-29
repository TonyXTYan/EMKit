// SI. See docs/fields.md for the interface sign and residual bound.
function positive(x) {
  return Number.isFinite(x) && x > 0;
}

/** Planar Dirichlet problem. Each internal free sheet changes D by sigma. */
export function stack({layers, left, right, sheets}) {
  if (!Array.isArray(layers) || !layers.length || ![left,right].every(Number.isFinite))
    throw new RangeError("Supply layers and finite end potentials");
  const n = layers.length;
  if (sheets === undefined) sheets = Array(n-1).fill(0);
  if (!Array.isArray(sheets) || sheets.length !== n-1 || !Array.from(sheets).every(Number.isFinite))
    throw new RangeError("Expected one free sheet density per interface");
  let offset = 0, total = 0, bias = 0;
  const shifts = [], weights = [];
  for (const [i,layer] of layers.entries()) {
    const {width,epsilon} = layer ?? {};
    if (!positive(width) || !positive(epsilon)) throw new RangeError("Invalid thickness or permittivity");
    const w = width/epsilon;
    if (!positive(w)) throw new RangeError("Unresolved layer");
    weights.push(w);
    shifts.push(offset);
    total += w;
    bias += offset*w;
    if (i < n-1) offset += sheets[i];
  }
  const capacitance = 1/total;
  const d0 = (left-right-bias)/total;
  const displacement = shifts.map(q => d0+q);
  const field = displacement.map((d,i) => d/layers[i].epsilon);
  const potential = [left];
  let energy = 0;
  for (const [i,d] of displacement.entries()) {
    const drop = weights[i]*d;
    potential.push(potential[i]-drop);
    energy += d*drop/2;
  }
  if (!positive(capacitance) || ![energy,...field,...potential,...displacement].every(Number.isFinite))
    throw new RangeError("Unresolved stack");
  return {capacitance,displacement,field,potential,energy};
}

/** Uniform square mesh, row-major. Finite entries of fixed are prescribed volts.
 * Stop on the maximum residual of the complete sweep, in stencil volts. */
export function poisson({nx,ny,h,epsilon,fixed,rho,tolerance=1e-10,maxSweeps=10000}) {
  const n = nx*ny;
  if (![nx,ny].every(k => Number.isSafeInteger(k) && k >= 3) ||
      !Number.isSafeInteger(n) || ![h,epsilon,tolerance].every(positive) ||
      !Number.isSafeInteger(maxSweeps) || maxSweeps < 1 ||
      !Array.isArray(fixed) || fixed.length !== n ||
      (rho !== undefined && (!Array.isArray(rho) || rho.length !== n)))
    throw new RangeError("Invalid mesh, data or stopping criteria");
  const potential = new Float64Array(n), source = new Float64Array(n), free = [];
  for (let i=0; i<n; i++) {
    const q = rho === undefined ? 0 : rho[i];
    if (!Number.isFinite(q)) throw new RangeError("Invalid charge density");
    if (fixed[i] === null && i>=nx && i<n-nx && i%nx && i%nx!==nx-1) {
      free.push(i);
      if (q !== 0) {
        source[i] = h*h*q/epsilon;
        if (!Number.isFinite(source[i]) || source[i] === 0)
          throw new RangeError("Unresolved charge term");
      }
    } else {
      if (!Number.isFinite(fixed[i]) || q !== 0) throw new RangeError("Prescribe uncharged boundary and conductor nodes");
      potential[i] = fixed[i];
    }
  }
  const defect = i => source[i]+potential[i-1]+potential[i+1]+potential[i-nx]+potential[i+nx]-4*potential[i];
  for (let sweeps=1; sweeps<=maxSweeps; sweeps++) {
    for (const i of free) potential[i] += defect(i)/4;
    let residual = 0;
    for (const i of free) residual = Math.max(residual,Math.abs(defect(i)));
    if (!Number.isFinite(residual)) throw new RangeError("Unresolved stencil");
    if (residual <= tolerance || sweeps === maxSweeps)
      return {potential,sweeps,residual,converged:residual <= tolerance};
  }
}
