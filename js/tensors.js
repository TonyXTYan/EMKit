// Decoupled TE and TM waves in a uniaxial medium. SI, exp(+iωt−ik·r).
// The optic axis lies in the xz plane. See docs/tensors.md.
import {abs,abs2,add,cis,div,mul,scale,sqrt,sub} from "./waves.js";

const c=299792458, Z0=1/(8.8541878128e-12*c);
const one=[1,0], zero=[0,0];

function checked(z) {
  if (!Number.isFinite(z[0]) || !Number.isFinite(z[1]))
    throw new RangeError("Unresolved tensor or wave coefficient");
  return z;
}

function passive(x) {
  const z=typeof x==="number" ? [x,0] : x;
  if (!Array.isArray(z) || z.length!==2 || checked(z)[1]>0)
    throw new RangeError("Expected passive relative parameters");
  return z;
}

function principal(x) {
  if (typeof x==="number" || Array.isArray(x)) {
    const z=passive(x);
    return [z,z];
  }
  return [passive(x.perp),passive(x.parallel)];
}

/** Electrostatic laminate limit, optic axis normal to the layers.
 * f is the thickness fraction of constituent a. */
export function laminate(a,b,f) {
  if (!Number.isFinite(f) || f<0 || f>1) throw new RangeError("Invalid fill fraction");
  const x=passive(a), y=passive(b);
  if (f===0 || f===1) {
    const value=f===1 ? x : y;
    return {perp:value.slice(),parallel:value.slice()};
  }
  if (abs(x)===0 && abs(y)===0) return {perp:[0,0],parallel:[0,0]};
  const perp=checked(add(scale(x,f),scale(y,1-f)));
  const a1=scale(y,f), b1=scale(x,1-f), denominator=add(a1,b1);
  if (abs(denominator)<=64*Number.EPSILON*(abs(a1)+abs(b1)))
    throw new RangeError("Unresolved laminate pole");
  // The imaginary part has a definite sign. Avoid numerical gain from
  // cancellation near a lossless constituent.
  const sx=div(x,denominator), sy=div(y,denominator);
  const parallel=checked([mul(sx,y)[0],f*x[1]*abs2(sy)+(1-f)*y[1]*abs2(sx)]);
  return {perp,parallel};
}

// [U,V] = [Eᵧ,−Z₀Hₓ] for TE, [Z₀Hᵧ,Eₓ] for TM. The eigenproblem is
// q [U,V] = [δ,g; f,δ] [U,V]. A diagonal normal-incidence reduction
// avoids dividing by the unused longitudinal response at an exact zero.
function system({eps=1,mu=1,tilt=0,polarisation="TM"},u) {
  if (!Number.isFinite(u) || !Number.isFinite(tilt) || !["TE","TM"].includes(polarisation))
    throw new RangeError("Expected finite tilt and transverse wave number, TE or TM");
  const te=polarisation==="TE";
  const [a,b]=principal(te ? mu : eps), [y]=principal(te ? eps : mu);
  const s=Math.sin(tilt), t=Math.cos(tilt);
  const diagonal=abs(sub(a,b))===0 || s===0 || t===0 || Math.abs(tilt)===Math.PI/2;
  const swap=diagonal && Math.abs(s)>Math.abs(t);
  const B=diagonal ? (swap ? a : b) : add(scale(a,s*s),scale(b,t*t));
  const C=diagonal ? zero : scale(sub(b,a),s*t);
  if (u===0 && diagonal)
    return {te,f:y,g:swap ? b : a,delta:zero,offset:zero,slope:zero};
  if (abs(B)<=64*Number.EPSILON*(abs(a)*s*s+abs(b)*t*t))
    throw new RangeError("Singular longitudinal tensor projection");
  const offset=checked(div([u,0],B)), slope=checked(div(C,B));
  const g=diagonal ? (swap ? b : a) : checked(mul(div(a,B),b));
  const f=checked(sub(y,scale(offset,u))), delta=checked(scale(slope,-u));
  return {te,f,g,delta,offset,slope};
}

function root(f,g) {
  const h=checked(sqrt(mul(f,g)));
  // For exp(−ikz z) the outgoing wave must decay into +z. In a lossless
  // propagating band choose positive flux, including double negatives.
  return h[1]>0 || (h[1]===0 && g[0]<0) ? scale(h,-1) : h;
}

