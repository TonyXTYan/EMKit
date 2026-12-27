// Planar slab surrounded by vacuum. Distances in λ₀ = c/(10 GHz), +z
// to the right. Use exp(+iωt − ik·r) and Poynting flux towards +z.
import {abs, abs2, add, cis, div, fft, frequencyBin, mul, scale, sqrt, sub} from './waves.js'

const tau = 2*Math.PI
const one = [1, 0]
const zero = [0, 0]
const finite = (...xs) => xs.every(Number.isFinite)

// Matched electric and magnetic Drude responses. f is ω/ω₀ and g is
// damping/ω₀. The plasma frequency is chosen to give Re ε(1) = −1.
export function drude(f, g) {
  if (!finite(f,g) || f <= 0 || g < 0) throw new RangeError('Invalid Drude parameters')
  return sub(one, div([2*(1+g*g),0], [f*f,-g*f]))
}

function propagation(q, length) {
  return scale(cis(-q[0]*length), Math.exp(q[1]*length))
}

// u = kₓ/k, q = kz/k, k = ω/c. TE evolves Ey, TM evolves Hy. The
// corresponding normalised flux factors are Re(q/μ) and Re(q/ε).
// L = k d and s = k z measured from the front surface, both dimensionless.
export function slabMode(u, eps, mu, L, polarisation='TE') {
  if (!finite(u,L,...eps,...mu) || L <= 0 || eps[1] > 0 || mu[1] > 0 ||
      !['TE','TM'].includes(polarisation)) throw new RangeError('Use a passive slab and positive thickness')
  if (abs(eps) < 1e-10 || abs(mu) < 1e-10) throw new RangeError('Zero ε or μ is outside this model')
  if (Math.abs(1-u*u) < 1e-12) throw new RangeError('Vacuum grazing mode is undefined')
  const q0 = Math.abs(u)<1 ? [Math.sqrt(1-u*u),0] : [0,-Math.sqrt(u*u-1)]
  const b = polarisation === 'TE' ? mu : eps
  let q = sqrt(sub(mul(eps,mu),[u*u,0]))
  // Choose the decaying root, or positive normal power in a lossless pass band.
  if (q[1]>0 || (q[1]===0 && div(q,b)[0]<0)) q = scale(q,-1)
  const y = div(q,b)
  const angle = y[0] > 1e-12 ? Math.atan2(div([u,0],b)[0], y[0]) : null
  const base = {q0,q,angle}

  // Exact complementary medium. For evanescent waves the internal solution
  // grows towards the back surface. Avoid a cancellation in y₀ + y.
  if (eps[0]===-1 && mu[0]===-1 && eps[1]===0 && mu[1]===0) {
    const inside = s => propagation(q0,-s)
    if (-q0[1]*L > 600) throw new RangeError('Evanescent gain exceeds numerical range')
    return {...base, reflection:zero, transmission:inside(L), inside}
  }

  // Near cutoff the two counterpropagating amplitudes can be large with
  // nearly equal magnitudes. Divide D by 2q exp(−iqL) and use cosine and
  // sinc directly, including q = 0. Avoid forming the large amplitudes.
  if (abs(q)*L < .01) {
    const basis = s => {
      const z = scale(q,s), z2 = mul(z,z)
      // Sixth-order Maclaurin series in complex z, evaluated by Horner's rule.
      const series = (a,b,c) => {
        const tail = add([b,0],scale(z2,c))
        return add(one,mul(z2,add([a,0],mul(z2,tail))))
      }
      const cos = series(-1/2,1/24,-1/720)
      const sinc = series(-1/6,1/120,-1/5040)
      return [cos,mul([0,s],sinc)]
    }
    const [c,h] = basis(L)
    const a = div(scale(q0,2),b)
    const p2 = mul(q0,q0), y2 = mul(y,y)
    const first = mul(a,c), second = mul(add(p2,y2),h)
    const den = add(first,second)
    if (abs(den) < 1e-12*(abs(first)+abs(second))) {
      throw new RangeError('Unresolved surface resonance. Add loss or change the thickness.')
    }
    const reflection = div(mul(sub(p2,y2),h),den)
    const transmission = div(a,den)
    const inside = s => {
      const [cos,term] = basis(L-s)
      return mul(transmission,add(cos,mul(mul(q0,b),term)))
    }
    return {...base, reflection, transmission, inside}
  }

  // Sum multiple reflections with only decaying propagation factors, so
  // a thick absorbing slab never needs an exponentially growing matrix.
  const p = propagation(q,L)
  const plus = add(q0,y), minus = sub(q0,y)
  const back = mul(minus,p)
  const den = sub(mul(plus,plus),mul(back,back))
  if (abs(den) < 1e-12*(abs2(plus)+abs2(back))) {
    throw new RangeError('Unresolved surface resonance. Add loss or change the thickness.')
  }
  const reflection = div(mul(mul(plus,minus),sub(one,mul(p,p))),den)
  const transmission = div(scale(mul(mul(q0,y),p),4),den)
  const forward = div(scale(mul(q0,plus),2),den)
  const reverse = div(scale(mul(q0,back),-2),den)
  const inside = s => superpose(forward,reverse,q,s,L)
  return {...base, reflection, transmission, inside}
}

