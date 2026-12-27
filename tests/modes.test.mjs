import assert from 'node:assert/strict'
import test from 'node:test'
import {abs,sub} from '../js/waves.js'
import {rectangularMode,waveguideMode,layeredModes,sturmCount,blochDiscriminant,photonicBand,bandEdges} from '../js/modes.js'

const c=299792458, eps0=8.8541878128e-12, mu0=1/(eps0*c*c)
const section={width:.025,height:.012,m:1,n:0}
const close=(a,b,tol=1e-12)=>assert.ok(Math.abs(a-b)<tol,`${a} versus ${b}`)

test('PEC guide · TE10, cutoff, decay and subluminal group velocity',()=>{
  const fc=c/(2*section.width)
  const fast=waveguideMode({...section,frequency:2*fc})
  close(fast.cutoff/fc,1)
  close(fast.groupVelocity/c,Math.sqrt(3)/2)
  close(fast.beta[0],Math.PI*Math.sqrt(3)/section.width)
  const edge=waveguideMode({...section,frequency:fast.cutoff})
  assert.equal(edge.regime,'cutoff')
  assert.equal(edge.groupVelocity,0)
  const slow=waveguideMode({...section,frequency:fc/2})
  assert.equal(slow.regime,'evanescent')
  assert.equal(slow.groupVelocity,null)
  close(abs(slow.field(0,0,.01).H[2]),Math.exp(-Math.PI*Math.sqrt(.75)*.01/section.width))
})

// Check the full complex curl equations using centred differences, independent
// of the separation of variables used to construct these vector fields.
function curlError({field,frequency,eps,mu}) {
  const r=[.007,.003,.013], step=1e-7
  const sample=field(...r)
  function derivative(key,i,j) {
    const at=h=>field(...r.map((x,k)=>x+(k===i?h:0)))[key][j]
    return sub(at(step),at(-step)).map(v=>v/(2*step))
  }
  let worst=0
  for(const [key,dual,factor] of [['E','H',-mu*mu0],['H','E',eps*eps0]]) {
    const w=2*Math.PI*frequency*factor
    const norm=Math.max(...sample[dual].map(abs))*Math.abs(w)
    for(let i=0;i<3;i++) {
      const j=(i+1)%3,k=(i+2)%3
      const curl=sub(derivative(key,j,k),derivative(key,k,j))
      const [a,b]=sample[dual][i]
      worst=Math.max(worst,abs(sub(curl,[-w*b,w*a]))/norm)
    }
  }
  return worst
}

test('Cavity walls and Maxwell curls for both polarisations',t=>{
  let worst=0
  for(const polarisation of ['TE','TM']) {
    const opts={...section,n:1,polarisation,eps:2.5,mu:1.2}
    const length=.04
    const mode=rectangularMode({...opts,length,p:2})
    const exact=c/Math.sqrt(3)/2*Math.hypot(1/opts.width,1/opts.height,2/length)
    close(mode.frequency/exact,1)
    const size=[opts.width,opts.height,length]
    for(let i=0;i<3;i++) for(const wall of [0,size[i]]) {
      const point=size.map((x,k)=>k===i?wall:x*.23)
      mode.field(...point).E.forEach((v,j)=>{if(j!==i)close(abs(v),0,1e-10)})
    }
    worst=Math.max(worst,curlError(mode))
    for(const frequency of [2e9,18e9]) worst=Math.max(worst,curlError(waveguideMode({...opts,frequency})))
  }
  t.diagnostic(`Max scaled curl discrepancy ${worst}`)
  assert.ok(worst<2e-8)
  const tm110=rectangularMode({...section,n:1,polarisation:'TM',length:1,p:0})
  close(tm110.field(.0125,.006,.04).E[2][0],1)
})

