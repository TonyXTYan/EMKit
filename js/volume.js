// Cubic 3D Yee grid. E and Z₀H in V/m. Each component occupies N consecutive
// x-fast samples. See docs/volume.md for the source and energy conventions.
import {curl} from "./yeeCurl.js";
import {validateMaterial} from "./materials.js";

const c=299792458, epsilon0=8.8541878128e-12;
const triple=a=>Array.isArray(a)&&a.length===3&&![a[0],a[1],a[2]].includes(undefined);
const positive=x=>Number.isFinite(x)&&x>0;

function field(input,size,base=0) {
  if (input===undefined) return new Float64Array(size).fill(base);
  if (!(input instanceof Float64Array) || input.length!==size || !input.every(Number.isFinite))
    throw new RangeError("Expected a component-major finite Float64Array");
  return input.slice();
}

function coefficient(value,size) {
  const a=typeof value==="number" ? field(undefined,size,value) : field(value,size);
  if (!a.every(positive)) throw new RangeError("Expected positive high-frequency responses");
  return a;
}

function mask(a,size) {
  if (!(a instanceof Uint8Array) || a.length!==size)
    throw new RangeError("Expected a component-major Uint8Array mask");
  return a;
}

// The same oscillator can occupy a set of edges or faces. Its strength
// contributes to the local coupling norm at every active sample.
function poleBound(poles,medium) {
  validateMaterial({epsilonInf:1,oscillators:poles});
  if (!poles.length) return [0,0];
  const total=new Float64Array(medium.length);
  let resonance=0, coupling=0;
  for (const p of poles) {
    if (p.mask!==undefined) mask(p.mask,total.length);
    resonance=Math.max(resonance,p.omega0);
    for (let i=0;i<total.length;i++) if (!p.mask || p.mask[i]) {
      total[i]+=p.strength;
      coupling=Math.max(coupling,total[i]/medium[i]);
    }
  }
  return [resonance,Math.sqrt(coupling)];
}

function auxiliaries(poles,dt,size) {
  return poles.map(o=>{
    const f=o.strength*dt*dt, w=(o.omega0*dt)**2, d=o.gamma*dt/2;
    if (!positive(f) || !Number.isFinite(w+d)) throw new RangeError("Unresolved pole coefficients");
    const ids=o.mask ? Uint32Array.from(o.mask.keys()).filter(i=>o.mask[i]) : null;
    const n=ids ? ids.length : size;
    return {f,w,d,ids,p:new Float64Array(n),j:new Float64Array(n)};
  });
}

// Advance the currents driven by the old source field. The complementary
// half step will add j to p and subtract it from the field increment.
function currents(poles,source) {
  let loss=0;
  for (const {f,w,d,ids,p,j} of poles) {
    for (let l=0;l<j.length;l++) {
      const i=ids ? ids[l] : l, old=j[l];
      const next=((1-d)*old+f*source[i]-w*p[l])/(1+d);
      loss+=d*(next+old)**2/f;
      j[l]=next;
    }
  }
  return loss;
}

function polarise(poles,increment) {
  for (const {ids,p,j} of poles) for (let l=0;l<j.length;l++) {
    p[l]+=j[l];
    increment[ids ? ids[l] : l]-=j[l];
  }
}

// Separate surface loops for the complex Bloch seams and CPML memories.
// At a magnetic target the differentiated coordinate is half integral.
function surfaces(shape,boundary,bloch,pml,S,forward) {
  const stride=[1,shape[0],shape[0]*shape[1]], n=stride[2]*shape[2];
  const wraps=[], layers=[];
  for (let axis=0;axis<3;axis++) {
    const a=(axis+1)%3,b=(axis+2)%3, count=shape[axis];
    const meta={a:a*n,b:b*n,na:shape[a],nb:shape[b],sa:stride[a],sb:stride[b]};
    if (bloch[axis]!==0) {
      const last=(count-1)*stride[axis];
      wraps.push({...meta,from:forward?0:last,to:forward?last:0,
        shift:-2*Math.sin(bloch[axis]/2)**2,sine:(forward?1:-1)*Math.sin(bloch[axis])});
    }
    if (boundary[axis]!=="cpml") continue;
    for (let i=0;i<count;i++) {
      const pos=i+(forward?.5:0);
      const depth=1-Math.min(pos,count-pos)/pml;
      if (depth<=0 || (!forward && i===0)) continue;
      // Cubic profile with kappa = 1. Conductivity and frequency shift
      // expressed in inverse grid transit times. Match the two curls.
      const sigma=-2*Math.log(1e-7)*depth**3/pml, alpha=.04*(1-depth);
      const decay=Math.exp(-S*(sigma+alpha));
      const weight=sigma*Math.expm1(-S*(sigma+alpha))/(sigma+alpha);
      const step=forward ? (i===count-1 ? 1-count : 1) : -1;
      layers.push({...meta,to:i*stride[axis],offset:step*stride[axis],
        decay,weight,memory:new Float64Array(2*shape[a]*shape[b])});
    }
  }
  return {wraps,layers};
}