function superpose(forward, reverse, q, s, L) {
  return add(mul(forward,propagation(q,s)),mul(reverse,propagation(q,L-s)))
}

export const defaults = {
  micro:false, evanescent:false, model:'constant', eps:-1, mu:-1, loss:0, f:1,
  polarisation:'TE', a:2, d:4, source:'spot', x:0, tilt:0, waist:1,
  separation:0.34, phase:0
}

// Near-field preset uses a smaller window and a finer spatial grid. Periodic
// FFT replicas are outside the plotted window. A finite band is deliberate.
export function geometry(micro) {
  return micro ? {depth:2, radius:1, dx:1/96, nz:257} :
    {depth:12, radius:4, dx:1/24, nz:289}
}

export function solveSlab(options={}) {
  const s = {...defaults,...options}
  const {depth,radius,dx,nz} = geometry(s.micro)
  if (!finite(s.x,s.tilt,s.waist,s.phase,s.separation,s.a,s.d,s.eps,s.mu,s.loss,s.f) ||
      s.f<.75 || s.f>1.25 || s.a<=0 || s.d<=0 || s.a+s.d>=depth ||
      s.waist<=0 || s.separation<0 || s.loss<0 || Math.abs(s.tilt)>75 ||
      !['spot','beam','pair'].includes(s.source) || !['drude','constant'].includes(s.model)) {
    throw new RangeError('Source or layer parameters outside the model')
  }
  if (s.evanescent && (!s.micro || s.d>1)) throw new RangeError('Use the thin-slab window for evanescent modes')
  const eps = s.model==='drude' ? drude(s.f,s.loss/2) : [s.eps,-s.loss]
  const mu = s.model==='drude' ? eps : [s.mu,-s.loss]
  const k = tau*s.f
  const tilt = s.source==='beam' ? s.tilt*Math.PI/180 : 0
  const centre = slabMode(Math.sin(tilt),eps,mu,k*s.d,s.polarisation)
  const n = s.micro ? 2048 : 1024
  const dz = depth/(nz-1), nx = Math.round(2*radius/dx)+1
  const spectrum = []
  let normaliser = 0, incidentPower = 0, transmitted = 0, reflected = 0
  let evanescent = 0, grazing = 0
  const width = s.source==='beam' ? s.waist : s.micro ? .075 : .14
  for (let j=0; j<n; j++) {
    const kx = frequencyBin(j,n,dx), u = kx/k
    if (Math.abs(u) > (s.evanescent ? 2.5 : 1)) continue
    if (Math.abs(1-u*u)<1e-12) { grazing++; continue }
    const mode = slabMode(u,eps,mu,k*s.d,s.polarisation)
    const weight = Math.exp(-.25*(width*(kx-k*Math.sin(tilt)))**2)
    normaliser += weight
    let source = cis(kx*s.x)
    if (s.source==='pair') {
      const a = kx*s.separation/2
      source = mul(source,add(cis(-a),cis(a+s.phase*Math.PI/180)))
    }
    const drive = scale(source,weight)
    const power = mode.q0[0]*abs2(drive)
    if (Math.abs(u)>1) evanescent++
    incidentPower += power
    transmitted += power*abs2(mode.transmission)
    reflected += power*abs2(mode.reflection)
    spectrum.push({j,drive,mode,face:mul(drive,propagation(mode.q0,k*s.a))})
  }
  // An off-bin Gaussian can lose its squared weights before the amplitudes
  // underflow. Subnormal incident power cannot reliably normalise R and T.
  if (!(normaliser>0) || !finite(normaliser,incidentPower) ||
      (s.source==='beam' && incidentPower<2**-1022)) {
    throw new RangeError('Unresolved source spectrum on this FFT grid. Reduce the beam waist or change the tilt.')
  }
  const re = new Float64Array(nx*nz), im = new Float64Array(nx*nz)
  const rowRe = new Float64Array(n), rowIm = new Float64Array(n)
  for (let iz=0; iz<nz; iz++) {
    const z = iz*dz, offset = z-s.a
    rowRe.fill(0)
    rowIm.fill(0)
    for (const {j,drive,mode,face} of spectrum) {
      let value
      if (offset<0) {
        const reflected = mul(mode.reflection,propagation(mode.q0,-k*offset))
        value = add(mul(drive,propagation(mode.q0,k*z)),mul(face,reflected))
      } else if (offset<s.d) value = mul(face,mode.inside(k*offset))
      else value = mul(face,mul(mode.transmission,propagation(mode.q0,k*(offset-s.d))))
      rowRe[j] = value[0]
      rowIm[j] = value[1]
    }
    // Forward transform supplies exp(−ikₓx) at each transverse sample.
    fft(rowRe,rowIm)
    for (let ix=0; ix<nx; ix++) {
      const j = (n+ix-(nx-1)/2)%n
      re[iz*nx+ix] = rowRe[j]/normaliser
      im[iz*nx+ix] = rowIm[j]/normaliser
    }
  }
  const R = incidentPower ? reflected/incidentPower : null
  const T = incidentPower ? transmitted/incidentPower : null
  return {nx,nz,dx,dz,re,im,depth,radius,eps,mu,centre,R,T,evanescent,grazing,
    modes:spectrum.length,period:n*dx}
}
