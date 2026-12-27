// Forward optical carriers exp(i(kz−ωt)). Envelopes in √W, distance in m.
import {sinc} from './waves.js'

function overlap(a,b) {
  return a.buffer===b.buffer && a.byteOffset<b.byteOffset+b.byteLength &&
    b.byteOffset<a.byteOffset+a.byteLength
}

/** Exact scalar self-phase rotation. factor is in W⁻¹ and offset in radians.
 * Mutates two disjoint Float64Array views only after validating the full batch. */
export function phase(re,im,factor,offset=0) {
  if (!(re instanceof Float64Array && im instanceof Float64Array))
    throw new TypeError('Use binary64 quadratures')
  if (!re.length || re.length!==im.length || overlap(re,im) ||
      !Number.isFinite(factor) || !Number.isFinite(offset))
    throw new RangeError('Use disjoint nonempty quadratures and finite phase coefficients')
  // A pure offset remains well defined even if the power overflows.
  // With nonzero factor, finite squared amplitude bounds both outputs.
  const cos=Math.cos(offset), sin=Math.sin(offset)
  for (let i=0;i<re.length;i++) {
    const x=re[i], y=im[i]
    if (factor===0) {
      if (!Number.isFinite(x)||!Number.isFinite(y)||
          !Number.isFinite(x*cos-y*sin)||!Number.isFinite(x*sin+y*cos))
        throw new RangeError('Rotated field outside numeric range')
    } else if (!Number.isFinite(factor*(x*x+y*y)+offset)) {
      throw new RangeError('Phase outside numeric range')
    }
  }
  for (let i=0;i<re.length;i++) {
    const x=re[i], y=im[i], theta=factor===0?offset:factor*(x*x+y*y)+offset
    const c=factor===0?cos:Math.cos(theta), s=factor===0?sin:Math.sin(theta)
    re[i]=x*c-y*s
    im[i]=x*s+y*c
  }
}

const positive=x=>Number.isFinite(x)&&x>0

/** Effective copolarised scalar coefficient in 1/(W m). n2 in m²/W. */
export function coefficient({frequency,n2,area}) {
  if (!positive(frequency)||!positive(area)||!Number.isFinite(n2))
    throw new RangeError('Use positive frequency and effective area and finite n2')
  const gamma=2*Math.PI*frequency/299792458*n2/area
  if (!Number.isFinite(gamma)||(gamma===0&&n2!==0)) throw new RangeError('Kerr coefficient outside numeric range')
  return gamma
}

function checkState(x,stride) {
  if (!(x instanceof Float64Array)) throw new TypeError('Use a Float64Array for optical quadratures')
  if (!x.length || x.length%stride || !x.every(Number.isFinite))
    throw new RangeError('Use nonempty complete finite optical rows')
}

const power=(x,i)=>x[i]*x[i]+x[i+1]*x[i+1]

function rotations(state,factors,cross,splitPump) {
  const stride=2*factors.length
  for (let i=0;i<state.length;i+=stride) {
    let total=0
    for (let j=0;j<stride;j+=2) total+=power(state,i+j)
    for (let j=0;j<stride;j+=2) {
      const k=i+j, a=state[k], b=state[k+1]
      // The two identical pump slots in the degenerate reduction belong
      // to one field, so together they contribute SPM rather than XPM.
      const own=power(state,k)*(splitPump&&j<4?2:1)
      const theta=factors[j/2]*(own+cross*(total-own))
      if (!Number.isFinite(theta)) throw new RangeError('Kerr phase outside numeric range')
      const c=Math.cos(theta), s=Math.sin(theta)
      state[k]=a*c-b*s
      state[k+1]=a*s+b*c
    }
  }
}

/** Exact SPM and XPM without coherent exchange. Each row contains one
 * complex pair per channel. factors holds γⱼ L in W⁻¹ per channel. */
export function crossPhase(state,factors,cross=2) {
  if (!(factors instanceof Float64Array)||!factors.length||!factors.every(Number.isFinite)||
      !Number.isFinite(cross)||overlap(state,factors)) throw new RangeError('Invalid phase coefficients')
  checkState(state,2*factors.length)
  const output=state.slice()
  rotations(output,factors,cross,false)
  state.set(output)
}

/** In-place implicit midpoint exchange A + B ↔ C + D on independent
 * complex rows. weights are frequency ratios, p + i q includes 2γ Δz.
 * The signed nonlinear phase rotations are integrated separately. */