function wrap(source,other,out,planes,S,imag) {
  for (const {a,b,na,nb,sa,sb,from,to,shift,sine} of planes) {
    const sin=imag?-sine:sine;
    for (let j=0;j<nb;j++) for (let k=0;k<na;k++) {
      const q=j*sb+k*sa, i=q+from;
      out[q+to+a]+=S*(shift*source[i+b]+sin*other[i+b]);
      out[q+to+b]-=S*(shift*source[i+a]+sin*other[i+a]);
    }
  }
}

function convolution(source,extra,planes,S) {
  extra.fill(0);
  for (const {a,b,na,nb,sa,sb,to,offset,decay,weight,memory} of planes) {
    let l=0;
    for (let j=0;j<nb;j++) for (let k=0;k<na;k++,l+=2) {
      const i=to+j*sb+k*sa;
      const u=decay*memory[l]+weight*(source[i+b+offset]-source[i+b]);
      const v=decay*memory[l+1]+weight*(source[i+a+offset]-source[i+a]);
      memory[l]=u; memory[l+1]=v;
      extra[i+a]+=S*u;
      extra[i+b]-=S*v;
    }
  }
}

function minimum(a) {
  let m=Infinity;
  for (let i=0;i<a.length;i++) m=Math.min(m,a[i]);
  return m;
}

/** Diagonal high-frequency materials, optional passive electric and
 * magnetic poles, and one boundary pair per axis. S = c Δt/spacing. */
