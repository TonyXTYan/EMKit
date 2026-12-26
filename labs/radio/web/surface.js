import {angularSweep} from './wasm.js'

// Educational surface model, in local metres with right-handed xyz axes.
// Azimuth increases clockwise from +y towards +x, elevation towards +z.
// The viewing vector points from the origin to the receiver. A nearer
// point has negative range offset. Triangles scatter from either side.
//
// Each facet has a broad background and a narrow glint around its normal.
// These are illustrative powers. There is no material or polarisation model,
// occlusion, coherent interference, path loss or multiple scattering.
// Area normalisation makes this a relative power, not a radar cross section.
const rad = Math.PI / 180
const clip = (x, upper = 1) => Math.max(0, Math.min(upper, x))
const clean = x => Math.abs(x) < 1e-15 ? 0 : x
function law(cosine) {
  const c2 = cosine * cosine, c4 = c2*c2, c8 = c4*c4, c16 = c8*c8
  return Math.min(1, .15*c2 + .85*c16*c16)
}

// Precompute the unit normals and area fractions. Check the coordinates so
// subsequent in-place vertex edits cannot invalidate a prepared snapshot.
const meshes = new WeakMap()
function unchanged(faces, v) {
  if (v.length !== faces.length * 9) return false
  for (let i = 0; i < faces.length; i++) {
    const {a,b,c} = faces[i]
    const j = i*9
    for (let k = 0; k < 3; ++k) {
      if (a[k] !== v[j+k] || b[k] !== v[j+3+k] || c[k] !== v[j+6+k]) return false
    }
  }
  return true
}
function meshOf(faces) {
  const old = meshes.get(faces)
  if (old && unchanged(faces, old.v)) return old
  const v = new Float64Array(faces.length * 9)
  const normals = new Float64Array(faces.length * 4)
  let area = 0
  for (let i = 0; i < faces.length; ++i) {
    const {a,b,c} = faces[i], j = i*4
    for (let k = 0; k < 3; ++k) {
      if (!Number.isFinite(a[k]) || !Number.isFinite(b[k]) || !Number.isFinite(c[k]))
        throw new TypeError('Each triangle needs three finite 3D vertices')
      v[9*i+k] = a[k]
      v[9*i+3+k] = b[k]
      v[9*i+6+k] = c[k]
    }
    const p = b[0]-a[0], q = b[1]-a[1], r = b[2]-a[2]
    const u = c[0]-a[0], w = c[1]-a[1], t = c[2]-a[2]
    const x = q*t-r*w, y = r*u-p*t, z = p*w-q*u
    const size = Math.hypot(x,y,z)
    if (!size) continue
    normals[j] = x/size
    normals[j+1] = y/size
    normals[j+2] = z/size
    normals[j+3] = size
    area += size // the common factor 1/2 cancels
  }
  if (area) for (let j = 3; j < normals.length; j += 4) normals[j] /= area
  const mesh = {v,normals}
  meshes.set(faces,mesh)
  return mesh
}

// Cache the 360 integral bearings for the most recent elevation. Fractional
// bearings use the same law directly, without quantising the direction.
function angularCut(mesh, elevation) {
  if (mesh.cut?.elevation === elevation) return mesh.cut
  const horizontal = clean(Math.cos(elevation * rad))
  const z = clean(Math.sin(elevation * rad)), n = mesh.normals
  const values = new Float64Array(360).fill(NaN)
  let misses = 0
  function aspect(degrees) {
    if (!Number.isFinite(degrees)) throw new TypeError('Expected a finite azimuth')
    const a = (degrees % 360 + 360) % 360
    if (Number.isInteger(a)) {
      if (!Number.isNaN(values[a])) return values[a]
      // Don't turn a point probe into a full sweep. A chart asks for many
      // distinct integer bearings, after which this cache is complete.
      if (++misses === 8 && n.length >= 256 && angularSweep(n,horizontal,z,values)) return values[a]
    }
    const x = horizontal * clean(Math.sin(a*rad)), y = horizontal * clean(Math.cos(a*rad))
    let power = 0
    for (let j = 0; j < n.length; j += 4)
      power += n[j+3] * law(n[j]*x + n[j+1]*y + n[j+2]*z)
    if (Number.isInteger(a)) values[a] = clip(power)
    return clip(power)
  }
  return mesh.cut = {elevation,horizontal,z,aspect}
}