test('Sturm inertia at a zero pivot, exact sine eigenpairs and second-order grid convergence',t=>{
  assert.equal(sturmCount([2,2],[-1],2),1)
  assert.equal(sturmCount([2,2],[-1],1),1)
  assert.equal(sturmCount([2,2],[-1],3),2)
  let last=Infinity,worst=0,residual=0
  for(const n of [31,63,127,255]) {
    const {modes}=layeredModes({length:1,epsilon:Array(n).fill(4),count:4})
    for(const [j,m] of modes.entries()) {
      const theta=Math.PI*(j+1)/(n+1)
      const exact=Math.sin(theta/2)**2
      worst=Math.max(worst,Math.abs(m.lambda/exact-1))
      residual=Math.max(residual,m.relativeResidual)
      const sign=Math.sign(m.field[1])
      for(let i=0;i<=n+1;i++)
        close(m.field[i],sign*Math.sin(i*theta)/Math.sqrt(2*(n+1)),1e-11)
    }
    const error=Math.abs(modes[0].frequency/(c/4)-1)
    assert.ok(error*3.98<last)
    last=error
  }
  t.diagnostic(`Max discrete relative eigenvalue error ${worst}, residual ${residual}, finest fundamental error ${last}`)
  assert.ok(worst<1e-11&&residual<1e-10&&last<7e-6)
})

test('Two dielectric sections with matched optical lengths have an exact quarter-wave fundamental',t=>{
  // n=2 over length 1 and n=1 over length 2. At f=c/8 the field has
  // a common maximum and zero derivative on each side of the join.
  let last=Infinity
  for(const n of [16,32,64]) {
    const epsilon=Array.from({length:3*n-1},(_,j)=>j+1<n?4:j+1>n?1:2.5)
    const {modes}=layeredModes({length:3,epsilon,count:2})
    const error=Math.abs(modes[0].frequency/(c/8)-1)
    assert.ok(error*3.97<last)
    last=error
    const overlap=epsilon.reduce((s,x,j)=>s+x*modes[0].field[j+1]*modes[1].field[j+1],0)
    close(overlap,0)
  }
  t.diagnostic(`Finest two-section frequency relative error ${last}`)
  assert.ok(last<3e-5)
})

test('Periodic bilayer · quarter-wave gap, both edges, cyclic invariance and oblique uniform cell',t=>{
  const layers=[{thickness:1/8,eps:4},{thickness:1/4}]
  const band=photonicBand({frequency:c,layers})
  assert.equal(band.regime,'gap')
  close(band.discriminant,-1.25)
  close(-band.beta[1]*band.period,Math.log(2))
  close(blochDiscriminant([...band.blocks].reverse()),-1.25)
  const edges=bandEdges({layers,min:c*.5,max:c*1.5,samples:48})
  const halfGap=2*Math.asin(1/3)/Math.PI
  assert.equal(edges.length,2)
  let worst=0
  for(const [j,f] of edges.entries()) {
    worst=Math.max(worst,Math.abs(f/c-(1+(2*j-1)*halfGap)))
    assert.equal(photonicBand({layers,frequency:f}).regime,'edge')
  }
  t.diagnostic(`Largest edge error in units of centre frequency ${worst}`)
  assert.ok(worst<2e-13)
  for(const polarisation of ['TE','TM']) {
    const opts={frequency:c,layers:[{thickness:.2}],polarisation}
    close(photonicBand({...opts,u:.6}).discriminant,Math.cos(.4*Math.PI*.8))
    close(photonicBand({...opts,u:1.25}).discriminant,Math.cosh(.4*Math.PI*.75))
    close(photonicBand({...opts,u:1}).discriminant,1)
  }
})

test('Mode solvers reject illegal indices, invalid materials, bad shifts and invalid windows',()=>{
  for(const invalid of [{m:0},{n:-1},{polarisation:'TM'},{height:0},{eps:Infinity}])
    assert.throws(()=>waveguideMode({...section,frequency:c,...invalid}),RangeError)
  assert.throws(()=>rectangularMode({...section,length:.5,p:0}),RangeError)
  assert.throws(()=>layeredModes({length:1,epsilon:[2,0]}),RangeError)
  assert.throws(()=>layeredModes({length:1,epsilon:[1],counts:()=>new Float64Array([2])}),RangeError)
  assert.throws(()=>sturmCount([1,2],[],3),RangeError)
  assert.throws(()=>photonicBand({layers:[{eps:[2,-1],thickness:1}],frequency:c}),RangeError)
  assert.throws(()=>bandEdges({min:2,max:1}),RangeError)
})
