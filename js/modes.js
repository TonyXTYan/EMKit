// SI, exp(+iωt−ik·r), rectangular conductors at x=0,a and y=0,b.
import {cis,mul,scale} from './waves.js'
import {layerTransfer} from './multilayer.js'

const c = 299792458, eps0 = 8.8541878128e-12, mu0 = 1/(eps0*c*c)
const tau = 2*Math.PI
const positive = x => Number.isFinite(x) && x>0
const index = x => Number.isSafeInteger(x) && x>=0

function crossSection({width,height,m,n,polarisation='TE',eps=1,mu=1}) {
  const te = polarisation==='TE'
  if (![width,height,eps,mu].every(positive) || !index(m) || !index(n) ||
      !['TE','TM'].includes(polarisation) || (te ? m+n===0 : m===0||n===0))
    throw new RangeError('Invalid PEC section or mode indices')
  const kx=m*Math.PI/width, ky=n*Math.PI/height, kc=Math.hypot(kx,ky)
  const speed=c/Math.sqrt(eps*mu), cutoff=speed*kc/tau
  if (![speed,kc*kc,cutoff].every(positive)) throw new RangeError('Section outside numeric range')
  return {te,kx,ky,kc,speed,cutoff,width,height,eps,mu,polarisation}
}

// The axial phasor has unit peak H_z (TE, A/m) or E_z (TM, V/m).
// Transverse fields follow from Maxwell's curl equations.
function evaluator(section,frequency,axial,length=Infinity) {
  const {width,height,kx,ky,kc,eps,mu,te}=section
  const factor=tau*frequency*(te ? mu*mu0 : -eps*eps0)/(kc*kc)
  return (x,y,z)=>{
    if (![x,y,z].every(Number.isFinite) || x<0 || x>width || y<0 || y>height || z<0 || z>length)
      throw new RangeError('Sample outside the conducting walls')
    const sx=Math.sin(kx*x), cx=Math.cos(kx*x), sy=Math.sin(ky*y), cy=Math.cos(ky*y)
    const psi=te ? cx*cy : sx*sy
    const dx=kx*(te ? -sx*cy : cx*sy), dy=ky*(te ? -cx*sy : sx*cy)
    const [f,df]=axial(z)
    const primary=[scale(df,dx/(kc*kc)),scale(df,dy/(kc*kc)),scale(f,psi)]
    const g=mul([0,factor],f)
    const transverse=[scale(g,-dy),scale(g,dx),[0,0]]
    if (![...primary,...transverse].flat().every(Number.isFinite)) throw new RangeError('Field outside numeric range')
    return te ? {E:transverse,H:primary} : {E:primary,H:transverse}
  }
}

/** PEC cavity with conducting caps at z=0 and length. */
export function rectangularMode(options) {
  const section=crossSection(options), {length,p}=options
  if (!positive(length)||!index(p)||(section.te && p===0)) throw new RangeError('Invalid cap spacing or axial index')
  const kz=p*Math.PI/length, frequency=section.speed*Math.hypot(section.kc,kz)/tau
  if (!positive(frequency)) throw new RangeError('Frequency outside numeric range')
  const axial=z=>section.te
    ? [[Math.sin(kz*z),0],[kz*Math.cos(kz*z),0]]
    : [[Math.cos(kz*z),0],[-kz*Math.sin(kz*z),0]]
  return {...section,kz,frequency,field:evaluator(section,frequency,axial,length)}
}

/** Forward or decaying mode in a uniform PEC guide at a given frequency. */
export function waveguideMode(options) {
  const section=crossSection(options), {frequency}=options, {speed,cutoff}=section
  if (!positive(frequency)) throw new RangeError('Use positive frequency in Hz')
  const wavenumber=tau/speed*Math.sqrt(Math.abs(frequency-cutoff))*Math.sqrt(frequency+cutoff)
  if (!Number.isFinite(wavenumber)) throw new RangeError('Wavenumber outside numeric range')
  const regime=frequency>cutoff?'propagating':frequency<cutoff?'evanescent':'cutoff'
  const beta=frequency<cutoff?[0,-wavenumber]:[wavenumber,0]
  const axial=z=>{
    const f=scale(cis(-beta[0]*z),Math.exp(beta[1]*z))
    return [f,mul([beta[1],-beta[0]],f)]
  }
  const groupVelocity=frequency<cutoff?null:speed*(speed*beta[0]/(tau*frequency))
  return {...section,frequency,regime,beta,groupVelocity,field:evaluator(section,frequency,axial)}
}