/** Forward eigenmode for a prescribed real u = kₓ/k₀, including high-k.
 * E and H are complex Cartesian SI peak fields for unit U in V/m. */
export function mode({u=0,...options}={}) {
  const {te,f,g,delta,offset,slope}=system(options,u);
  if (abs(g)===0) throw new RangeError("Singular modal normalisation, use slab for the limit");
  const h=root(f,g), q=checked(add(delta,h)), p=checked(div(h,g));
  const x=checked(add(offset,mul(slope,p)));
  const E=te ? [zero.slice(),one.slice(),zero.slice()] : [p,zero.slice(),scale(x,-1)];
  const H=te ? [scale(p,-1/Z0),zero.slice(),scale(x,1/Z0)] : [zero.slice(),[1/Z0,0],zero.slice()];
  const normal=p[0]/(2*Z0), transverse=x[0]/(2*Z0);
  const fluxAngle=normal===0 && transverse===0 ? null : Math.atan2(transverse,normal);
  return {u,q,p,E,H,normal,transverse,fluxAngle};
}

/** Refraction from vacuum into a semi-infinite uniaxial medium.
 * A unit incident tangential E fixes the absolute transmitted fields. */
export function refract({angle=0,...options}={}) {
  if (!Number.isFinite(angle) || Math.abs(angle)>=Math.PI/2)
    throw new RangeError("Expected a non-grazing incidence angle");
  const m=mode({...options,u:Math.sin(angle)});
  const te=options.polarisation==="TE", p0=Math.cos(angle);
  // Boundary matching gives r for U. Its sign flips for tangential TM E.
  const sum=add(m.p,[p0,0]);
  const r=checked(div(scale(sub([p0,0],m.p),te ? 1 : -1),sum));
  const w=checked(div([te ? 2*p0 : 2,0],sum));
  const E=m.E.map(z=>checked(mul(z,w))), H=m.H.map(z=>checked(mul(z,w)));
  const normal=m.normal*abs2(w), transverse=m.transverse*abs2(w);
  const incident=(te ? p0 : 1/p0)/(2*Z0);
  if (![normal,transverse].every(Number.isFinite)) throw new RangeError("Unresolved refracted flux");
  return {...m,E,H,normal,transverse,incident,r,t:E[te ? 1 : 0].slice(),
    R:abs2(r),T:normal/incident};
}

// Multiply both the characteristic denominator and numerator by exp(−iKh).
// This avoids exp(+|Im h| K) in a thick evanescent or absorbing slab.
function scaledFactors(h,K) {
  const w=checked(scale(h,K));
  if (abs(w)<.001) {
    const w2=mul(w,w), w4=mul(w2,w2);
    const cosine=add(sub(one,scale(w2,.5)),scale(w4,1/24));
    const sinc=add(sub(one,scale(w2,1/6)),scale(w4,1/120));
    return {cosine,sine:mul([0,K],sinc),shift:zero};
  }
  const e=scale(cis(-2*w[0]),Math.exp(2*w[1]));
  return {cosine:scale(add(one,e),.5),sine:scale(div(sub(one,e),h),.5),shift:h};
}

/** One uniaxial slab between vacuum ports. Frequency in Hz, thickness in m.
 * r and t refer to tangential electric fields at the two faces. */
export function slab({frequency,thickness,angle=0,...options}) {
  if (![frequency,thickness,angle].every(Number.isFinite) || frequency<=0 ||
      thickness<=0 || Math.abs(angle)>=Math.PI/2)
    throw new RangeError("Expected positive frequency and thickness and a non-grazing angle");
  const K=2*Math.PI*frequency/c*thickness, p0=Math.cos(angle);
  if (!(K>0 && Number.isFinite(K))) throw new RangeError("Unresolved electrical thickness");
  const {te,f,g,delta}=system(options,Math.sin(angle));
  const {cosine,sine,shift}=scaledFactors(root(f,g),K);
  const a=scale(g,p0*p0);
  const denominator=checked(add(scale(cosine,2*p0),mul(add(a,f),sine)));
  const phase=checked(scale(add(delta,shift),K));
  const r=checked(div(mul(te ? sub(a,f) : sub(f,a),sine),denominator));
  const t=checked(div(scale(cis(-phase[0]),2*p0*Math.exp(phase[1])),denominator));
  const R=abs2(r), T=abs2(t);
  if (!Number.isFinite(R+T)) throw new RangeError("Unresolved scattering solution");
  return {r,t,R,T,A:1-R-T};
}