export function createVolume({shape,spacing,courant,eps=1,mu=1,pec,
    boundary=["pec","pec","pec"],bloch=[0,0,0],complex=false,pml=8,
    electric=[],magnetic=[],initialE,initialH,initialEi,initialHi}) {
  if (!triple(shape) || !triple(boundary) || !triple(bloch) || !positive(spacing) ||
      typeof complex!=="boolean" || !Number.isSafeInteger(pml) || pml<1)
    throw new RangeError("Invalid grid, phase or PML width");
  for (let a=0;a<3;a++) {
    const n=shape[a], kind=boundary[a];
    if (!Number.isSafeInteger(n) || !["periodic","pec","cpml"].includes(kind) ||
        n<(kind==="periodic"?1:2) || (kind==="cpml" && n<=2*pml) ||
        !Number.isFinite(bloch[a]) || (kind!=="periodic" && bloch[a]!==0))
      throw new RangeError("Invalid extent, boundary or phase on axis "+a);
  }
  const [nx,ny,nz]=shape, n=nx*ny*nz, size=3*n;
  if (!Number.isSafeInteger(size) || size>0xffffffff) throw new RangeError("Grid too large");
  eps=coefficient(eps,size); mu=coefficient(mu,size);
  pec=pec===undefined ? new Uint8Array(size) : mask(pec,size).slice();
  const edges=[];
  for (let z=0,i=0;z<nz;z++) for (let y=0;y<ny;y++) for (let x=0;x<nx;x++,i++) {
    const a=x===0&&boundary[0]!=="periodic", b=y===0&&boundary[1]!=="periodic",
      d=z===0&&boundary[2]!=="periodic";
    if (b||d) pec[i]=1;
    if (a||d) pec[i+n]=1;
    if (a||b) pec[i+2*n]=1;
  }
  for (let i=0;i<size;i++) if (pec[i]) edges.push(i);
  const clamp=Uint32Array.from(edges);
  const [we,be]=poleBound(electric,eps), [wm,bm]=poleBound(magnetic,mu);
  // A Frobenius bound on the three-by-three block operator of the
  // staggered system. See docs/volume.md for the mass scaling.
  const wave=2*Math.sqrt(3)*c/spacing/Math.sqrt(minimum(eps))/Math.sqrt(minimum(mu));
  const dtMax=2/Math.hypot(wave,we,wm,be,bm);
  const S=courant===undefined ? .8*dtMax*c/spacing : courant, dt=S*spacing/c;
  if (!positive(dtMax) || !positive(S) || !positive(dt) || !(dt<dtMax))
    throw new RangeError("Expected a positive time step below the bulk CFL limit");
  complex=complex || bloch.some(x=>x!==0) || initialEi!==undefined || initialHi!==undefined;
  function channel(imag) {
    const e=field(imag?initialEi:initialE,size), h=field(imag?initialHi:initialH,size);
    for (const i of clamp) e[i]=0;
    return {imag,e,h,ep:auxiliaries(electric,dt,size),mp:auxiliaries(magnetic,dt,size),
      front:surfaces(shape,boundary,bloch,pml,S,true),back:surfaces(shape,boundary,bloch,pml,S,false)};
  }
  const real=channel(false), imag=complex ? channel(true) : null;
  const tmp=new Float64Array(size), extra=boundary.includes("cpml") ? new Float64Array(size) : null;
  const factor=epsilon0*spacing**3/2;
  if (!positive(factor)) throw new RangeError("Unresolved energy scale");
  let steps=0,loss=0,escaped=0;
  function advance(ch,other,forward) {
    const input=forward?ch.e:ch.h, output=forward?ch.h:ch.e;
    const medium=forward?mu:eps, planes=forward?ch.front:ch.back;
    curl(input,tmp,nx,ny,nz,S,forward);
    if (planes.wraps.length)
      wrap(input,forward?other.e:other.h,tmp,planes.wraps,S,ch.imag);
    loss+=currents(forward?ch.ep:ch.mp,input);
    polarise(forward?ch.mp:ch.ep,tmp);
    if (extra) {
      convolution(input,extra,planes.layers,S);
      let out=0;
      for (let i=0;i<size;i++) {
        const prev=output[i], next=prev+(tmp[i]+extra[i])/medium[i];
        if (forward || !pec[i]) out-=extra[i]*(prev+next);
        output[i]=next;
      }
      escaped+=out;
    } else {
      for (let i=0;i<size;i++) output[i]+=tmp[i]/medium[i];
    }
    if (!forward) for (const i of clamp) output[i]=0;
  }

  function step() {
    for (const i of clamp) real.e[i]=0;
    if (imag) for (const i of clamp) imag.e[i]=0;
    advance(real,imag,true);
    if (imag) advance(imag,real,true);
    advance(real,imag,false);
    if (imag) advance(imag,real,false);
    steps++;
  }

  function materialEnergy(poles,source,sign) {
    let sum=0;
    for (const {ids,p,j,f,w} of poles) for (let l=0;l<p.length;l++) {
      const i=ids ? ids[l] : l;
      sum+=(j[l]**2+w*p[l]**2+sign*j[l]*(f*source[i]-w*p[l]))/f;
    }
    return sum;
  }

  function stored(ch,other) {
    curl(ch.e,tmp,nx,ny,nz,S,true);
    if (ch.front.wraps.length) wrap(ch.e,other.e,tmp,ch.front.wraps,S,ch.imag);
    let sum=0;
    for (let i=0;i<size;i++) sum+=eps[i]*ch.e[i]**2+ch.h[i]*(mu[i]*ch.h[i]+tmp[i]);
    return sum+materialEnergy(ch.ep,ch.e,1)+materialEnergy(ch.mp,ch.h,-1);
  }

  function energy() {
    const value=factor*(stored(real,imag)+(imag?stored(imag,real):0));
    if (!Number.isFinite(value)) throw new RangeError("Non-finite volume energy");
    return value;
  }
  const startEnergy=energy();
  function balance() {
    const stored=energy(), absorbed=factor*loss, pmlWork=factor*escaped;
    const residual=stored-startEnergy+absorbed+pmlWork;
    if (!Number.isFinite(residual)) throw new RangeError("Non-finite volume balance");
    return {steps,stored,startEnergy,absorbed,pmlWork,residual};
  }
  return {shape:shape.slice(),spacing,courant:S,dt,dtMax,eps,mu,pec,
    e:real.e,h:real.h,ei:imag?.e??null,hi:imag?.h??null,step,energy,balance};
}
