// Matched travelling-mode resonators, exp(+iωt). SI. Frequencies, peak
// resonance excursions and amplitude half-widths are in Hz, delays in s.
import {branches} from './resonator.js'
import {abs,abs2,cis,conj,div,mul,scale,sub} from './waves.js'

const positive=x=>Number.isFinite(x)&&x>0
const tau=2*Math.PI

function line(frequency,resonance,external,loss) {
  const width=external+loss
  if (![frequency,resonance,external,width].every(positive)||!Number.isFinite(loss)||loss<0)
    throw new RangeError('Use positive frequencies and coupling and nonnegative intrinsic loss')
  return {width,eta:external/width}
}

// Apply the inverse of I+iH. H is Hermitian tridiagonal, so the real
// part of every Schur pivot is at least one in exact arithmetic.
function harmonicSolve(detuning,beta,rhs,solve) {
  const n=rhs.length, off=[0,-beta]
  if (solve!==undefined) {
    const matrix=new Float64Array(2*n*n)
    for (let j=0;j<n;j++) {
      const i=2*(n+1)*j
      matrix[i]=1
      matrix[i+1]=detuning[j]
      if (j>0) matrix[i-1]=-beta
      if (j<n-1) matrix[i+3]=-beta
    }
    const x=solve(matrix,Float64Array.from(rhs.flat()))
    if (!(x instanceof Float64Array)||x.length!==2*n||!x.every(Number.isFinite))
      throw new RangeError('Invalid harmonic solver output')
    return rhs.map((_,j)=>[x[2*j],x[2*j+1]])
  }
  const x=[],upper=[]
  for (let j=0;j<n;j++) {
    const diagonal=[1,detuning[j]]
    const pivot=j?sub(diagonal,mul(off,upper[j-1])):diagonal
    const load=j?sub(rhs[j],mul(off,x[j-1])):rhs[j]
    upper.push(div(off,pivot))
    x.push(div(load,pivot))
  }
  for (let j=n-2;j>=0;j--) x[j]=sub(x[j],mul(upper[j],x[j+1]))
  return x
}

/** Floquet scattering of a unit incident carrier through a chain of
 * identical side-coupled resonators. Site j is tuned by
 * depth cos(2π modulation t − phases[j]). Reverse the incident port
 * at fixed external bias with reverse=true. */
