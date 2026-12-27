import test from "node:test";
import assert from "node:assert/strict";
import { createFDTD } from "../js/fdtd.js";
import { add, sub, scale, mul, div, cis, sqrt } from "../js/waves.js";

const c = 299792458, frequency = 1e10, wavelength = c/frequency, omega = 2*Math.PI*frequency;
const material = { epsilonInf:1,
  oscillators:[{ omega0:1.5*omega, gamma:.2*omega, strength:.9*omega**2 }] };

test("PEC vacuum standing mode follows the exact Yee phase and invariant", t => {
  const n = 101, courant = .75, k = 7*Math.PI/(n-1);
  const phase = 2*Math.asin(courant*Math.sin(k/2));
  const initialE = Array.from({length:n},(_,i) => i===n-1 ? 0 : Math.sin(k*i));
  const initialH = Array.from({length:n-1},(_,i) => Math.cos(k*(i+.5))*Math.sin(phase/2));
  const g = createFDTD({cells:n,dz:.001,courant,boundary:"pec",initialE,initialH});
  let field = 0, drift = 0;
  for (let j=1; j<=500; j++) {
    g.step();
    for (let i=0; i<n; i++) field = Math.max(field,Math.abs(g.e[i]-Math.sin(k*i)*Math.cos(phase*j)));
    const b = g.balance();
    drift = Math.max(drift,Math.abs(b.residual)/b.startEnergy);
  }
  t.diagnostic("Maximum field error " + field + ", relative drift " + drift);
  assert.ok(field < 1e-12 && drift < 1e-12);
});

test("Lorentz slab transmission converges to the continuum and accounts for work and flux", t => {
  // One free-space wavelength in thickness. Analytic normal-incidence
  // transmission, summing the reflected paths. The vacuum reference
  // traverses exactly one cycle and has unit complex transmission.
  const n = sqrt(add([1,0],div([.9,0],[1.25,.2])));
  const prop = scale(cis(-2*Math.PI*n[0]), Math.exp(2*Math.PI*n[1]));
  const front = add([1,0],n), back = mul(sub([1,0],n),prop);
  const exact = div(scale(mul(n,prop),4),sub(mul(front,front),mul(back,back)));
  let prior = Infinity;
  for (const m of [24,48,96]) {
    function trace(slab) {
      const layers = slab ? [{start:2*m,end:3*m,material}] : [];
      const g = createFDTD({cells:5*m+1,dz:wavelength/m,courant:.8,source:m,layers});
      let r = 0, i = 0;
      for (let j=0; j<50*m/.8; j++) {
        const time = j*g.dt*frequency;
        const phase = 2*Math.PI*time;
        g.step(Math.exp(-(((time-8)/1.8)**2))*Math.cos(phase));
        r += g.e[4*m]*Math.cos(phase);
        i -= g.e[4*m]*Math.sin(phase);
      }
      const b = g.balance();
      assert.ok(b.work > 0 && b.escaped > 0 && b.stored >= 0);
      assert.ok(Math.abs(b.residual/b.work) < 1e-11);
      if (slab) assert.ok(b.absorbed > 0);
      else assert.equal(b.absorbed,0);
      t.diagnostic("Grid " + m + ", slab " + slab + ", relative residual " +
        b.residual/b.work + ", retained " + b.stored/b.work);
      return [r,i];
    }
    const error = Math.hypot(...sub(div(trace(true),trace(false)),exact));
    t.diagnostic(m+" cells per wavelength, complex discrepancy "+error);
    assert.ok(error < prior/3);
    prior = error;
  }
  assert.ok(prior < .005);
});

test("First-order Mur residual energy falls under uniform refinement", t => {
  let prior = Infinity;
  for (const m of [1,2,4]) {
    const g = createFDTD({cells:200*m+1,dz:.001/m,courant:.8,source:100*m});
    for (let j = 0; j < 240*m; j++) g.step(Math.exp(-(((j-60*m)/(12*m))**2)));
    const b = g.balance();
    const remaining = b.stored/b.work;
    t.diagnostic("Refinement " + m + ", residual energy fraction " + remaining);
    assert.ok(remaining >= 0 && remaining < 2e-7 && remaining < prior/10);
    prior = remaining;
  }
});

test("A damped Drude and lossless Lorentz pole share the same local electric field", t => {
  const background = {epsilonInf:1.5,oscillators:[
    {omega0:0, gamma:omega/3, strength:omega**2},
    {omega0:omega, gamma:0, strength:omega**2/2}]};
  const g = createFDTD({cells:80,dz:.001,background,boundary:"pec",source:40});
  for (let i=0; i<80; i++) g.step(Math.sin(Math.PI*i/80));
  for (let i=0; i<1000; i++) g.step();
  const b = g.balance();
  t.diagnostic("Relative energy residual " + b.residual/b.work);
  assert.ok(b.absorbed > 0 && b.stored > 0 && b.escaped === 0);
  assert.ok(Math.abs(b.residual/b.work) < 1e-11);
});

test("Reject unstable steps, invalid boundaries, unsupported layers and malformed drives", () => {
  const base = {cells:8,dz:.001};
  const fast = {epsilonInf:1,oscillators:[{omega0:1e12, gamma:0, strength:1e24}]};
  const options = { ...base, background:fast, boundary:"pec" };
  assert.ok(createFDTD(options).courant < .5);
  assert.throws(() => createFDTD({...options,courant:.8}),RangeError);
  const layer = {start:2,end:5,material};
  for (const bad of [{source:0},{courant:1.1},{courant:0},{cells:3},{initialE:[1,2]},
    {background:fast},{layers:[layer,layer]}, {layers:[{...layer,start:1}]},
    {boundary:"pec",initialE:Array(8).fill(1)}])
    assert.throws(() => createFDTD({...base,...bad}),RangeError);
  const g = createFDTD(base);
  assert.throws(() => g.step(NaN),RangeError);
  assert.throws(() => g.step(1),RangeError);
  assert.equal(g.balance().steps,0);
});