// Negative pivots count eigenvalues below shift by inertia. Count ties
// from the right by replacing an unresolved zero pivot with −1e−100.
function countAt(diagonal,off,shift) {
  let negative=0,prev
  for(let i=0;i<diagonal.length;i++) {
    let p=diagonal[i]-shift
    if (i) p-=off[i-1]*off[i-1]/prev
    if (!Number.isFinite(p)) throw new RangeError('Sturm pivot outside numeric range')
    if (Math.abs(p)<1e-100) p=-1e-100
    if (p<0) negative++
    prev=p
  }
  return negative
}

export function sturmCount(diagonal,offDiagonal,lambda) {
  const valid=a=>(Array.isArray(a)||a instanceof Float64Array)&&Array.from(a).every(Number.isFinite)
  if (!valid(diagonal)||!valid(offDiagonal)||!diagonal.length||
      offDiagonal.length!==diagonal.length-1||!Number.isFinite(lambda))
    throw new RangeError('Use a real symmetric tridiagonal matrix and finite shift')
  return countAt(diagonal,offDiagonal,lambda)
}

function eigenvector(d,e,lambda,order,upper,previous) {
  const n=d.length, pivots=new Float64Array(n), shift=lambda+32*Number.EPSILON*upper
  for(let j=0;j<n;j++) {
    const p=d[j]-shift-(j ? e[j-1]**2/pivots[j-1] : 0)
    pivots[j]=Math.abs(p)<1e-100 ? -1e-100 : p
  }
  const v=Float64Array.from(d,(_,j)=>Math.sin((j+1)*order*Math.PI/(n+1)))
  for(let step=0;step<3;step++) {
    for(let j=1;j<n;j++) v[j]-=e[j-1]*v[j-1]/pivots[j-1]
    v[n-1]/=pivots[n-1]
    for(let j=n-2;j>=0;j--) v[j]=(v[j]-e[j]*v[j+1])/pivots[j]
    for(const u of previous) {
      let dot=0
      for(let j=0;j<n;j++) dot+=u[j]*v[j]
      for(let j=0;j<n;j++) v[j]-=dot*u[j]
    }
    const norm=Math.sqrt(v.reduce((sum,x)=>sum+x*x,0))
    if (!positive(norm)) throw new RangeError('Unresolved eigenvector')
    for(let j=0;j<n;j++) v[j]/=norm
  }
  let sum=0
  for(let j=0;j<n;j++) {
    const r=(d[j]-lambda)*v[j]+(j?e[j-1]*v[j-1]:0)+(j<n-1?e[j]*v[j+1]:0)
    sum+=r*r
  }
  const relativeResidual=Math.sqrt(sum)/lambda
  if (!(relativeResidual<1e-6)) throw new RangeError('Unresolved mode residual')
  return {v,relativeResidual}
}

/** 1D PEC cavity with relative permittivity on equally spaced interior
 * nodes. Solve −E″ = (ω/c)² ε E with μr=1 and E zero at both walls. */
export function layeredModes({length,epsilon,count=1,counts}) {
  if (!positive(length) || !(Array.isArray(epsilon)||epsilon instanceof Float64Array) ||
      !Array.from(epsilon).every(positive) || !Number.isInteger(count) || count<1 || count>epsilon.length)
    throw new RangeError('Use positive dimensions and permittivities with one or more resolvable modes')
  const size=epsilon.length, step=length/(size+1)
  const d=Float64Array.from(epsilon,x=>2/x)
  const e=Float64Array.from({length:size-1},(_,j)=>-1/(Math.sqrt(epsilon[j])*Math.sqrt(epsilon[j+1])))
  const upper=2*d.reduce((a,b)=>Math.max(a,b),0)
  if (!positive(upper)||!positive(step)) throw new RangeError('Mesh outside numeric range')
  const lo=new Float64Array(count), hi=new Float64Array(count).fill(upper)
  const shifts=new Float64Array(count)
  const solve=counts??((a,b,xs)=>xs.map(x=>countAt(a,b,x)))
  for(let i=0;i<80;i++) {
    let done=true
    for(let j=0;j<count;j++) {
      shifts[j]=lo[j]+(hi[j]-lo[j])/2
      if (shifts[j]!==lo[j] && shifts[j]!==hi[j]) done=false
    }
    if (done) break
    const result=solve(d,e,shifts)
    if (!(result instanceof Float64Array)||result.length!==count)
      throw new TypeError('Expected a Float64Array of Sturm counts')
    for(let j=0;j<count;j++) {
      if (!index(result[j])||result[j]>size) throw new RangeError('Invalid Sturm count')
      if (result[j]<=j) lo[j]=shifts[j]
      else hi[j]=shifts[j]
    }
  }
  const modes=[],vectors=[]
  for(let order=1;order<=count;order++) {
    const lambda=shifts[order-1], frequency=Math.sqrt(lambda)*c/(tau*step)
    if (!positive(frequency)||lambda-(modes.at(-1)?.lambda||0)<=128*Number.EPSILON*upper)
      throw new RangeError('Mode spacing below numerical resolution')
    const {v,relativeResidual}=eigenvector(d,e,lambda,order,upper,vectors)
    vectors.push(v)
    const field=new Float64Array(size+2)
    for(let j=0;j<size;j++) field[j+1]=v[j]/Math.sqrt(epsilon[j])
    modes.push({frequency,lambda,field,relativeResidual})
  }
  return {step,diagonal:d,offDiagonal:e,modes}
}

