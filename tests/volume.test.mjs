import test from "node:test";
import assert from "node:assert/strict";
import {createVolume} from "../js/volume.js";
import {permittivity} from "../js/materials.js";
import {abs,cis,div,mul,scale,sub} from "../js/waves.js";

const periodic=["periodic","periodic","periodic"], F=Float64Array;
const c=299792458;
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];

test("Complex oblique plane wave solves the staggered 3D dispersion relation",t=>{
  const shape=[5,7,9], n=315, spacing=.003, S=.43, eps=1.7, mu=1.3;
  const bloch=[.43,-.6,1.1];
  const k=shape.map((m,i)=>(bloch[i]+2*Math.PI*[1,-1,2][i])/m);
  const D=k.map(x=>2*Math.sin(x/2));
  const omega=2*Math.asin(S*Math.hypot(...D)/(2*Math.sqrt(eps*mu)));
  const E=cross(D,[.3,.8,-.5]);
  const H=cross(D,E).map(x=>x*S/(2*mu*Math.sin(omega/2)));
  function exact(magnetic,step) {
    const re=new F(3*n), im=new F(3*n);
    for (let i=0;i<3*n;i++) {
      const a=Math.floor(i/n), cell=i%n;
      const [x,y,z]=[cell%5,Math.floor(cell/5)%7,Math.floor(cell/35)];
      const shift=magnetic ? k[(a+1)%3]+k[(a+2)%3] : k[a];
      const phase=omega*(step-(magnetic?.5:0))-x*k[0]-y*k[1]-z*k[2]-shift/2;
      re[i]=(magnetic?H:E)[a]*Math.cos(phase);
      im[i]=(magnetic?H:E)[a]*Math.sin(phase);
    }
    return [re,im];
  }
  const [initialE,initialEi]=exact(false,0), [initialH,initialHi]=exact(true,0);
  const grid=createVolume({shape,spacing,courant:S,eps,mu,boundary:periodic,bloch,
    initialE,initialEi,initialH,initialHi});
  let worst=0;
  for (let j=1;j<=211;j++) {
    grid.step();
    if (j!==1 && j!==211) continue;
    const reference=[...exact(false,j),...exact(true,j)];
    for (const [a,values] of [grid.e,grid.ei,grid.h,grid.hi].entries())
      for (let i=0;i<values.length;i++) worst=Math.max(worst,Math.abs(values[i]-reference[a][i]));
  }
  const b=grid.balance();
  t.diagnostic("Maximum field error "+worst+", relative balance "+b.residual/b.startEnergy);
  assert.ok(worst<2e-12 && Math.abs(b.residual/b.startEnergy)<1e-12);
});

test("PEC cavity eigenphase and convergence to the continuum resonance",t=>{
  const S=.5, width=.08, exact=c*Math.SQRT2/(2*width);
  let prior=Infinity;
  for (const n of [8,16,32]) {
    const size=n*n*2, spacing=width/n, shape=[n,n,2];
    const initialE=F.from({length:3*size},(_,i)=>i<2*size ? 0 :
      Math.sin(Math.PI*(i%n)/n)*Math.sin(Math.PI*(Math.floor(i/n)%n)/n));
    const g=createVolume({shape,spacing,courant:S,initialE});
    const phase=2*Math.asin(S*Math.SQRT2*Math.sin(Math.PI/(2*n)));
    const probe=2*size+n*(n+1)/2;
    let worst=0;
    for (let j=1;j<=4*n;j++) {
      g.step();
      const predicted=Math.cos((j+.5)*phase)/Math.cos(.5*phase);
      worst=Math.max(worst,Math.abs(g.e[probe]-predicted));
    }
    const error=Math.abs(phase/(2*Math.PI*g.dt*exact)-1);
    t.diagnostic(n+" intervals, max mode error "+worst+", relative frequency error "+error);
    assert.ok(worst<1e-12 && error<prior/3.9);
    prior=error;
  }
  assert.ok(prior<3e-4);
});

