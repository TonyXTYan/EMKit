import test from "node:test";
import assert from "node:assert/strict";
import {constitutive,createNonlinearMaxwell,invertD} from "../js/nonlinearMaxwell.js";

const epsilon0 = 8.8541878128e-12, c = 299792458;

function simpson(f,b,n) {
  let sum = f(0)+f(b);
  for (let j=1; j<n; j++) sum += (j%2 ? 4 : 2)*f(j*b/n);
  return sum*b/(3*n);
}

test("Nonlinear dielectric inversion, tangent and stored energy", t => {
  const rows = [];
  let slopeError=0, energyError=0;
  for (const eps of [.75,2.1]) for (const chi3 of [0,2e-12,6e-10])
    for (const beta of [0,1e-21,1e-11,4e-8])
      for (const e of [-1e6,-3e4,-1,0,1e-6,2e3,8e5]) {
        const value = constitutive(e,{eps,chi3,beta});
        const d = eps*e + chi3*e**3/(1+beta*e**2);
        rows.push({eps,chi3,beta,e,d});
        const tangent = x => eps+chi3*x**2*(3+beta*x**2)/(1+beta*x**2)**2;
        slopeError = Math.max(slopeError,Math.abs(value.differential/tangent(e)-1));
        const exact = epsilon0*simpson(x => x*tangent(x),e,8192);
        if (e===0) assert.equal(value.energy,0);
        else energyError = Math.max(energyError,Math.abs(value.energy/exact-1));
      }
  const input = ["d","eps","chi3","beta"].map(k => Float64Array.from(rows,r => r[k]));
  const out = new Float64Array(rows.length);
  invertD(...input,out);
  const error = rows.reduce((worst,r,i) => Math.max(worst,
    r.e===0 ? Math.abs(out[i]) : Math.abs(out[i]/r.e-1)),0);
  t.diagnostic(rows.length+" cases, maximum inverse "+error+", tangent "+slopeError+", energy "+energyError);
  assert.ok(error<1e-13 && slopeError<2e-15 && energyError<5e-10);
});

// Independent smooth simple wave before characteristics intersect. In
// dimensionless field x=E/A and time u=ct, let Q(x) be ∂(D/ε₀)/∂E.
// Z₀H/A = ∫₀ˣ√Q and x(z,u) = x₀(z−u/√Q(x)). Substitution into both
// curl equations proves this is a right-moving solution. Use bisection
// for the implicit characteristic and composite Simpson for H.
function simpleWave(m,saturation) {
  const eps = 1.5, chi = .2, amplitude = 1e5, S = .75;
  const medium = {eps,chi3:chi/amplitude**2,beta:saturation/amplitude**2};
  const Q = x => eps+chi*x*x*(3+saturation*x*x)/(1+saturation*x*x)**2;
  const initial = z => Math.exp(-(((z-.35)/.065)**2));
  const electric = (z,u) => {
    let lo=0, hi=1;
    for (let j=0; j<55; j++) {
      const x = (lo+hi)/2;
      if (x>initial(z-u/Math.sqrt(Q(x)))) hi=x;
      else lo=x;
    }
    return (lo+hi)/2;
  };
  const magnetic = (z,u) => simpson(x => Math.sqrt(Q(x)),electric(z,u),128);
  const initialE = Float64Array.from({length:m+1},(_,i) =>
    i===0 || i===m ? 0 : amplitude*initial(i/m));
  const initialH = Float64Array.from({length:m},(_,i) =>
    amplitude*magnetic((i+.5)/m,-S/(2*m)));
  const grid = createNonlinearMaxwell({cells:m+1,dz:1/m,courant:S,
    boundary:"pec",background:medium,initialE,initialH});
  const steps=m/8;
  let defect=0;
  for (let j=0; j<steps; j++) {
    const before=grid.e.slice();
    grid.step();
    if (saturation===0) {
      // Exact local trapezoid defect of the cubic law, summed without
      // subtracting total field energies of nearly equal size.
      for (let i=1; i<m; i++) {
        const a=before[i], b=grid.e[i];
        defect += epsilon0*grid.dz*medium.chi3*(b-a)**3*(a+b)/4;
      }
    }
  }
  const u=steps*grid.dt*c;
  let error=0;
  for (let i=0; i<m; i++) {
    const E=grid.e[i]/amplitude, H=grid.h[i]/amplitude;
    error=Math.max(error,Math.abs(E-electric(i/m,u)),Math.abs(H-magnetic((i+.5)/m,u-c*grid.dt/2)));
  }
  const b=grid.balance();
  if (saturation===0) assert.ok(Math.abs(b.residual-defect)/b.startEnergy<2e-13);
  return {error,drift:Math.abs(b.residual/b.startEnergy),inverse:b.inversionError/amplitude};
}

