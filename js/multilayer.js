// Isotropic layers normal to +z. exp(+iωt−ik·r), SI, fixed tangential E
// amplitudes. The companion field is −Z₀ Hx (TE) or Z₀ Hy (TM).
import {abs, abs2, add, cis, div, mul, scale, sqrt, sub} from './waves.js'
import {permittivity} from './materials.js'

const c = 299792458
const one = [1,0], zero = [0,0]
const identity = () => [[1,0],[0,0],[0,0],[1,0]]
const pair = z => Array.isArray(z) && z.length===2 && Number.isFinite(z[0]) && Number.isFinite(z[1])

function checkMatrix(m) {
  if (!Array.isArray(m) || m.length!==4 || ![0,1,2,3].every(j=>pair(m[j])))
    throw new RangeError('Use four finite complex entries in row order')
  return m
}

function feedback(left,right) {
  const product = mul(left,right), d = sub(one,product)
  if (abs(d) <= 1e-13*(1+abs(product))) throw new RangeError('Unresolved internal resonance')
  return d
}

/** Connect port 2 of a to port 1 of b. Each S maps incident to outgoing
 * waves at [left,right] in the same basis at the connected ports. */
export function cascade(a,b) {
  const [r,tBack,t,s] = checkMatrix(a)
  const [u,vBack,v,w] = checkMatrix(b)
  const d = feedback(s,u)
  return checkMatrix([
    add(r,div(mul(mul(tBack,u),t),d)), div(mul(tBack,vBack),d),
    div(mul(v,t),d), add(w,div(mul(mul(v,s),vBack),d))
  ])
}

function response(value,omega) {
  const z = typeof value==='number' ? [value,0]
    : Array.isArray(value) ? value : permittivity(value,omega)
  if (!pair(z) || z[1]>0 || abs(z)===0) throw new RangeError('Use passive, nonzero relative parameters')
  return z
}

function medium(material,omega) {
  if (!material || typeof material!=='object' || Array.isArray(material))
    throw new TypeError('Expected a material record')
  const {eps=1,mu=1}=material
  return {eps:response(eps,omega),mu:response(mu,omega)}
}

function checkWave(frequency,u,polarisation) {
  if (!Number.isFinite(frequency) || frequency<=0 || !Number.isFinite(2*Math.PI*frequency) ||
      !Number.isFinite(u) || !['TE','TM'].includes(polarisation))
    throw new RangeError('Use positive frequency, finite transverse index and TE or TM')
}

// q = kz/k₀. Y = numerator/denominator, kept as a ratio so the terminal
// interface can represent both zero and infinite admittance at cutoff.
function wave({eps,mu},u,te,incident) {
  const n2 = mul(eps,mu)
  const q2 = sub(n2,[u*u,0])
  // When the real parts match use n² cos²θ directly. Near grazing, sin θ
  // can round to one, incorrectly putting a matched medium at cutoff.
  if (incident && n2[0]===incident.n2) q2[0]=incident.normal2
  let q = sqrt(q2)
  if (q[1]>0 || (q[1]===0 && q[0]*mu[0]<0)) q = scale(q,-1)
  if (!pair(q)) throw new RangeError('Invalid longitudinal wavenumber')
  return {q,q2,eps,mu,numerator:te?q:eps,denominator:te?mu:q}
}

// Compute p times the characteristic matrix, p = exp(−i q L).
// Thus neither an optically thick absorber nor an evanescent gap requires
// an exponentially growing factor. h = (1 − p²)/(2q) has limit iL.
function layer(w,L,te,y0=1) {
  const {q,q2,eps,mu} = w
  const phase = scale(q,L)
  if (!pair(phase) || !Number.isFinite(L) || L<0) throw new RangeError('Invalid layer phase')
  const p = scale(cis(-phase[0]),Math.exp(phase[1]))
  const p2 = mul(p,p), a = scale(add(one,p2),.5)
  let h
  if (abs(phase)<.01) {
    const square = mul(phase,phase)
    const sinc = add(one,mul(square,add([-1/6,0],mul(square,add([1/120,0],scale(square,-1/5040))))))
    h = mul([0,L],mul(p,sinc))
  } else h = div(scale(sub(one,p2),.5),q)
  const b = mul(h,te ? mu : div(q2,eps))
  const g = mul(h,te ? div(q2,mu) : eps)
  // Use the incident admittance at every internal reference plane.
  // Avoid a poorly matched pair of artificial interfaces at grazing.
  const by = scale(b,y0), gy = scale(g,1/y0)
  const den = add(scale(a,2),add(by,gy))
  const r = div(sub(by,gy),den), t = div(scale(p,2),den)
  return {scaled:[a,b,g,a],p,s:checkMatrix([r,t,t,r])}
}

// The raw transfer representation is only diagnostic. Reject large entries
// before loss of determinant precision invalidates the two-port interpretation.
function raw({scaled,p}) {
  if (abs(p)<1e-7) return null
  const m = scaled.map(z=>div(z,p))
  return reliable(m) ? m : null
}

function reliable(m) {
  return m.every(z=>pair(z)&&abs(z)<1e7) &&
    abs(sub(sub(mul(m[0],m[3]),mul(m[1],m[2])),one))<1e-8
}