test("Uniform Drude and Lorentz relaxation, including the magnetic half step",t=>{
  const spacing=.02, eps=1.4, mu=2, shape=[1,1,1], strength=3.4e19;
  let worst=0;
  for (const omega0 of [0,2e9]) {
    const poles=[{omega0,strength,gamma:0}];
    const g=createVolume({shape,spacing,eps,mu,boundary:periodic,electric:poles,magnetic:poles,
      initialE:F.of(1,0,0),initialH:F.of(0,0,1)});
    function expected(m,j) {
      const w2=omega0**2+strength/m, o=2*Math.asin(g.dt*Math.sqrt(w2)/2);
      return 1-strength/(m*w2)*(1-Math.cos((j+.5)*o)/Math.cos(o/2));
    }
    for (let j=1;j<=300;j++) {
      g.step();
      worst=Math.max(worst,Math.abs(g.e[0]-expected(eps,j)),Math.abs(g.h[2]-expected(mu,j-1)));
    }
  }
  t.diagnostic("Maximum field error against independent oscillator solution "+worst);
  assert.ok(worst<1e-12);
});

test("Damped electric and magnetic masks close the exact discrete balance",t=>{
  const shape=[5,6,7], length=3*5*6*7;
  const eps=F.from({length},(_,i)=>1+(i%5)/5), mu=eps.slice().reverse();
  const initialE=F.from({length},(_,i)=>Math.sin(i*i)), initialH=initialE.slice().reverse();
  const mask=Uint8Array.from({length},(_,i)=>i%5===0?0:1);
  const pec=Uint8Array.from({length},(_,i)=>i%13===0?1:0);
  const pole={omega0:4e9,gamma:1e9,strength:5e19,mask};
  const g=createVolume({shape,spacing:.015,eps,mu,pec,initialE,initialH,
    boundary:["pec","periodic","periodic"],bloch:[0,.4,-.2],
    electric:[pole,{...pole,omega0:0}],magnetic:[pole]});
  assert.ok(g.dtMax<.015/(c*Math.sqrt(3)));
  const b0=g.energy();
  let worst=0;
  for (let i=0;i<250;i++) {
    g.step();
    const b=g.balance();
    worst=Math.max(worst,Math.abs(b.residual)/b0);
  }
  const b=g.balance();
  t.diagnostic("Worst relative energy mismatch "+worst+", dissipated fraction "+b.absorbed/b0);
  assert.ok(worst<1e-12 && b.absorbed/b0>.1 && b.stored>0);
  for (let i=0;i<length;i++) if (g.pec[i]) assert.equal(g.e[i],0);
});

test("Broadband pulse echo decreases with CPML depth on each Cartesian axis",t=>{
  for (let axis=0;axis<3;axis++) {
    const n=160,shape=[1,1,1], boundary=periodic.slice();
    shape[axis]=n;
    boundary[axis]="cpml";
    const index=((axis+1)%3)*n+80;
    const initialE=F.from({length:3*n},(_,i)=>Math.abs(i-index)<80 ?
      Math.exp(-(((i-index)/10)**2)) : 0);
    let prior=Infinity;
    for (const pml of [8,12,16]) {
      const g=createVolume({shape,spacing:.02,courant:.5,boundary,pml,initialE});
      let peak=0;
      for (let i=0;i<600;i++) {
        g.step();
        if (i>180) peak=Math.max(peak,Math.abs(g.e[index]));
      }
      const b=g.balance();
      t.diagnostic("axis "+axis+", pml "+pml+", peak echo "+peak+", remaining "+b.stored/b.startEnergy);
      assert.ok(peak<prior/3 && b.stored/b.startEnergy<5e-4);
      assert.ok(Math.abs(b.residual/b.startEnergy)<1e-12);
      prior=peak;
    }
    assert.ok(prior<3e-6);
  }
});