test("Kerr and saturating simple waves converge under space-time refinement", t => {
  for (const beta of [0,1.25]) {
    let prior=Infinity;
    for (const m of [160,320,640]) {
      const report=simpleWave(m,beta);
      t.diagnostic("βA²="+beta+", cells/m="+m+" "+JSON.stringify(report));
      assert.ok(report.error<prior/3);
      assert.ok(report.drift<.001 && report.inverse<1e-13);
      prior=report.error;
    }
    assert.ok(prior<.001);
  }
});

test("Pulsed slab with absorbing ends and an external constitutive kernel", t => {
  for (const chi3 of [0,1e-12]) {
    let count=0;
    const g=createNonlinearMaxwell({cells:300,dz:.001,source:30,courant:.7,
      layers:[{start:90,end:230,material:{eps:1.2,chi3,beta:2e-12}}],
      invertD(...args) { count++; invertD(...args); }});
    for (let i=0; i<800; i++) g.step(1e5*Math.exp(-(((i-80)/19)**2)));
    const b=g.balance();
    t.diagnostic("χ="+chi3+", relative residual "+b.residual/b.work+", stored fraction "+b.stored/b.work);
    assert.equal(count,800);
    assert.ok(b.escaped>0 && b.stored/b.work<1e-4);
    assert.ok(Math.abs(b.residual/b.work)<(chi3===0 ? 1e-12 : 1e-5));
  }
});

test("Invalid responses, overlapping buffers, layers and unstable grids are rejected", () => {
  const base = {cells:32,dz:.01};
  const medium = {eps:1,chi3:2e-11};
  const layer = {start:3,end:8,material:medium};
  for (const bad of [{courant:1},{layers:[layer,layer]},{background:medium},
    {source:0},{initialH:[1]},{background:{eps:1,beta:-1}}])
    assert.throws(() => createNonlinearMaxwell({...base,...bad}),RangeError);
  const g=createNonlinearMaxwell(base);
  assert.throws(() => g.step(1),RangeError);
  assert.equal(g.balance().steps,0);
  assert.throws(() => constitutive(1,{eps:1,chi3:-1}),RangeError);
  const x=new Float64Array([1]);
  assert.throws(() => invertD(x,x.slice(),x.slice(),x.slice(),x),RangeError);
  assert.throws(() => invertD(x,new Float64Array([NaN]),x.slice(),x.slice(),x.slice()),RangeError);
});

test("Subnormal fields in the leading edge and tails of a pulse", () => {
  const d = Float64Array.of(1e-320,-1e-320,Number.MIN_VALUE,-Number.MIN_VALUE,0);
  const eps = Float64Array.of(2.5,10,4,2,1);
  const out = new Float64Array(d.length);
  invertD(d,eps,d.map(()=>Number.MAX_VALUE),d.map(()=>0),out);
  assert.deepEqual(out,d.map((x,i)=>x/eps[i]));

  // A finite drive still creates subnormal leading samples long before
  // the pulse peak reaches the far end. Relative tolerances vanish there.
  const grid = createNonlinearMaxwell({cells:451,dz:1e-4,courant:.5,source:1,
    boundary:"pec",background:{eps:2.25,chi3:1e-16}});
  for (let j=0;j<400;j++) grid.step(j<20 ? 1e4*Math.sin(Math.PI*j/20) : 0);
  assert.ok(grid.e.some(e=>e!==0 && Math.abs(e)<2**-1022));
  const b=grid.balance();
  assert.ok(b.work>0 && Math.abs(b.residual/b.work)<1e-6);
});

test("Constitutive failure leaves destination and all live Yee samples unchanged", () => {
  const view=(...args) => new Float64Array(args);
  const out=view(3,4);
  assert.throws(()=>invertD(view(9,8),view(2,0),view(1,1),view(0,0),out),RangeError);
  assert.deepEqual(out,view(3,4));
  const grid=createNonlinearMaxwell({cells:5,dz:.001,source:2,
    initialE:[0,1,3,2,1],invertD(d,eps,chi3,beta,result) {
      result[1]=8;
      throw new RangeError("Failed inverse");
    }});
  const before=[grid.d.slice(),grid.e.slice(),grid.h.slice(),grid.balance()];
  assert.throws(()=>grid.step(1),RangeError);
  assert.deepEqual([grid.d,grid.e,grid.h,grid.balance()],before);
});