export function modulatedChain({frequency,resonance,external,loss=0,modulation,depth,
  phases,delay=0,orders=8,reverse=false,solve,floquet}) {
  const {width,eta}=line(frequency,resonance,external,loss)
  if (!positive(modulation)||!Number.isFinite(depth)||depth<0||depth>=resonance||
      !Array.isArray(phases)||!phases.length||!Array.from(phases).every(Number.isFinite)||
      !Number.isFinite(delay)||delay<0||typeof reverse!=='boolean'||
      !Number.isSafeInteger(orders)||orders<1||frequency<=orders*modulation)
    throw new RangeError('Use finite site phases, positive sidebands, physical modulation and delay')
  // Limit the allocated binary64 system to the shared 64 MiB budget.
  // The default tridiagonal method only stores O(orders) complex values.
  if (floquet===undefined && solve!==undefined && (2*orders+1)*(2*orders+3)>2**22)
    throw new RangeError('Dense Floquet matrix exceeds the 64 MiB exchange budget')
  if (floquet!==undefined && 4*(2*orders+1)+7+phases.length>2**23)
    throw new RangeError('Floquet system exceeds the 64 MiB exchange budget')
  const offsets=Array.from({length:2*orders+1},(_,j)=>j-orders)
  const frequencies=offsets.map(n=>frequency+n*modulation)
  const detuning=offsets.map(n=>(frequency-resonance+n*modulation)/width)
  const beta=depth/(2*width)
  let wave,photonLoss,absorbed,edge
  if (floquet!==undefined) {
    const n=offsets.length
    const bias=Float64Array.from(phases)
    if (reverse) bias.reverse()
    const data=floquet(Float64Array.from(detuning),Float64Array.from(frequencies,f=>f/frequency),
      bias,beta,eta,loss/width,delay*frequency)
    if (!(data instanceof Float64Array) || data.length!==2*n+3 || !data.every(Number.isFinite))
      throw new RangeError('Invalid Floquet kernel result')
    wave=offsets.map((_,j)=>[data[2*j],data[2*j+1]])
    photonLoss=data[2*n]
    absorbed=data[2*n+1]
    edge=data[2*n+2]
  } else {
    photonLoss=absorbed=edge=0
    const propagation=frequencies.map(f=>cis(-tau*f*delay))
    wave=offsets.map(n=>[Number(n===0),0])
    for (let site=0;site<phases.length;site++) {
      const phi=phases[reverse?phases.length-1-site:site]
      // Undo the travelling phase before the tridiagonal solve.
      const gauge=offsets.map(n=>cis(n*phi))
      const rhs=wave.map((x,j)=>mul(x,gauge[j]))
      const mode=harmonicSolve(detuning,beta,rhs,solve)
      edge=Math.max(edge,beta*abs(mode[0]),beta*abs(mode.at(-1)))
      wave=wave.map((x,j)=>{
        const dissipated=4*eta*(loss/width)*abs2(mode[j])
        photonLoss+=dissipated
        absorbed+=dissipated*(frequencies[j]/frequency)
        const through=sub(x,scale(mul(mode[j],conj(gauge[j])),2*eta))
        return site===phases.length-1?through:mul(through,propagation[j])
      })
    }
  }
  let photonThroughput=0,converted=0
  const bands=offsets.map((order,j)=>{
    const amplitude=wave[j], photonFraction=abs2(amplitude)
    const powerFraction=photonFraction*(frequencies[j]/frequency)
    photonThroughput+=photonFraction
    if (order!==0) converted+=powerFraction
    return {order,frequency:frequencies[j],amplitude,photonFraction,powerFraction}
  })
  const carrier=bands[orders].powerFraction, throughput=carrier+converted
  const work=throughput+absorbed-1, residual=1-photonThroughput-photonLoss
  if (![work,residual,edge].every(Number.isFinite))
    throw new RangeError('Unresolved Floquet amplitudes')
  return {orders:bands,carrier,converted,throughput,absorbed,work,photonThroughput,photonLoss,residual,edge}
}

/** Steady CW Kerr resonance. shift is the resonance change per stored
 * joule in Hz/J, inputPower is the launched power in watts. Enumerate
 * every physical branch, including unstable solutions and turning points. */
export function kerrResonator({frequency,resonance,external,loss=0,shift,inputPower}) {
  const {width,eta}=line(frequency,resonance,external,loss)
  if (!Number.isFinite(shift)||!Number.isFinite(inputPower)||inputPower<0)
    throw new RangeError('Use finite tuning and nonnegative input power')
  const peak=eta*inputPower/(Math.PI*width)
  const d=(frequency-resonance)/width, s=shift*peak/width
  if (![peak,d*d,s*s].every(Number.isFinite)) throw new RangeError('Unresolved Kerr scale')
  const equation=x=>x*(1+(d-s*x)**2)-1
  // Scale to the driven-ring intensity equation. Reflect both signs for
  // negative shifts. Reuse its fold/cusp resolution and bisection policy.
  const drive=Math.sqrt(Math.abs(s))
  const roots=s===0 ? [1/(1+d*d)] :
    branches({detuning:Math.sign(s)*d,drive}).map(r=>r.intensity/(drive*drive))
  const states=roots.map(x=>{
    const energy=peak*x, effectiveResonance=resonance+shift*energy
    const delta=d-s*x, slope=1+delta*(d-3*s*x)
    const transmission=sub([1,0],div([2*eta,0],[1,delta]))
    const outputPower=inputPower*abs2(transmission), absorbedPower=4*Math.PI*loss*energy
    if (!positive(effectiveResonance)||Math.abs(equation(x))>1e-8||
        ![outputPower,absorbedPower,slope].every(Number.isFinite))
      throw new RangeError('Kerr branch outside model range')
    const stable=Math.abs(slope)<1e-10?null:slope>0
    return {energy,effectiveResonance,transmission,outputPower,absorbedPower,stable}
  })
  if (!states.length) throw new RangeError('No resolved Kerr steady state')
  return {states}
}
