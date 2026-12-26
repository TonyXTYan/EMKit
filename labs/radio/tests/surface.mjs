import assert from 'node:assert/strict'
import {prepareSurface} from '../web/surface.js'

function close(value,reference,tol=2e-12) {
  assert.ok(Math.abs(value-reference) <= tol, value+' differs from '+reference)
}
const tri = (a,b,c) => ({a,b,c,mat:'test'})
const north = tri([0,2,0],[2,2,0],[0,2,2])
const east = tri([1,0,0],[1,1,0],[1,0,1])
const roof = tri([0,0,3],[1,0,3],[0,1,3])
const bw = 149.896229 // first null 1 metre from a point
const face = prepareSurface([north],0,0,bw)
close(face.power,1)
close(face.weights[0],1)
assert.deepEqual(face.span,[-2,-2])
close(face.profile(-2),1)
close(face.profile(-1),0)
close(face.profile(-1.5),4/Math.PI**2)
close(face.aspect(0),1)
close(face.aspect(45),.15/2+.85/65536)
close(face.aspect(90),0)
close(face.aspect(180),1)
close(face.aspect(360),1)
close(face.aspect(-45),face.aspect(45))
close(face.peak.offset,-2)
close(face.peak.power,1)
close(prepareSurface([east],90,0,bw).peak.offset,-1)
close(prepareSurface([roof],120,90,bw).peak.offset,-3)
close(prepareSurface([roof],270,-90,bw).peak.offset,3)
close(prepareSurface([roof],90,30,bw).power,.15/4+.85/2**32)
const mixed=prepareSurface([north,east],0,0,bw)
close(mixed.power,.8)
close(mixed.aspect(90),.2)
close(mixed.profile(-2),.8)
close(mixed.weights[0],1)
close(mixed.weights[1],0)
assert.deepEqual(mixed.span,[-2,0])
for (const tris of [[],[tri([0,0,0],[1,1,1],[2,2,2])]]) {
  const zero=prepareSurface(tris,0,0,bw)
  close(zero.power,0)
  close(zero.aspect(57),0)
  close(zero.profile(0),0)
  assert.deepEqual(zero.peak,{offset:0,power:0})
  assert.deepEqual(zero.span,[0,0])
}
assert.throws(()=>prepareSurface([north],0,0,0),RangeError)
assert.throws(()=>prepareSurface([north],0,NaN,100),TypeError)
assert.throws(()=>prepareSurface([tri([0,0,0],[2,0,0],[0,0,NaN])],0,0,100),TypeError)

// For a broadside patch the analytic answer at all offsets is just sinc².
// Probe both ends of the scope sweep and the high-resolution model.
const sinc2=x=>x===0 ? 1 : (Math.sin(Math.PI*x)/(Math.PI*x))**2
let maxDifference=0
for(const B of [1,30,100,600,2000]){
  const model=prepareSurface([north],0,0,B)
  const resolution=bw/B
  for(const u of [B<=100?-1000:-50,B<=100?1000:50,-4,-3,-2,0,15,23.4,42]){
    close(model.profile(u),sinc2((u+2)/resolution),5e-7)
  }
  for(let i=-250;i<250;i++){
    const x=i/100
    maxDifference=Math.max(maxDifference,Math.abs(model.profile(x*resolution-2)-sinc2(x)))
  }
}
assert.ok(maxDifference<5e-7)

// A sloped face has constant illumination but varying range. Compare to an
// independent 2D integral over its barycentric coordinates via Simpson's rule.
// The reference integrates the area directly, without a projected histogram.
const slant=tri([0,-1,0],[2,.8,0],[.7,2,4])
function direct(offset,B) {
  const n=160,weight=i=>i===0||i===n?1:i%2?4:2
  // (b-a) × (c-a) = [7.2,-8,4.74]
  const mu=8/Math.hypot(7.2,8,4.74)
  const gain=.15*mu**2+.85*mu**32
  let p=0
  for(let i=0;i<=n;i++){
    const u=i/n
    for(let j=0;j<=n;j++){
      const v=j/n*(1-u),y=-1+1.8*u+3*v
      p+=weight(i)*weight(j)*2*(1-u)*sinc2((offset+y)*B/bw)
    }
  }
  return gain*p/(9*n*n)
}
let worstArea=0
for(const B of [1,10,100,300]) {
  const model=prepareSurface([slant],0,0,B)
  for(const x of [-2,-1.89,-1,-.8,-.31,0,.59,1,1.3]) {
    worstArea=Math.max(worstArea,Math.abs(direct(x,B)-model.profile(x)))
  }
}
assert.ok(worstArea<2e-7,'Worst area error '+worstArea)

// Reversing winding and adding a vertex within a planar triangle leave the
// response unchanged. A view from the opposite direction mirrors the return.
const {a,b,c}=slant
const d=a.map((x,i)=>(x+b[i]+c[i])/3)
for (const B of [1,100,2000]) {
  const one=prepareSurface([slant],25,17,B)
  const split=prepareSurface([tri(a,b,d),tri(d,c,b),tri(a,d,c)],25,17,B)
  const back=prepareSurface([tri(b,a,c)],205,-17,B)
  const mirrored=back.profileSamples(5,-5,81)
  close(one.power,one.aspect(25))
  close(one.power,back.power)
  close(one.power,split.power)
  close(one.span[0],-back.span[1])
  close(one.span[1],-back.span[0])
  close(one.profile(one.peak.offset),one.peak.power)
  assert.ok(one.peak.offset>=one.span[0] && one.peak.offset<=one.span[1])
  assert.equal(one.profileSamples(-1,1,0).length,0)
  close(one.profileSamples(-1,1,1)[0],one.profile(-1))
  one.profileSamples(-5,5,81).forEach((power,i)=>{
    const x=i/8-5
    close(power,one.profile(x))
    close(power,mirrored[i],1e-6)
    close(power,split.profile(x),1e-9)
    assert.ok(power>=0&&power<=one.power)
  })
}

// Cache invalidation and snapshot isolation.
const mesh=[structuredClone(north)]
const before=prepareSurface(mesh,0,0,bw)
for(const p of ['a','b','c'])mesh[0][p][1]+=2
const after=prepareSurface(mesh,0,0,bw)
close(before.peak.offset,-2)
close(after.peak.offset,-4)
close(before.profile(-2),1)
close(after.profile(-2),0)
console.log('Surface checks passed. Worst broadside and direct-area errors',maxDifference,worstArea)