// All offsets below initially use units of one sample, with twelve samples
// between the maximum and first zero of the range response.
const rate = 12
const plans = new Map()
function transform(plan, re, im, inverse) {
  const {n,reverse,cos,sin} = plan
  for (let j = 0; j < n; ++j) {
    const k = reverse[j]
    if (j >= k) continue
    const x = re[j], y = im[j]
    re[j] = re[k]; im[j] = im[k]
    re[k] = x; im[k] = y
  }
  for (let half = 1; half < n; half *= 2) {
    const stride = n/(half*2)
    for (let start = 0; start < n; start += half*2) {
      for (let j = start, t = 0; j < start+half; ++j, t += stride) {
        const k = j+half
        const c = cos[t], s = inverse ? sin[t] : -sin[t]
        const x = re[k]*c - im[k]*s, y = re[k]*s + im[k]*c
        re[k] = re[j]-x; im[k] = im[j]-y
        re[j] += x; im[j] += y
      }
    }
  }
  if (inverse) for (let j = 0; j < n; j++) re[j] /= n
}

function convolutionPlan(n) {
  if (plans.has(n)) return plans.get(n)
  const reverse = new Uint32Array(n)
  const cos = new Float64Array(n/2), sin = new Float64Array(n/2)
  const kernel = new Float64Array(n)
  kernel[0] = 1
  for (let j = 0; j < n; ++j) {
    reverse[j] = (reverse[j>>1] >> 1) + (j%2)*n/2
    if (j < n/2) {
      cos[j] = Math.cos(2*Math.PI*j/n)
      sin[j] = Math.sin(2*Math.PI*j/n)
    }
    if (j > 0 && j <= n/2) {
      const x = Math.PI*j/rate
      kernel[j] = kernel[n-j] = (Math.sin(x)/x)**2
    }
  }
  const plan = {n,reverse,cos,sin,kernel}
  // A real, even kernel has a real transform.
  transform(plan,kernel,new Float64Array(n),false)
  plans.set(n,plan)
  return plan
}

function convolve(row) {
  const plan = convolutionPlan(row.length)
  const im = new Float64Array(row.length)
  transform(plan,row,im,false)
  for (let i = 0; i < row.length; ++i) {
    row[i] *= plan.kernel[i]
    im[i] *= plan.kernel[i]
  }
  transform(plan,row,im,true)
}

// Eight-point Lagrange interpolation. Use the same basis for distributing
// off-grid patches and for looking up the convolved signal between samples.
function basis(t, out) {
  const a=t+3,b=t+2,c=t+1,d=t,e=t-1,f=t-2,g=t-3,h=t-4
  const left=a*b*c*d,right=e*f*g*h
  out[0]=-b*c*d*right/5040
  out[1]= a*c*d*right/720
  out[2]=-a*b*d*right/240
  out[3]= a*b*c*right/144
  out[4]=-left*f*g*h/144
  out[5]= left*e*g*h/240
  out[6]=-left*e*f*h/720
  out[7]= left*e*f*g/5040
}

// Uniform area on a triangle projects to a triangular density of delays.
// With sorted offsets a <= b <= c it rises linearly from a to b and falls
// from b to c. Deposit these ramps, without replacing faces by point echoes.
// Five-point Gauss quadrature exactly integrates a linear density times the
// degree-seven basis on any fraction of a cell (up to floating-point error).
const nodes = [.046910077030668,.23076534494715845,.5,.7692346550528415,.953089922969332]
const masses = [.11846344252809454,.23931433524968324,.28444444444444444,.23931433524968324,.11846344252809454]
const unitArea = new Float64Array(8), unitSlope = new Float64Array(8)
for (let i = 0; i < 5; ++i) {
  const b = new Float64Array(8)
  basis(nodes[i],b)
  for (let k=0;k<8;k++) {
    unitArea[k] += masses[i]*b[k]
    unitSlope[k] += masses[i]*nodes[i]*b[k]
  }
}

function deposit(row,positions,normals,weights,near,scale,extent) {
  const value = new Float64Array(extent+1), slope = new Float64Array(extent+1)
  const b = new Float64Array(8)
  function point(x, mass) {
    const i = Math.floor(x)
    basis(x-i,b)
    for (let k=0;k<8;++k) row[i-3+k] += mass*b[k]
  }
  function partial(x,y,p,q) {
    if (x >= y) return
    for (let i=0;i<5;i++) {
      const f = nodes[i]
      point(x+(y-x)*f, (y-x)*masses[i]*(p+(q-p)*f))
    }
  }
  function ramp(x,y,p,q) {
    if (x >= y) return
    const first=Math.ceil(x), last=Math.floor(y)
    if (first >= last) {
      if (first >= y) partial(x,y,p,q)
      else {
        const mid=p+(q-p)*(first-x)/(y-x)
        partial(x,first,p,mid)
        partial(first,y,mid,q)
      }
      return
    }
    // Whole cells can be accumulated by adding a linear function over an
    // interval using only two endpoint updates, regardless of facet size.
    const m = (q-p)/(y-x)
    const start = p+m*(first-x), end = q-m*(y-last)
    partial(x,first,p,start)
    partial(last,y,end,q)
    value[first]+=start
    value[last]-=end
    slope[first]+=m
    slope[last]-=m
  }
  for (let i = 0; i < weights.length; ++i) {
    const mass = weights[i]*normals[i*4+3]
    if (!mass) continue
    let x=(positions[3*i]-near)*scale+4
    let y=(positions[3*i+1]-near)*scale+4
    let z=(positions[3*i+2]-near)*scale+4
    if (x>y) { const t=x; x=y; y=t }
    if (y>z) { const t=y; y=z; z=t }
    if (x>y) { const t=x; x=y; y=t }
    if (z-x < 1e-6) point((x+y+z)/3,mass)
    else {
      const height = 2*mass/(z-x)
      ramp(x,y,0,height)
      ramp(y,z,height,0)
    }
  }
  let p=0,m=0
  for (let i=4;i<extent;i++) {
    p += value[i]
    m += slope[i]
    for (let k=0;k<8;k++) row[i-3+k] += p*unitArea[k]+m*unitSlope[k]
    p += m
  }
}

