// Adapted from QMKit d059297c, demos/parts/laser.js, switchOn and swings.
// Copyright (c) 2026 Tony Yan, MIT licence. See docs/optical-bench.md.
const positive = x => Number.isFinite(x) && x>0;
const nonnegative = x => Number.isFinite(x) && x>=0;
const mean = a => a.reduce((sum,x)=>sum+x,0)/a.length;

/** Single uniform mode, unit gain and loss, no spontaneous input.
 * pump is relative to threshold. Lifetimes atom and light are seconds. */
export function steady({pump,atom,light}) {
  if (!nonnegative(pump) || !positive(atom) || !positive(light))
    throw new RangeError("Expected nonnegative pump and positive lifetimes");
  if (pump<=1) return {inversion:pump,photons:0,damp:null,omega:null};
  const damp = pump/(2*atom);
  const square = (pump-1)/(atom*light)-damp*damp;
  if (!positive(damp) || !Number.isFinite(square)) throw new RangeError("Unresolved lifetimes");
  return {inversion:1,photons:pump-1,damp,omega:Math.sqrt(Math.max(0,square))};
}

/** Standing-wave intensity samples at the midpoints of equal axial bins.
 * Order counts half wavelengths. Return unit spatial mean. */
export function standing(order,bins) {
  if (!Number.isSafeInteger(order) || order<1 || !Number.isSafeInteger(bins) || bins<=2*order)
    throw new RangeError("Resolve the intensity modulation with more than twice the mode order in bins");
  return Array.from({length:bins},(_,j)=>2*Math.sin(Math.PI*order*(j+.5)/bins)**2);
}

/** Class-B rate equations with fixed spatial modes sharing local inversion.
 * Each profile is a nonnegative array of relative intensities. The solver
 * normalises it to mean one. No coherent beating or carrier diffusion. */
export function evolve({atom,light,pump,end,points=201,modes=[{}],initial=0,tolerance=1e-7,maxSteps=200000}) {
  if (![atom,light,end,tolerance,light/atom,end/atom].every(positive) ||
      !Number.isSafeInteger(points) || points<2 || !Number.isSafeInteger(maxSteps) || maxSteps<1 ||
      !Array.isArray(modes) || !modes.length || !nonnegative(pump))
    throw new RangeError("Invalid laser, sampling or integration parameters");
  const n = modes.find(m=>Array.isArray(m?.profile))?.profile.length ?? 1;
  const lines = Array.from(modes, mode=>{
    const {gain=1,loss=1,seed=1e-6,beta=0,profile=Array(n).fill(1)} = mode ?? {};
    if (!mode || typeof mode!=="object" || Array.isArray(mode) || !positive(gain) || !positive(loss) || !nonnegative(seed) ||
        !nonnegative(beta) || (beta>0 && seed===0) || !n || !Array.isArray(profile) ||
        profile.length!==n || !Array.from(profile).every(nonnegative) || !positive(mean(profile)))
      throw new RangeError("Invalid mode or intensity profile");
    const scale = mean(profile);
    return {gain,loss,seed,beta,w:profile.map(x=>x/scale)};
  });
  // No bin can feed more spontaneous emission into the modelled modes
  // than its total inversion decay, even for strongly localised profiles.
  for (let j=0;j<n;j++)
    if (lines.reduce((s,m)=>s+m.beta*m.w[j],0)>1)
      throw new RangeError("Excess local spontaneous fraction");
  const x = Array.isArray(initial) ? Array.from(initial) : Array(n).fill(initial);
  if (x.length!==n || !x.every(nonnegative)) throw new RangeError("Invalid initial inversion");
  const ratio = atom/light;
  // Integrate log power. A zero seed with no spontaneous input stays dark.
  const power = (v,i) => lines[i].seed===0 ? 0 : Math.exp(v[n+i]);
  const rate = v => {
    const dv = v.slice(0,n).map(a=>pump-a);
    for (const [i,m] of lines.entries()) {
      const s = power(v,i);
      let overlap = 0;
      for (let j=0;j<n;j++) {
        const local = m.w[j]*v[j];
        overlap += local/n;
        dv[j] -= local*m.gain*s;
      }
      dv.push(m.seed===0 ? 0 : ratio*(m.gain*overlap-m.loss+(m.beta ? m.beta*overlap/s : 0)));
    }
    return dv;
  };
  const add = (v,k,h)=>v.map((a,j)=>a+h*k[j]);
  let v = [...x,...lines.map(m=>m.seed ? Math.log(m.seed) : 0)];
  let t=0, step=Math.min(1e-3,light/atom), attempts=0;
  const trace = [];
  for (let i=0;i<points;i++) {
    const time = end*(i/(points-1)), target = time/atom;
    while (t<target) {
      const h = Math.min(step,target-t);
      if (++attempts>maxSteps || !(t+h>t)) throw new RangeError("Unresolved laser integration");
      // Embedded Bogacki–Shampine 3(2) pair from QMKit, in atomic lifetimes.
      const a = rate(v), b = rate(add(v,a,h/2)), c = rate(add(v,b,.75*h));
      const next = v.map((z,j)=>z+h*(2*a[j]+3*b[j]+4*c[j])/9);
      const d = rate(next);
      let error = 0;
      for (let j=0;j<v.length;j++)
        error = Math.max(error,Math.abs(h*(-5*a[j]+6*b[j]+8*c[j]-9*d[j])/72));
      if (!Number.isFinite(error) || !next.every(Number.isFinite) || !next.slice(0,n).every(nonnegative) ||
          !lines.every((m,k)=>m.seed===0 || positive(power(next,k)))) {
        step=h/4;
        continue;
      }
      if (error<=tolerance) { v=next; t+=h; }
      step=h*Math.min(4,Math.max(.2,.9*(tolerance/(error+1e-300))**(1/3)));
    }
    trace.push({time,inversion:v.slice(0,n),photons:lines.map((m,k)=>power(v,k))});
  }
  return trace;
}
