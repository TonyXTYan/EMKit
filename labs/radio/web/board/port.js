// One vertical two-terminal gap. The reference plane includes an optional
// series loss resistor. Its value and the real reference impedance are in Ω.
// Frequencies are in GHz. The phasor convention is exp(+iωt).
import {at,boardSolver,bottom,cell,dt,feedPoint,inset,stride,width,height} from './fdtd.js'
import {validate} from './board.js'
import {createSurface,farPattern} from './far.js'

const freeSpace=376.730313668
const turns=dt*1e9
const tau=2*Math.PI
const frequencies=Array.from({length:111},(_,i)=>(i+10)/20)
const range=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b

// First derivative of a Gaussian, unit peak. Its magnitude spectrum peaks
// near 3.25 GHz and the integral of the infinite pulse vanishes.
function pulse(step){
  const u=(step-.5)*turns*tau*3.25-6
  return -u*Math.exp((1-u*u)/2)
}

// The leading part of the pulse is left intact. Fade only the last fifth
// of the record to reduce leakage if resonances are still ringing.
function gate(step,count){
  return step<=.8*count?1:Math.sin(Math.PI*2.5*(count-step)/count)**2
}

// Complex V/I at the bare gap. Do not turn a finite-window passivity
// violation into a perfect match, or claim resolved results at zero current.
export function portPoint(frequency,vr,vi,ir,ii,z0=50,loss=0){
  const invalid={frequency,valid:false,r:null,x:null,s11:null,vswr:null,efficiency:null,
    gammaRe:null,gammaIm:null,match:null}
  const i2=ir*ir+ii*ii
  if(!(i2>0&&Number.isFinite(i2))||!range(z0,1,1000)||!range(loss,0,1000))return invalid
  const radiation=(vr*ir+vi*ii)/i2
  const r=radiation+loss,x=(vi*ir-vr*ii)/i2
  if(!(radiation>=0&&Number.isFinite(r)&&Number.isFinite(x)))return invalid
  const denom=(r+z0)**2+x*x
  if(!Number.isFinite(denom))return invalid
  const gammaRe=(r*r+x*x-z0*z0)/denom, gammaIm=2*z0*x/denom
  const magnitude=Math.min(1,Math.hypot(gammaRe,gammaIm))
  const match=Math.min(1,4*r*z0/denom)
  return {frequency,valid:true,r,x,s11:20*Math.log10(magnitude),
    vswr:match?(1+magnitude)**2/match:Infinity,efficiency:r?radiation/r:null,
    gammaRe,gammaIm,match}
}

function spectrum(v,i,gateWeights,count,frequency,z0,loss){
  let vr=0,vi=0,ir=0,ii=0
  const omega=tau*turns*frequency
  for(let n=0;n<count;n++){
    const phase=omega*(n+.5)
    const re=gateWeights[n]*Math.cos(phase),im=-gateWeights[n]*Math.sin(phase)
    vr+=re*v[n]; vi+=im*v[n]
    ir+=re*i[n]; ii+=im*i[n]
  }
  const point=portPoint(frequency,vr,vi,ir,ii,z0,loss)
  return {point,accepted:vr*ir+vi*ii}
}

// The surface stores J=n×(Z0 H), N=n×E along the local cyclic tangents.
// Integrate Re(n·(E×H*)) to check the steady-state lossless power balance.
// The same DFT scale and factor of 1/2 cancel against Re(V I*).
function outgoing(surface){
  let sum=0
  for(const {sign,data:q} of surface.faces){
    let value=0
    for(let j=0;j<q.length;j+=8){
      value+=q[j+4]*q[j+2]+q[j+5]*q[j+3]-q[j+6]*q[j]-q[j+7]*q[j+1]
    }
    sum+=sign*value
  }
  return sum*cell*cell/freeSpace
}

function contact(mask,x,y){
  if(!mask)return false
  for(const a of [x-1,x])for(const b of [y-1,y])
    if(a>=0&&b>=0&&a<width&&b<height&&mask[a+b*width])return true
  return false
}