function product([a,b,c,d],[e,f,g,h]) {
  return [add(mul(a,e),mul(b,g)),add(mul(a,f),mul(b,h)),
    add(mul(c,e),mul(d,g)),add(mul(c,f),mul(d,h))]
}

/** Right-to-left characteristic matrix on [E, signed Z₀H], u = kx/k₀. */
export function layerTransfer({frequency,polarisation='TE',u=0,thickness,...material}) {
  checkWave(frequency,u,polarisation)
  if (!Number.isFinite(thickness) || thickness<=0) throw new RangeError('Invalid thickness')
  const omega = 2*Math.PI*frequency, te = polarisation==='TE'
  const m = raw(layer(wave(medium(material,omega),u,te),omega/c*thickness,te))
  if (!m) throw new RangeError('Ill-conditioned transfer matrix, use scattering')
  return m
}

function junction(prefix,suffix,y0) {
  const f = div(prefix[2],feedback(prefix[3],suffix[0]))
  const b = mul(f,suffix[0]), E = add(f,b), H = scale(sub(f,b),y0)
  const flux = (E[0]*H[0]+E[1]*H[1])/y0
  if (!Number.isFinite(flux)) throw new RangeError('Internal field outside numeric range')
  return {E,H,flux}
}

/** Coherent two-port for finite layers between semi-infinite media. Angle
 * in radians in a positive, lossless incident medium. Unit E from the left. */
export function multilayer({frequency,angle=0,polarisation='TE',incident={},substrate={},layers=[]}) {
  checkWave(frequency,0,polarisation)
  if (!Array.isArray(layers) || !Number.isFinite(angle) || Math.abs(angle)>=Math.PI/2)
    throw new RangeError('Use a layer array and a non-grazing incidence angle')
  const omega = 2*Math.PI*frequency, k = omega/c, te = polarisation==='TE'
  const {eps,mu} = medium(incident,omega)
  if (!(eps[0]>0 && mu[0]>0 && eps[1]===0 && mu[1]===0))
    throw new RangeError('Incident medium must be lossless and positive')
  const n = Math.sqrt(eps[0]*mu[0]), u = n*Math.sin(angle)
  const y0 = Math.sqrt(eps[0]/mu[0])*(te ? Math.cos(angle) : 1/Math.cos(angle))
  if (!(y0>0 && Number.isFinite(y0))) throw new RangeError('Invalid incident admittance')
  const reference = {n2:eps[0]*mu[0],normal2:(n*Math.cos(angle))**2}
  const exit = wave(medium(substrate,omega),u,te,reference)
  const a = exit.numerator, b = scale(exit.denominator,y0), sum = add(a,b)
  const blocks = [[[0,0],[1,0],[1,0],[0,0]]]
  const media = []
  let transfer = identity()
  for (const item of layers) {
    const d = item.thickness
    if (!Number.isFinite(d) || d<=0) throw new RangeError('Layer thickness must be positive in metres')
    const w = wave(medium(item,omega),u,te,reference)
    const block = layer(w,k*d,te,y0)
    blocks.push(block.s)
    media.push({...w,thickness:d})
    if (transfer) {
      const m = raw(block)
      transfer = m && product(transfer,m)
      if (transfer && !reliable(transfer)) transfer = null
    }
  }
  const re = div(sub(b,a),sum)
  blocks.push([re,div(scale(a,2),sum),div(scale(b,2),sum),scale(re,-1)])
  const prefix = [blocks[0]]
  for (let i=1;i<blocks.length;i++) prefix.push(cascade(prefix[i-1],blocks[i]))
  const suffix = []
  suffix[blocks.length-1]=blocks.at(-1)
  for (let i=blocks.length-2;i>0;i--) suffix[i]=cascade(blocks[i],suffix[i+1])
  const scattering = prefix.at(-1), [reflection,,transmission] = scattering
  const faces = media.map((_,i)=>junction(prefix[i],suffix[i+1],y0))
  faces.push(junction(prefix[media.length],suffix[media.length+1],y0))
  const absorption = media.map((_,i)=>faces[i].flux-faces[i+1].flux)
  const R = abs2(reflection)
  const exitFlux = abs(b)===0 ? 0 : div(a,b)[0]
  const T = exitFlux===0 ? 0 : abs2(transmission)*exitFlux
  const A = absorption.reduce((total,x)=>total+x,0)
  if (![R,T,A].every(Number.isFinite)) throw new RangeError('Flux exceeds numeric range')

  // Split a layer at the probe. Each half uses the bounded scattering form.
  function field(index,z) {
    const w = media[index]
    if (!Number.isInteger(index) || !w || !Number.isFinite(z) || z<0 || z>w.thickness)
      throw new RangeError('Probe must be inside the selected layer')
    const left = cascade(prefix[index],layer(w,k*z,te,y0).s)
    const right = cascade(layer(w,k*(w.thickness-z),te,y0).s,suffix[index+2])
    return junction(left,right,y0)
  }
  return {scattering,transfer,blocks,reflection,transmission,R,T,A,absorption,
    residual:1-R-T-A,faces,field,media,exit,u}
}