/**
 * Facets have {a,b,c} vertices in metres. weights[i] is the local power gain
 * of face i, before area weighting. power is the area-weighted mean. span
 * gives geometric extrema, including edge-on faces. aspect holds elevation
 * fixed and varies azimuth. The range response is represented on a padded
 * grid covering at least ±50 m (±1000 m up to 100 MHz), with 64 resolution
 * cells of padding beyond the object. Requests beyond this window return 0.
 */
export function prepareSurface(triangles,angleDeg,elevationDeg,bandwidthMHz) {
  if (!Number.isFinite(angleDeg) || !Number.isFinite(elevationDeg)) throw new TypeError('Expected finite viewing angles')
  if (!Number.isFinite(bandwidthMHz) || bandwidthMHz <= 0) throw new RangeError('Bandwidth must be positive and finite')
  const mesh = meshOf(triangles)
  const {v,normals} = mesh
  const {horizontal,z,aspect} = angularCut(mesh,elevationDeg)
  const a = (angleDeg % 360)*rad, x = horizontal*clean(Math.sin(a)), y = horizontal*clean(Math.cos(a))
  const weights = new Float64Array(triangles.length)
  const positions = new Float64Array(triangles.length*3)
  let near = Infinity, far = -Infinity, sum = 0
  for (let i = 0; i < triangles.length; i++) {
    const j = 4*i
    if (!normals[j+3]) continue
    weights[i] = law(normals[j]*x + normals[j+1]*y + normals[j+2]*z)
    sum += weights[i]*normals[j+3]
    for (let k=3*i;k<3*i+3;k++) {
      const d = -(v[3*k]*x + v[3*k+1]*y + v[3*k+2]*z)
      positions[k] = d
      if (d<near) near=d
      if (d>far) far=d
    }
  }
  const power = clip(sum)
  if (near === Infinity) near=far=0
  const span = [near || 0,far || 0]
  const scale = rate*2e6*bandwidthMHz/299792458
  const extent = Math.ceil((far-near)*scale)+5
  const needed = Math.max(bandwidthMHz<=100 ? 1000 : 50, Math.max(Math.abs(near),Math.abs(far))+64*rate/scale)
  const half = (needed+Math.max(Math.abs(near),Math.abs(far)))*scale+16
  if (half>524288) throw new RangeError('Mesh extent or bandwidth exceeds range grid capacity')
  const n = 2 ** Math.ceil(Math.log2(2*half))
  const row = new Float64Array(n)
  if (power) {
    deposit(row,positions,normals,weights,near,scale,extent)
    convolve(row)
  }

  const tmp = new Float64Array(8)
  function profile(offsetMetres) {
    if (!power || Math.abs(offsetMetres)>needed) return 0
    const u = (offsetMetres-near)*scale+4, i = Math.floor(u)
    basis(u-i,tmp)
    let total = 0
    for (let j=0; j<8; ++j) total += tmp[j]*row[(i-3+j)&(n-1)]
    return clip(total,power)
  }
  function profileSamples(startOffset,endOffset,count) {
    const values = new Float64Array(count)
    const step = count>1 ? (endOffset-startOffset)/(count-1) : 0
    for (let i=0;i<count;i++) values[i] = profile(startOffset+i*step)
    return values
  }

  // Refine the strongest sample with a local parabola for a stable readout.
  let k = 4
  for (let i=5;i<extent;i++) if (row[i] > row[k]) k=i
  const bend = 2*row[k]-row[k-1]-row[k+1]
  const shift = bend>0 ? Math.max(-.5,Math.min(.5,.5*(row[k+1]-row[k-1])/bend)) : 0
  const offset = power ? Math.min(far,Math.max(near,near+(k-4+shift)/scale)) : 0
  const peak = {offset:offset || 0,power:profile(offset)}
  return {power,span,profile,profileSamples,aspect,weights,peak}
}