export function mix4(state,weights,p,q) {
  checkState(state,8)
  if (!(weights instanceof Float64Array)||weights.length!==4||!weights.every(positive)||
      overlap(state,weights)||!Number.isFinite(p)||!Number.isFinite(q)||
      Math.abs(weights[0]+weights[1]-2)>1e-12||Math.abs(weights[2]+weights[3]-2)>1e-12)
    throw new RangeError('Invalid four-wave coupling or frequency ratios')
  const out=new Float64Array(state.length)
  const [wa,wb,wc,wd]=weights
  for (let i=0;i<state.length;i+=8) {
    const a=state[i], b=state[i+1], c=state[i+2], d=state[i+3]
    const e=state[i+4], f=state[i+5], g=state[i+6], h=state[i+7]
    let x=a,y=b,u=c,v=d,r=e,s=f,j=g,l=h
    for (let iter=0;iter<=12;iter++) {
      const ar=x*u-y*v, ai=x*v+y*u, cr=r*j-s*l, ci=r*l+s*j
      const tx=p*cr+q*ci, ty=p*ci-q*cr // conj(P) C D
      const ux=p*ar-q*ai, uy=p*ai+q*ar // P A B
      const X=a+wa*(tx*v-ty*u)/2, Y=b+wa*(tx*u+ty*v)/2
      const U=c+wb*(tx*y-ty*x)/2, V=d+wb*(tx*x+ty*y)/2
      const R=e+wc*(ux*l-uy*j)/2, S=f+wc*(ux*j+uy*l)/2
      const J=g+wd*(ux*s-uy*r)/2, L=h+wd*(ux*r+uy*s)/2
      if (iter===12) {
        const error=Math.max(Math.abs(X-x),Math.abs(Y-y),Math.abs(U-u),Math.abs(V-v),
          Math.abs(R-r),Math.abs(S-s),Math.abs(J-j),Math.abs(L-l))
        const norm=Math.max(Math.abs(a),Math.abs(b),Math.abs(c),Math.abs(d),
          Math.abs(e),Math.abs(f),Math.abs(g),Math.abs(h))
        if (!(error<=1e-13*norm)) throw new RangeError('Four-wave midpoint unresolved. Increase steps.')
        break
      }
      x=X;y=Y;u=U;v=V;r=R;s=S;j=J;l=L
    }
    out[i]=2*x-a;out[i+1]=2*y-b;out[i+2]=2*u-c;out[i+3]=2*v-d
    out[i+4]=2*r-e;out[i+5]=2*s-f;out[i+6]=2*j-g;out[i+7]=2*l-h
  }
  if (!out.every(Number.isFinite)) throw new RangeError('Four-wave field outside numeric range')
  state.set(out)
}

function split(input) {
  const state=new Float64Array(input.length/6*8)
  for (let i=0,j=0;i<input.length;i+=6,j+=8) {
    state[j]=state[j+2]=input[i]*Math.SQRT1_2
    state[j+1]=state[j+3]=input[i+1]*Math.SQRT1_2
    state.set(input.subarray(i+2,i+6),j+4)
  }
  return state
}

function combine(state) {
  const output=new Float64Array(state.length/8*6)
  for (let i=0,j=0;i<state.length;i+=8,j+=6) {
    output[j]=(state[i]+state[i+2])*Math.SQRT1_2
    output[j+1]=(state[i+1]+state[i+3])*Math.SQRT1_2
    output.set(state.subarray(i+4,i+8),j+2)
  }
  return output
}

/** Four distinguishable frequencies [A,B,C,D] with fA+fB=fC+fD, or
 * degenerate pump [P,S,I] with 2 fP=fS+fI. Mismatch is kC+kD−kA−kB
 * in rad/m. γ is evaluated at (fA+fB)/2. Each input row is independent. */
export function fourWave({input,frequencies,length,gamma,mismatch=0,steps=128,
  degenerate=false,phaseModulation=true,mix=mix4}) {
  if (typeof degenerate!=='boolean'||typeof phaseModulation!=='boolean'||
      !positive(length)||!Number.isFinite(gamma)||!Number.isFinite(mismatch)||
      !Number.isSafeInteger(steps)||steps<1) throw new RangeError('Invalid four-wave settings')
  const channels=degenerate?3:4
  checkState(input,2*channels)
  if (!(Array.isArray(frequencies)||frequencies instanceof Float64Array)||
      frequencies.length!==channels||new Set(frequencies).size!==channels||
      !Array.from(frequencies).every(positive)) throw new RangeError('Use distinct positive carrier frequencies')
  const f=degenerate?[frequencies[0],...frequencies]:frequencies
  const reference=(f[0]+f[1])/2
  const weights=Float64Array.from(f,x=>x/reference)
  if (!weights.every(positive)||Math.abs(weights[2]+weights[3]-2)>1e-12)
    throw new RangeError('Require fA + fB = fC + fD')

  const state=degenerate?split(input):input.slice()
  let peak=0
  for (let i=0;i<state.length;i+=8) {
    peak=Math.max(peak,power(state,i)+power(state,i+2)+power(state,i+4)+power(state,i+6))
  }
  const count=Math.ceil(Math.max(steps,length*2*Math.abs(gamma)*peak/.04,length*Math.abs(mismatch)/.2))
  const h=length/count
  if (!Number.isSafeInteger(count)||!positive(h)) throw new RangeError('Unresolved longitudinal mesh')
  const half=weights.map(w=>w*gamma*h/2), full=half.map(x=>x*2)
  const gain=2*gamma*h*sinc(mismatch*h/2)
  if (phaseModulation) rotations(state,half,2,degenerate)
  for (let j=0;j<count;j++) {
    const phi=-mismatch*h*(j+.5)
    mix(state,weights,gain*Math.cos(phi),gain*Math.sin(phi))
    if (phaseModulation) rotations(state,j===count-1?half:full,2,degenerate)
  }
  const output=degenerate?combine(state):state
  const powers=new Float64Array(output.length/2)
  let maxError=0
  for (let i=0;i<input.length;i+=2*channels) {
    let total=0,sum=0,net=0
    const delta=[]
    for (let j=0;j<channels;j++) {
      const k=i+2*j, before=power(input,k), after=power(output,k)
      if (!Number.isFinite(after)) throw new RangeError('Optical power outside numeric range')
      powers[k/2]=after
      total+=before
      sum+=after-before
      delta.push(after-before)
    }
    // ΔPₐ/wₐ = ΔPᵦ/wᵦ = −ΔP꜀/w꜀ = −ΔPᴅ/wᴅ, with denominators
    // cleared. A degenerate pump supplies two pump photons per pair.
    if (degenerate) delta.splice(0,1,delta[0]/2,delta[0]/2)
    for (let j=1;j<4;j++) net=Math.max(net,Math.abs(delta[0]*weights[j]+(j===1?-1:1)*delta[j]*weights[0]))
    maxError=Math.max(maxError,Math.max(net,Math.abs(sum))/(total||1))
  }
  return {output,powers,steps:count,maxError}
}