/** Half trace of the ordered right-to-left transfer product on [E,−iH].
 * Each real 2×2 block is flat in row order. */
export function blochDiscriminant(blocks) {
  if (!Array.isArray(blocks)||!blocks.length) throw new RangeError('Empty unit cell')
  let a=1,b=0,c=0,d=1
  for(const block of blocks) {
    if (!Array.isArray(block)||block.length!==4||!Array.from(block).every(Number.isFinite))
      throw new RangeError('Expected four real entries in each layer block')
    const [e,f,g,h]=block
    ;[a,b,c,d]=[a*e+b*g,a*f+b*h,c*e+d*g,c*f+d*h]
    if (![a,b,c,d].every(Number.isFinite)) throw new RangeError('Unit cell product overflow')
  }
  const value=(a+d)/2
  if (!Number.isFinite(value)) throw new RangeError('Trace overflow')
  return value
}

/** Complex Bloch wavenumber in the first half-zone for a lossless periodic
 * laminate. Use positive nondispersive eps and mu, fixed u = kx/k₀. */
export function photonicBand({frequency,layers,polarisation='TE',u=0}) {
  if (!Array.isArray(layers)||!layers.length) throw new RangeError('Empty unit cell')
  let period=0
  const blocks=layers.map(({thickness,eps=1,mu=1})=>{
    if (![eps,mu,thickness].every(positive)) throw new RangeError('Use positive real periodic layer data')
    const [a,b,c,d]=layerTransfer({frequency,u,polarisation,thickness,eps,mu})
    period+=thickness
    return [a[0],-b[1],c[1],d[0]]
  })
  const discriminant=blochDiscriminant(blocks)
  if (!positive(period)) throw new RangeError('Invalid period')
  const x=Math.abs(discriminant)
  const regime=Math.abs(x-1)<=1e-12?'edge':x<1?'pass':'gap'
  const phase=regime==='pass'?Math.acos(discriminant):discriminant>0?0:Math.PI
  const attenuation=regime==='gap'?Math.acosh(x)/period:0
  return {discriminant,blocks,period,regime,beta:[phase/period,-attenuation]}
}

/** Bracket and bisect crossings of either side of the interval [−1,1].
 * The scan can miss narrow gaps and tangencies. */
export function bandEdges({min,max,samples=256,...cell}) {
  if (!positive(min)||!positive(max)||max<=min||!Number.isSafeInteger(samples)||samples<2)
    throw new RangeError('Use an increasing frequency interval and at least two subintervals')
  const value=f=>photonicBand({...cell,frequency:f}).discriminant
  const edges=[]
  let a=min,fa=value(a)
  for(let i=1;i<=samples;i++) {
    const b=min+(max-min)*(i/samples), fb=value(b)
    for(const side of [-1,1]) {
      if (fa===side) edges.push(a)
      if ((fa-side)*(fb-side)<0) {
        let lo=a,hi=b
        for(let step=0;step<60;step++) {
          const mid=(lo+hi)/2
          if (mid===lo||mid===hi) break
          if ((value(mid)-side)*(fa-side)<=0) hi=mid
          else lo=mid
        }
        edges.push((lo+hi)/2)
      }
      if (i===samples&&fb===side) edges.push(b)
    }
    a=b;fa=fb
  }
  return edges.sort((a,b)=>a-b)
}
