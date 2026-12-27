// Fourier modal method for lossless, nonmagnetic lamellar gratings.
// exp(+iωt−ik·r), periodic along x, layers stacked towards +z. Invariant y.
// The continuous tangential state (F,G) is (Ey,−Z₀Hx) or (Z₀Hy,Ex) in V/m.
import {add,sub,mul,abs2,scale,cis,sinc} from "./waves.js";
import {symmetric} from "./symmetric.js";
import {solveComplex} from "./scattering.js";

const tau=2*Math.PI, c=299792458, zero=[0,0];
const positive=x=>Number.isFinite(x) && x>0;
const matrix=(n,f)=>Float64Array.from({length:n*n},(_,k)=>f(Math.floor(k/n),k%n));

function product(a,b,n,ta=false,tb=false) {
  return matrix(n,(i,j)=>{
    let x=0;
    for (let k=0;k<n;k++) x+=a[ta?k*n+i:i*n+k]*b[tb?j*n+k:k*n+j];
    return x;
  });
}

// L Lᵀ = A, X = L⁻¹. Positive definite for strictly positive dielectrics.
function cholesky(a,n) {
  const l=new Float64Array(n*n), x=new Float64Array(n*n);
  for (let i=0;i<n;i++) for (let j=0;j<=i;j++) {
    let s=a[i*n+j];
    for (let k=0;k<j;k++) s-=l[i*n+k]*l[j*n+k];
    if (i===j && !(s>0)) throw new RangeError("Unresolved TM material matrix");
    l[i*n+j]=i===j?Math.sqrt(s):s/l[j*n+j];
  }
  for (let i=0;i<n;i++) for (let j=0;j<=i;j++) {
    let s=+(i===j);
    for (let k=j;k<i;k++) s-=l[i*n+k]*x[k*n+j];
    x[i*n+j]=s/l[i*n+i];
  }
  return {l,x};
}

function layerModes(u,te,eigen,{epsilon,background=1,fill=1},incident,normal) {
  const n=u.length;
  if (!positive(epsilon) || !positive(background) || !(fill>=0 && fill<=1 && Number.isFinite(fill)))
    throw new RangeError("Expected positive relative permittivities and a fill fraction in [0,1]");
  if (fill===0 || fill===1 || epsilon===background) {
    const e=fill===0?background:epsilon;
    const U=matrix(n,(i,j)=>+(i===j));
    // sin θ rounds to one before cos θ vanishes near grazing incidence.
    const q2=u.map((x,i)=>i===(n-1)/2 && e===incident ? normal**2 : e-x*x);
    return {q2,U,W:te ? U : U.map(x=>x/e)};
  }
  // Origin at ridge centre. The displacement of each layer is applied
  // later as a diagonal change of Fourier basis on both tangential fields.
  const box=(a,b)=>matrix(n,(i,j)=>i===j ? fill*a+(1-fill)*b :
    fill===0 || fill===1 ? 0 : (a-b)*fill*sinc(Math.PI*(i-j)*fill));
  const e=box(epsilon,background);
  if (te) {
    for (let i=0;i<n;i++) e[i*n+i]-=u[i]**2;
    const {values,vectors}=eigen(e);
    return {q2:values,U:vectors,W:vectors};
  }
  // Li factorisation: Ex uses the convolution of 1/ε, Ez the inverse
  // convolution of ε. (I − K E⁻¹ K) U = q² B U. Whiten B = L Lᵀ.
  const {x:inv}=cholesky(e,n), ei=product(inv,inv,n,true);
  const a=matrix(n,(i,j)=>+(i===j)-u[i]*ei[i*n+j]*u[j]);
  const {l,x}=cholesky(box(1/epsilon,1/background),n);
  const m=product(product(x,a,n),x,n,false,true);
  for (let i=0;i<n;i++) for (let j=0;j<i;j++)
    m[i*n+j]=m[j*n+i]=(m[i*n+j]+m[j*n+i])/2;
  const {values,vectors}=eigen(m);
  return {q2:values,U:product(x,vectors,n,true),W:product(l,vectors,n)};
}

// Local basis columns [Fa,Fb,Ga,Gb]. For thick evanescent modes, use
// inward decays anchored at opposite faces. A regular cosine/sinc basis
// spans both independent solutions even at the exact Rayleigh threshold.
function basis(lambda,L,z) {
  const h=Math.sqrt(Math.abs(lambda)), x=h*z;
  if (lambda<0 && h*L>.5) {
    const a=Math.exp(-x),b=Math.exp(-h*(L-z));
    return [[a,0],[b,0],[0,-h*a],[0,h*b]];
  }
  const a=lambda<0?Math.cosh(x):Math.cos(x);
  const s=lambda<0 && x!==0 ? Math.sinh(x)/h : z*sinc(x);
  return [[a,0],[0,-s],[0,-lambda*s],[a,0]];
}

function admittance(e,u,te) {
  const q2=e-u*u, q=Math.sqrt(Math.abs(q2))/(te?1:e);
  return q2>=0?[q,0]:[0,-q];
}

/** Unit incident F from the left. frequency in Hz, lengths in m, angle in
 * radians. incident, substrate, epsilon and background are relative ε.
 * order retains −order…order. A shift translates the ridge along +x. */
