// Quasistatic mixtures, vacuum-port slab retrieval and a thin-wire split ring.
// Relative material parameters. SI, exp(+iωt), forward exp(−ikz).
import {abs,add,arg,div,mul,scale,sqrt,sub} from './waves.js'

const c=299792458, mu0=1.25663706212e-6, eps0=1/(mu0*c*c), tau=2*Math.PI
const positive=x=>Number.isFinite(x)&&x>0
const one=[1,0]
const pair=z=>Array.isArray(z)&&z.length===2&&Number.isFinite(z[0])&&Number.isFinite(z[1])

function checked(z) {
  if (!pair(z)) throw new RangeError('Unresolved complex response')
  return z
}

function mixture(host,inclusion,fraction) {
  const h=typeof host==='number'?[host,0]:host
  const i=typeof inclusion==='number'?[inclusion,0]:inclusion
  if (![h,i].every(z=>pair(z)&&z[1]<=0&&positive(abs(z)))||
      !(Number.isFinite(fraction)&&fraction>=0&&fraction<=1))
    throw new RangeError('Use nonzero passive constituents and a volume fraction in [0,1]')
  const m=Math.max(abs(h),abs(i))
  if (fraction===0||abs(sub(h,i))===0) return {end:h.slice()}
  if (fraction===1) return {end:i.slice()}
  const normal=z=>[z[0]/m,z[1]/m]
  return {h:normal(h),i:normal(i),m}
}

/** Dipolar response of spherical inclusions in a specified host. */
export function maxwellGarnett({host,inclusion,fraction:f}) {
  const {h,i,m,end}=mixture(host,inclusion,f)
  if (end) return end
  const numerator=add(scale(i,1+2*f),scale(h,2*(1-f)))
  const denominator=add(scale(i,1-f),scale(h,2+f))
  if (abs(denominator)<=1e-14*(abs(i)*(1-f)+abs(h)*(2+f)))
    throw new RangeError('Unresolved Maxwell–Garnett pole')
  return checked(scale(div(mul(h,numerator),denominator),m))
}

/** Symmetric spherical Bruggeman closure. Select by passivity, including
 * the limiting-absorption branch for opposite-sign real constituents. */
export function bruggeman({host,inclusion,fraction:f}) {
  const {h,i,m,end}=mixture(host,inclusion,f)
  if (end) return end
  const b=add(scale(h,2-3*f),scale(i,3*f-1)), product=mul(h,i)
  const root=sqrt(add(mul(b,b),scale(product,8)))
  let a=scale(add(b,root),.25), d=scale(sub(b,root),.25)
  // Avoid subtractive cancellation in the smaller root via Viète.
  if (abs(a)>abs(d)) d=div(scale(product,-.5),a)
  else if (abs(d)>0) a=div(scale(product,-.5),d)
  const result=a[1]===d[1] ? (b[0]+4*(h[0]+i[0])>=0?a:d) : (a[1]<d[1]?a:d)
  return checked(scale(result,m))
}

/** Normal-incidence symmetric vacuum two-port at the slab faces.
 * Choose the integer logarithm branch or the nearest real index to a hint.
 * The measured S pair does not in general fix the absolute branch. */
