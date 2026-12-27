// Lossless collinear three-wave mixing of distinguishable modes in SI.
// A and B are the lower carriers and C the sum carrier. exp(i(kz−ωt)).
// Complex quadratures in √W, frequencies in Hz, propagation lengths in m.
import {abs2, cis, mul, scale, sinc} from './waves.js'

const c=299792458, eps0=8.8541878128e-12
const positive=x=>Number.isFinite(x)&&x>0
const triple=a=>(Array.isArray(a)||a instanceof Float64Array)&&a.length===3&&
  positive(a[0])&&positive(a[1])&&positive(a[2])

function ratio(f) {
  if (!triple(f) || Math.abs((f[0]+f[1])/f[2]-1)>1e-12)
    throw new RangeError('Require positive frequencies with fA + fB = fC')
  const w=f[0]/f[2]
  if (!(w>0 && w<1 && Math.abs((1-w)/(f[1]/f[2])-1)<1e-10))
    throw new RangeError('Unresolved frequency ratio')
  return w
}

/** Plane-wave coefficient in 1/(m √W) for a common top-hat area in m².
 * dEff is the signed contracted coefficient in m/V before domain reversal. */
export function coupling({frequencies,indices,dEff,area}) {
  ratio(frequencies)
  if (!triple(indices)||!Number.isFinite(dEff)||!positive(area))
    throw new RangeError('Use three positive phase indices, finite dEff and positive area')
  const k=2*Math.PI*frequencies[2]/c*dEff*Math.sqrt(2/(eps0*c*area*indices[0]*indices[1]*indices[2]))
  if (!Number.isFinite(k)||(k===0&&dEff!==0)) throw new RangeError('Coupling outside numeric range')
  return k
}

function checkState(x) {
  if (!(x instanceof Float64Array)) throw new TypeError('Use a Float64Array for optical quadratures')
  if (!x.length || x.length%6 || !x.every(Number.isFinite))
    throw new RangeError('Use finite rows [Ar,Ai,Br,Bi,Cr,Ci]')
}

/** In-place midpoint exchange for independent rows. P = p + iq is the
 * integrated coupling. Twelve updates followed by a residual evaluation.
 * A failing cell leaves the entire batch unchanged. */
export function mix3(state,weight,p,q) {
  checkState(state)
  if (!(Number.isFinite(weight)&&weight>0&&weight<1&&Number.isFinite(p)&&Number.isFinite(q)))
    throw new RangeError('Use fA/fC in (0,1) and finite integrated coupling')
  const out=new Float64Array(state.length)
  for (let i=0;i<state.length;i+=6) {
    const a=state[i], b=state[i+1], c=state[i+2], d=state[i+3], e=state[i+4], f=state[i+5]
    let x=a,y=b,u=c,v=d,r=e,s=f
    for (let k=0;k<=12;k++) {
      // t = conj(P) C, h = A B at the trial midpoint.
      const tx=p*r+q*s, ty=p*s-q*r, hx=x*u-y*v, hy=x*v+y*u
      const X=a+weight*(tx*v-ty*u)/2, Y=b+weight*(tx*u+ty*v)/2
      const U=c+(1-weight)*(tx*y-ty*x)/2, V=d+(1-weight)*(tx*x+ty*y)/2
      const R=e-(p*hy+q*hx)/2, S=f+(p*hx-q*hy)/2
      if (k===12) {
        const error=Math.max(Math.abs(X-x),Math.abs(Y-y),Math.abs(U-u),Math.abs(V-v),Math.abs(R-r),Math.abs(S-s))
        const norm=Math.max(Math.abs(a),Math.abs(b),Math.abs(c),Math.abs(d),Math.abs(e),Math.abs(f))
        if (!(error<=1e-13*norm)) throw new RangeError('Three-wave midpoint unresolved. Increase steps.')
        break
      }
      x=X;y=Y;u=U;v=V;r=R;s=S
    }
    out[i]=2*x-a;out[i+1]=2*y-b;out[i+2]=2*u-c;out[i+3]=2*v-d
    out[i+4]=2*r-e;out[i+5]=2*s-f
  }
  if (!out.every(Number.isFinite)) throw new RangeError('Three-wave field outside numeric range')
  state.set(out)
}

function powers(x) {
  const p=new Float64Array(x.length/2)
  for (let j=0;j<p.length;j++) {
    p[j]=x[2*j]**2+x[2*j+1]**2
    if (!Number.isFinite(p[j])) throw new RangeError('Optical power outside numeric range')
  }
  return p
}

function propagation(length,coupling,mismatch) {
  if (!positive(length)||!Number.isFinite(coupling)||!Number.isFinite(mismatch))
    throw new RangeError('Use a positive length, finite coupling and finite mismatch')
}

/** Depleted SFG, DFG or OPA. Each input row is a separate experiment with
 * the same signed coupling and Δk = kC − kA − kB. A domain string assigns
 * signs in equal lengths. steps is a lower bound across the full crystal. */