export function grating({frequency,period,angle=0,incident=1,substrate=1,
  polarisation="TE",order=6,layers,eigen=symmetric,solve=solveComplex}) {
  if (![frequency,period,incident,substrate].every(positive) || !Number.isFinite(angle) ||
      Math.abs(angle)>=Math.PI/2 || !["TE","TM"].includes(polarisation))
    throw new RangeError("Use finite positive scales, nongrazing incidence and TE or TM");
  if (!Array.isArray(layers) || !layers.length || !Number.isSafeInteger(order) || order<0)
    throw new RangeError("Expected dielectric layers and a nonnegative Fourier order");
  const n=2*order+1, size=2*n*layers.length;
  if (size>2046) throw new RangeError("Matching matrix exceeds the 64 MiB workspace");
  const te=polarisation==="TE", k=tau*(frequency/c), step=c/frequency/period;
  if (!positive(k) || !positive(step)) throw new RangeError("Unresolved spatial scale");
  const u0=Math.sqrt(incident)*Math.sin(angle);
  const u=Float64Array.from({length:n},(_,i)=>u0+(i-order)*step);
  const normal=Math.sqrt(incident)*Math.cos(angle);
  const left=Array.from(u,x=>admittance(incident,x,te));
  const right=Array.from(u,x=>admittance(substrate,x,te));
  left[order]=[normal/(te?1:incident),0];
  if (substrate===incident) right[order]=left[order];
  const y0=left[order][0];
  if (!positive(y0)) throw new RangeError("Unresolved grazing incidence");
  // The exterior light cone contains order zero. Its farthest edge
  // determines whether any propagating order was omitted.
  const edge=Math.sqrt(Math.max(incident,substrate));
  const missingOpen=(order+1)*step < edge+Math.abs(u0);
  // Translation-invariant stacks cannot excite other harmonics. Remove
  // them exactly, including undriven grazing or guided nullspaces.
  if (order && layers.every(({fill=1,epsilon,background=1})=>
    fill===0 || fill===1 || epsilon===background)) {
    const spec=grating({frequency,period,angle,incident,substrate,polarisation,
      layers,order:0,eigen,solve});
    const pad=v=>Array.from(u,(_,i)=>i===order?v[0]:[0,0]);
    const orders=Array.from(u,(v,i)=>i===order?spec.orders[0]:
      {m:i-order,u:v,r:[0,0],t:[0,0],R:0,T:0});
    function harmonics(j,z) {
      const {F,G,flux}=spec.harmonics(j,z);
      return {F:pad(F),G:pad(G),flux};
    }
    return {...spec,orders,missingOpen,harmonics};
  }
  const a=new Float64Array(2*size*size), b=new Float64Array(2*size);
  b[2*order]=2*y0;
  function set(row,col,z) {
    const pos=2*(size*row+col);
    a[pos]=z[0];a[pos+1]=z[1];
  }
  // Each interior interface contributes two equations per harmonic.
  // Eliminate the exterior outgoing waves by their radiation conditions.
  const sections=layers.map((layer,j)=>{
    const {thickness,shift=0}=layer,L=k*thickness;
    if (!positive(thickness) || !positive(L) || !Number.isFinite(shift))
      throw new RangeError("Expected positive layer thickness and a finite shift");
    const {q2,U,W}=layerModes(u,te,eigen,layer,incident,normal);
    const phase=Array.from(u,(_,i)=>cis(tau*(i-order)*((shift%period)/period)));
    const start=2*j*n;
    function visit(z,emit) {
      for (let m=0;m<n;m++) {
        const mode=basis(q2[m],L,z);
        for (let i=0;i<n;i++) {
          const f=scale(phase[i],U[i*n+m]), g=scale(phase[i],W[i*n+m]);
          for (let l=0;l<2;l++)
            emit(i,start+m+l*n,mul(f,mode[l]),mul(g,mode[l+2]));
        }
      }
    }
    visit(0,(i,col,f,g)=>{
      if (j===0) set(i,col,add(g,mul(left[i],f)));
      else {set(start-n+i,col,scale(f,-1));set(start+i,col,scale(g,-1));}
    });
    visit(L,(i,col,f,g)=>{
      if (j===layers.length-1) set(start+n+i,col,sub(g,mul(right[i],f)));
      else {set(start+n+i,col,f);set(start+2*n+i,col,g);}
    });
    return {visit,thickness,L};
  });
  const x=solve(a,b);
  if (!(x instanceof Float64Array) || x.length!==b.length || !x.every(Number.isFinite))
    throw new RangeError("Invalid scattering solution");
  function harmonics(layer,z) {
    const s=sections[layer];
    if (!Number.isInteger(layer) || !s || !Number.isFinite(z) || z<0 || z>s.thickness)
      throw new RangeError("Use a layer index and a local depth within the layer");
    const F=Array(n).fill(zero),G=Array(n).fill(zero);
    s.visit(z===s.thickness?s.L:k*z,(i,col,f,g)=>{
      const coeff=[x[2*col],x[2*col+1]];
      F[i]=add(F[i],mul(f,coeff));G[i]=add(G[i],mul(g,coeff));
    });
    let flux=0;
    for (let i=0;i<n;i++) flux+=F[i][0]*G[i][0]+F[i][1]*G[i][1];
    if (!Number.isFinite(flux)) throw new RangeError("Field outside numeric range");
    return {F,G,flux:flux/y0};
  }
  const entrance=harmonics(0,0),exit=harmonics(sections.length-1,sections.at(-1).thickness);
  let R=0,T=0;
  const orders=Array.from(u,(v,i)=>{
    const r=sub(entrance.F[i],[+(i===order),0]), t=exit.F[i];
    const reflected=abs2(r)*left[i][0]/y0, transmitted=abs2(t)*right[i][0]/y0;
    R+=reflected; T+=transmitted;
    return {m:i-order,u:v,r,t,R:reflected,T:transmitted};
  });
  if (!Number.isFinite(R+T)) throw new RangeError("Diffraction efficiency outside numeric range");
  return {orders,R,T,residual:1-R-T,missingOpen,harmonics};
}