export function createPort({board,z0=50,loss=0,steps=1152},fast=false){
  if(!validate(board).volume)throw new RangeError('Port analysis requires a 3D board.')
  if(!range(z0,1,1000)||!range(loss,0,1000))throw new RangeError('Check reference impedance and series loss.')
  if(!Number.isInteger(steps)||!range(steps,256,8192))throw new RangeError('Use 256 to 8192 time steps.')
  const solver=boardSolver(board,fast), f=solver.fields
  const [u,v]=feedPoint(board),feed=[u-inset,v-inset]
  const first=at(u,v,bottom),edges=Array.from({length:board.layers},(_,i)=>first+i*stride)
  const k=edges.map(p=>freeSpace*f.az[p])
  if(k.some(v=>!(v>0)))throw new Error('A conductor shorts the feed. Move the feed to a clear gap.')
  const resistance=z0+loss,denom=resistance+k.reduce((a,b)=>a+b,0)/2
  const voltage=new Float64Array(steps),current=new Float64Array(steps)
  const surface=createSurface(12),omega=tau*turns*board.frequency
  let count=0
  const notes=[]
  if(board.feed.some((v,i)=>v!==feed[i]))notes.push('Feed moved off a via.')
  if(!contact(board.metal,...feed)||!(board.ground||contact(board.back,...feed)))
    notes.push('Open contact. Values describe an impressed gap.')
  if(board.inner?.some(mask=>contact(mask,...feed)))notes.push('The gap intersects inner copper.')

  function readVoltage(){
    let sum=0
    for(const p of edges)sum+=f.ez[p]
    return sum*cell
  }

  function advance(){
    if(count>=steps)return
    const old=readVoltage()
    f.step()
    // A series current I increases each electric edge by Z0·az·I / Δ.
    // Solve Vsrc = Vgap + (z0 + loss) I at the common half step,
    // with Vgap the average of the old and corrected new gap voltages.
    const i=(pulse(count+1)-(old+readVoltage())/2)/denom
    for(let j=0;j<edges.length;j++)f.ez[edges[j]]+=k[j]*i/cell
    voltage[count]=(old+readVoltage())/2
    current[count]=i
    count++
    surface.add(f,count,omega,gate(count,steps))
  }

  function result(){
    if(!count)throw new Error('Collect samples before estimating a port response.')
    const final=count===steps
    const weights=Float64Array.from({length:count},(_,i)=>gate(i+1,count))
    const sample=freq=>spectrum(voltage,current,weights,count,freq,z0,loss)
    const {point:selected,accepted}=sample(board.frequency)
    // Imported boards can have an off-grid carrier. Keep its exact result
    // in the CSV as well as the marker, without dropping any standard bin.
    const bins=frequencies.includes(board.frequency)?frequencies:
      [...frequencies,board.frequency].sort((a,b)=>a-b)
    const points=bins.map(freq=>freq===board.frequency?selected:sample(freq).point)
    const warnings=[...notes]
    const missing=points.filter(p=>!p.valid).length
    if(missing)warnings.push(missing===1?'1 frequency unresolved.':`${missing} frequencies unresolved.`)
    let directivity=null,gain=null,realisedGain=null,fluxRatio=null
    if(!selected.valid)warnings.push('Unresolved at the selected frequency.')
    else if(final){
      if(accepted>0)fluxRatio=outgoing(surface)/accepted
      if(fluxRatio===null||Math.abs(fluxRatio-1)>.25){
        selected.efficiency=null
        warnings.push('Power imbalance. Try a longer run.')
      }else{
        try {
          directivity=farPattern(surface,board.frequency).directivity
          gain=directivity*selected.efficiency
          realisedGain=gain*selected.match
        } catch {warnings.push('No measurable far field.')}
      }
    }
    return {points,selected,z0,loss,steps:count,resolution:1/(count*turns),feed,
      directivity,gain,realisedGain,fluxRatio,warning:warnings.join(' ')}
  }
  return {advance,result,steps,backend:solver.backend}
}