export function threeWave({input,frequencies,length,coupling,mismatch=0,domains='+',steps=128,mix=mix3}) {
  checkState(input)
  propagation(length,coupling,mismatch)
  const weight=ratio(frequencies)
  if (typeof domains!=='string'||!/^[-+]+$/.test(domains)||!Number.isSafeInteger(steps)||steps<1)
    throw new RangeError('Use a sequence of + or − signs and a positive integer step count')
  const initial=powers(input), output=input.slice()
  let peak=0
  for (let i=0;i<initial.length;i+=3) peak=Math.max(peak,initial[i]+initial[i+1]+initial[i+2])
  const target=Math.max(steps,length*Math.abs(coupling)*Math.sqrt(peak)/.04,length*Math.abs(mismatch)/.2)
  const perDomain=Math.ceil(target/domains.length)
  const count=perDomain*domains.length, h=length/count
  if (!Number.isSafeInteger(count)||!positive(h)) throw new RangeError('Unresolved longitudinal mesh')
  const gain=h*coupling*sinc(mismatch*h/2)
  for (let j=0;j<count;j++) {
    const signed=domains[Math.floor(j/perDomain)]==='+'?gain:-gain
    const phi=-mismatch*h*(j+.5)
    mix(output,weight,signed*Math.cos(phi),signed*Math.sin(phi))
  }
  const final=powers(output)
  let maxError=0
  for (let i=0;i<initial.length;i+=3) {
    const da=final[i]-initial[i],db=final[i+1]-initial[i+1],dc=final[i+2]-initial[i+2]
    const total=initial[i]+initial[i+1]+initial[i+2]
    const error=Math.max(Math.abs(da+weight*dc),Math.abs(db+(1-weight)*dc),Math.abs(da+db+dc))
    maxError=Math.max(maxError,error/(total||1))
  }
  return {output,powers:final,steps:count,maxError}
}

const uniform=domains=>typeof domains==='string'&&/^([+-])\1*$/.test(domains)

/** Signal power gain in the undepleted, uniform-pump limit, with zero
 * incident idler. Retains the oscillatory and zero-gain-exponent branches. */
export function opaGain({frequencies,length,coupling,pumpPower,mismatch=0,domains='+'}) {
  const w=ratio(frequencies)
  propagation(length,coupling,mismatch)
  if (!uniform(domains)) throw new RangeError('Analytic gain requires uniform coupling')
  if (!(Number.isFinite(pumpPower)&&pumpPower>=0)) throw new RangeError('Use nonnegative pump power')
  if (coupling===0 || pumpPower===0) return 1
  // Scale by pump amplitude before squaring. Even when κ² overflows,
  // the integrated gain at a very weak pump can be well resolved.
  const g2=(coupling*Math.sqrt(pumpPower)*Math.sqrt(w*(1-w))*length)**2
  const x=g2-(mismatch*length/2)**2
  const gain=1+g2*(x>0?Math.sinh(Math.sqrt(x))/Math.sqrt(x):sinc(Math.sqrt(-x)))**2
  if (!Number.isFinite(gain)) throw new RangeError('Small-signal gain outside numeric range')
  return gain
}

/** Matched singly resonant oscillator threshold in pump watts.
 * feedback is the fraction of signal power returned after the crystal. */
export function opoThreshold({frequencies,length,coupling,feedback,mismatch=0,domains='+'}) {
  const w=ratio(frequencies)
  propagation(length,coupling,mismatch)
  if (!Number.isFinite(feedback)||!(feedback>0&&feedback<1)||coupling===0||mismatch!==0||
      !uniform(domains))
    throw new RangeError('Threshold requires partial feedback and nonzero uniform matched coupling')
  const gain=Math.asinh(Math.sqrt(1-feedback)/Math.sqrt(feedback))
  const threshold=(gain/(coupling*length))**2/(w*(1-w))
  if (!positive(threshold)) throw new RangeError('Threshold outside numeric range')
  return threshold
}

/** Singly resonant A. Reinject the complex signal through a lossless
 * output coupler. Fresh pump C and zero incident idler B on every pass.
 * seed and pump are complex pairs in √W. No spontaneous emission. */
export function opo({seed,pump,feedback,phase=0,roundTrips=100,...crystal}) {
  const pair=v=>Array.isArray(v)&&v.length===2&&Number.isFinite(v[0])&&Number.isFinite(v[1])
  if (!pair(pump)||!pair(seed)||!Number.isFinite(feedback)||!(feedback>0&&feedback<1)||
      !Number.isSafeInteger(roundTrips)||roundTrips<1||!Number.isFinite(phase))
    throw new RangeError('Use finite pump and seed pairs, phase and positive trips with partial feedback')
  const rotate=scale(cis(phase),Math.sqrt(feedback))
  const trips=[]
  let signal=seed,maxError=0
  for (let j=0;j<roundTrips;j++) {
    const input=new Float64Array([...signal,0,0,...pump])
    const result=threeWave({...crystal,input})
    const [ar,ai,br,bi,cr,ci]=result.output
    const emitted=scale([ar,ai],Math.sqrt(1-feedback))
    signal=mul(rotate,[ar,ai])
    maxError=Math.max(maxError,result.maxError)
    trips.push({signal,emitted,idler:[br,bi],pump:[cr,ci],signalPower:abs2(signal),
      outputPower:abs2(emitted),steps:result.steps})
  }
  return {trips,signal,maxError}
}