test("All six absorbing faces share edges and corners without losing the energy ledger",t=>{
  const n=18,shape=[n,n,n],length=3*n**3;
  const initialE=F.from({length},(_,i)=>Math.sin(i**2)),initialH=initialE.slice().reverse();
  const g=createVolume({shape,spacing:.02,boundary:["cpml","cpml","cpml"],initialE,initialH,pml:6});
  for (let j=0;j<80;j++) g.step();
  const b=g.balance();
  t.diagnostic("Six-face relative balance "+b.residual/b.startEnergy);
  assert.ok(b.pmlWork>0 && b.stored>0 && Math.abs(b.residual/b.startEnergy)<1e-12);
});

test("Additive field drive, immutable inputs, invalid geometry and stability limits",()=>{
  const size=3*4**3, base={shape:[4,4,4],spacing:.01};
  const pec=new Uint8Array(size);
  pec[21]=1;
  const g=createVolume({...base,pec,complex:true});
  assert.equal(pec[0],0);
  assert.equal(g.pec[0],1);
  assert.equal(g.e.length,size);
  assert.ok(Math.abs(g.dtMax*c/base.spacing-1/Math.sqrt(3))<1e-14);
  g.e[21]=1;
  g.step();
  assert.equal(g.energy(),0);
  g.ei[22]=1;
  const input=g.energy();
  g.step();
  assert.ok(input>0 && Math.abs(g.energy()/input-1)<1e-14);
  for (const bad of [{shape:[1,1,1]},{spacing:0},{courant:.59},{eps:0},{mu:NaN},
    {pec:new Uint8Array(7)},{bloch:[1,0,0]},{boundary:["pec","pec","cpml"],pml:2},
    {electric:[{omega0:1,gamma:1,strength:-1}]},{magnetic:[{omega0:1,gamma:0,strength:1,mask:[]}]},
    {initialE:F.of(1,2,3)},{boundary:["abc","pec","pec"]}])
    assert.throws(()=>createVolume({...base,...bad}),RangeError);
});

test("Driven Drude–Lorentz Bloch wave converges to the double-negative phasor",t=>{
  const omega=2*Math.PI*1e9, S=.45, ratio=.9;
  const electric=[{omega0:0,strength:2.4*omega**2,gamma:.3*omega}];
  const magnetic=[{omega0:.65*omega,strength:1.35*omega**2,gamma:.35*omega}];
  const eps=permittivity({epsilonInf:1,oscillators:electric},omega);
  const mu=permittivity({epsilonInf:1,oscillators:magnetic},omega);
  assert.ok(eps[0]<0 && mu[0]<0);
  // A unit displacement drive on a mode with kz/k₀ = ratio obeys
  // ε E − ratio h = 1, μ h = ratio E in the continuum, h = Z₀H.
  const e=div([1,0],sub(eps,div([ratio**2,0],mu))), h=div(scale(e,ratio),mu);
  let prior=Infinity;
  for (const m of [32,64,128,256]) {
    const dt=1e-9/m, spacing=c*dt/S, k=ratio*omega*spacing/c, phase=omega*dt;
    const g=createVolume({shape:[1,1,1],spacing,courant:S,boundary:periodic,
      bloch:[0,0,k],electric,magnetic});
    for (let j=0;j<100*m;j++) {
      g.step();
      const drive=sub(cis(phase*(j+1)),cis(phase*j));
      g.e[0]+=drive[0];
      g.ei[0]+=drive[1];
    }
    const b=mul([g.h[1],g.hi[1]],cis((k+phase)/2));
    const error=Math.max(abs(sub([g.e[0],g.ei[0]],e)),abs(sub(b,h)));
    t.diagnostic(m+" steps per period, maximum complex field error "+error);
    assert.ok(error<prior/3.9);
    prior=error;
  }
  assert.ok(prior<2e-4);
});
