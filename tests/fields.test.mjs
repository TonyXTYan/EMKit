import test from "node:test";
import assert from "node:assert/strict";
import {electrostatics as es, induction, fdtd} from "@tonyxtyan/emkit";

function near(x,y,tol=1e-12) {
  assert.ok(Math.abs(x-y)<=tol, `${x} vs ${y}`);
}

test("series capacitor with a free interface sheet", () => {
  const layers = [{width:1,epsilon:2},{width:2,epsilon:2}];
  const data = {layers,left:4,right:1};
  const s = es.stack({...data,sheets:[1.5]});
  near(s.capacitance,2/3);
  near(s.displacement[0],1);
  near(s.displacement[1],2.5);
  near(s.field[1],1.25);
  near(s.potential[1],3.5);
  near(s.potential[2],1);
  near(s.energy,3.375);
  near(es.stack(data).energy,3);
  assert.throws(()=>es.stack({...data,sheets:[]}));
  assert.throws(()=>es.stack({...data,layers:[{width:0,epsilon:1}]}));
});

test("Dirichlet Poisson reproduces a quadratic with an internal fixed electrode", t => {
  const nx=17, ny=11, h=1/8;
  const exact = Array.from({length:nx*ny},(_,i)=>{
    const x = (i%nx)*h, y = Math.floor(i/nx)*h;
    return 2+x*y-x*x-2*y*y;
  });
  const fixed = exact.map((v,i)=>i<nx || i>=nx*(ny-1) || i%nx===0 || i%nx===nx-1 || i===93 ? v : null);
  const data = {nx,ny,h,epsilon:2,fixed,rho:fixed.map(v=>v===null?12:0),tolerance:1e-12};
  const result = es.poisson(data);
  const error = Math.max(...exact.map((v,i)=>Math.abs(v-result.potential[i])));
  t.diagnostic(`max potential error ${error} V`);
  assert.ok(result.converged && error<2e-11);
  assert.equal(es.poisson({...data,maxSweeps:1}).converged,false);
  assert.throws(()=>es.poisson({...data,fixed:fixed.map(()=>null)}));
  assert.throws(()=>es.poisson({...data,h:0}));
  assert.throws(()=>es.poisson({...data,h:1e-200}));
  assert.throws(()=>es.poisson({...data,rho:fixed.map(()=>1)}));
});

test("Faraday sign, reciprocal cross response and midpoint work", () => {
  const c = {L1:2,L2:3,M:1,i1:0,i2:0,R1:0,R2:0,dt:.1};
  const a = induction.coupledStep({...c,dFlux1:1});
  near(a.i1,-.6);
  near(a.i2,.2);
  near(a.emf2,6);
  near(induction.coupledStep({...c,dFlux2:1}).i1,a.i2);
  near(induction.coupledStep({...c,dFlux1:1,M:-1}).i2,-a.i2);
  const b = induction.coupledStep({...c,i1:1,i2:-2,R1:3,R2:5,v2:4,dFlux1:.5});
  near(b.energy+b.heat,5+b.work);
  assert.ok(b.heat>0);
  assert.throws(()=>induction.coupledStep({...c,M:3}));
  assert.throws(()=>induction.coupledStep({...c,R2:-1}));
});

test("PEC cavity at fixed time, second-order staggered E and Z₀H", t => {
  // Unit metre cavity, cT = 1.5 m. H is sampled half a time step earlier.
  const S=.5;
  let previous;
  for (const n of [16,32,64,128]) {
    const k = Math.PI/n, u = k/2;
    const initialE = Array.from({length:n+1},(_,i)=>i===n ? 0 : Math.sin(k*i));
    const initialH = Array.from({length:n},(_,i)=>Math.cos(k*(i+.5))*Math.sin(S*u));
    const grid = fdtd.createFDTD({cells:n+1,dz:1/n,boundary:"pec",courant:S,initialE,initialH});
    const steps = 3*n;
    let error = 0;
    for (let j=1;j<=steps;j++) {
      grid.step();
      const phase = j*S*k;
      for (let i=0;i<n;i++) {
        error = Math.max(error,Math.abs(grid.e[i]-initialE[i]*Math.cos(phase)),
          Math.abs(grid.h[i]+Math.cos(k*(i+.5))*Math.sin(phase-S*u)));
      }
    }
    t.diagnostic(`${n} intervals, max error ${error} V/m`);
    assert.ok(error<=4*steps*u**3);
    if (previous) assert.ok(previous/error>3.9 && previous/error<4.1);
    previous=error;
  }
});

test("Laplace solution is affine and the residual bounds the discrete error", () => {
  const nx=19, ny=9;
  const exact = Array.from({length:nx*ny},(_,i)=>i%nx-2*Math.floor(i/nx));
  const fixed = exact.map((v,i)=>i<nx || i>=nx*(ny-1) || i%nx===0 || i%nx===nx-1 ? v : null);
  const r = es.poisson({nx,ny,h:.001,epsilon:1e-11,fixed,tolerance:1e-7});
  assert.ok(r.converged);
  exact.forEach((v,i)=>{
    const x = i%nx;
    assert.ok(Math.abs(r.potential[i]-v) <= r.residual*(1+x*(nx-1-x)/2)+1e-13);
  });
});

test("two free RL eigenmodes converge to independent exponential decays", () => {
  // Symmetric and antisymmetric effective inductances are 3 H and 1 H.
  let previous;
  for (const n of [8,16,32,64]) {
    let i1=1, i2=0;
    for (let j=0; j<n; j++) {
      const r = induction.coupledStep({L1:2,L2:2,M:1,R1:1,R2:1,dt:1/n,i1,i2});
      near(r.energy+r.heat,i1*i1+i2*i2+i1*i2);
      ({i1,i2}=r);
    }
    const error = Math.max(Math.abs(i1+i2-Math.exp(-1/3)),Math.abs(i1-i2-Math.exp(-1)));
    assert.ok(error < .032/(n*n));
    if (previous) assert.ok(previous/error>3.99 && previous/error<4.02);
    previous = error;
  }
});