export function retrieve({reflection:r,transmission:t,frequency,thickness,branch,indexHint}) {
  if (!pair(r)||!pair(t)||!positive(frequency)||!positive(thickness)||
      (branch!==undefined&&(!Number.isSafeInteger(branch)||indexHint!==undefined))||
      (indexHint!==undefined&&!Number.isFinite(indexHint)))
    throw new RangeError('Use finite vacuum S parameters and either a branch or an index hint')
  if (Math.max(abs(add(r,t)),abs(sub(r,t)))>1+1e-10)
    throw new RangeError('The assumed symmetric two-port is active')
  if (abs(t)===0) throw new RangeError('Zero transmission gives no propagation phase')
  const u=add(one,r), v=sub(one,r)
  // Factoring the differences of squares also resolves thin layers.
  const top=mul(add(u,t),sub(u,t)), bottom=mul(add(v,t),sub(v,t))
  if (Math.min(abs(top),abs(bottom))<1e-13)
    throw new RangeError('Slab impedance is unresolved near a transmission degeneracy')
  let z=sqrt(div(top,bottom))
  // p = t / (1 − r Γ) with Γ = (z−1)/(z+1).
  // For a reactive impedance choose the decaying wave before dividing.
  // The growing root's denominator can round to exactly zero.
  const zv=mul(z,v)
  if (z[0]<=1e-10*abs(z)&&abs(sub(u,zv))*abs(add(one,z))>abs(add(u,zv))*abs(sub(one,z)))
    z=scale(z,-1)
  const p=div(mul(t,add(one,z)),add(u,mul(z,v)))
  if (!positive(abs(p))||abs(p)>1+1e-10||z[0]<-1e-10*abs(z))
    throw new RangeError('No resolved passive propagation branch')
  const spacing=c/frequency/thickness, principal=-arg(p)/tau
  const k=indexHint===undefined?(branch??0):Math.round(indexHint/spacing-principal)
  if (!Number.isSafeInteger(k)||!positive(spacing)) throw new RangeError('Unresolved index branch')
  const index=checked([(principal+k)*spacing,Math.log(Math.min(1,abs(p)))*spacing/tau])
  const eps=checked(div(index,z)),mu=checked(mul(index,z))
  const passive=[eps,mu].every(x=>x[1]<=1e-10*abs(x))
  return {index,impedance:z,eps,mu,branch:k,spacing,propagation:p,passive}
}

/** Relative permeability of aligned, independent loaded rings. Frequencies,
 * resonance and damping are in Hz. Return interleaved complex pairs. */
export function ringBatch(frequencies,resonance,damping,filling) {
  if (!(frequencies instanceof Float64Array)||!frequencies.length||!positive(resonance)||
      !Number.isFinite(damping)||damping<0||!positive(filling)||filling>=1)
    throw new RangeError('Use positive resonant frequency, nonnegative damping and filling in (0,1)')
  const out=new Float64Array(2*frequencies.length)
  for (let j=0;j<frequencies.length;j++) {
    const f=frequencies[j]
    if (!positive(f)) throw new RangeError('Use positive frequencies')
    const m=Math.max(f,resonance,damping),x=f/m
    const a=(resonance-f)/m*(resonance/m+x),b=damping/m*x
    const [re,im]=checked(div([filling*x*x,0],[a,b]))
    out[2*j]=1+re
    out[2*j+1]=im
  }
  return out
}

/** One circular thin-wire turn with a narrow straight cut per cubic cell.
 * SI, gap dielectric epsilon, optional lumped load in parallel with gap.
 * Resistance is the total series loss in ohms. */
export function splitRing({radius:a,wireRadius:r,gap,pitch,epsilon=1,capacitance:load=0,resistance}) {
  if (![a,r,gap,pitch,epsilon].every(positive)||r>a/5||gap>r||pitch<=2*(a+r)||
      !Number.isFinite(load)||load<0||!Number.isFinite(resistance)||resistance<0)
    throw new RangeError('Use isolated thin rings, narrow gaps and nonnegative loading')
  const inductance=mu0*a*(Math.log(8*a/r)-2)
  const gapCapacitance=eps0*epsilon*Math.PI*r*r/gap
  const capacitance=gapCapacitance+load, resonance=1/(tau*Math.sqrt(inductance*capacitance))
  const damping=resistance/(tau*inductance), filling=mu0*(Math.PI*a*a)**2/(inductance*pitch**3)
  const electricalPitch=pitch*resonance/c
  if (![inductance,gapCapacitance,capacitance,resonance,filling,electricalPitch].every(positive)||
      !Number.isFinite(damping)||filling>=1) throw new RangeError('Unresolved circuit geometry')
  const sweep=(frequencies,backend=ringBatch)=>backend(frequencies,resonance,damping,filling)
  const mu=frequency=>Array.from(sweep(new Float64Array([frequency])))
  return {inductance,gapCapacitance,capacitance,resonance,damping,Q:resonance/damping,
    filling,electricalPitch,sweep,mu}
}
