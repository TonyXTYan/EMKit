import assert from 'node:assert/strict'
import test from 'node:test'
import {cascade,layerTransfer,multilayer} from '../js/multilayer.js'
import {abs,add,cis,mul,sub} from '../js/waves.js'

const frequency=299792458 // λ in vacuum = 1 m
const options={frequency}
const close=(a,b,tol=2e-13)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`)
const difference=(a,b)=>abs(sub(a,b))

test('Tangential signs, Brewster zero, total reflection and critical substrate',()=>{
  const substrate={eps:2.25}
  for(const polarisation of ['TE','TM']) {
    const grazing=multilayer({...options,polarisation,angle:Math.PI/2-1e-8,layers:[{thickness:.25}]})
    close(abs(grazing.reflection),0)
    close(grazing.T,1)
    const air=multilayer({...options,substrate,polarisation})
    close(air.reflection[0],-.2)
    close(air.transmission[0],.8)
    close(air.T,.96)
    const tir=multilayer({...options,incident:substrate,angle:1,polarisation})
    close(tir.R,1)
    assert.equal(tir.T,0)
    assert.ok(tir.exit.q[1]<0)
    const critical=multilayer({...options,angle:Math.asin(.5),substrate:{eps:.25},polarisation})
    close(critical.reflection[0],polarisation==='TE'?1:-1)
    close(critical.T,0)
  }
  const brewster=multilayer({...options,angle:Math.atan(1.5),substrate,polarisation:'TM'})
  close(abs(brewster.reflection),0)
})

test('Complex loss, evanescence and negative refraction agree with high precision characteristic matrices',t=>{
  // mpmath 1.3.0, 80 decimals. For each layer use the principal root q of
  // εμ−9/16, phase δ=2πqd. Multiply [cos δ, i sin δ/Y; i Y sin δ, cos δ].
  // [a,b] = product [1,Yexit]. r=(Y0*a−b)/(Y0*a+b), t=2Y0/(Y0*a+b).
  const reference={
    TE:[-.821808119194832668,-.288760782234649179,.116017482078961509,.0713293717431724013,
      .758751374131314783,.0364523638196728204],
    TM:[-.856248873455093813,.199714992739886009,-.139733134296411179,.111104144109697130,
      .773048211618209979,.0365111184163298311]
  }
  const layers=[{eps:[4,-.25],thickness:.125},{eps:.25,thickness:.25},
    {eps:[-2,-.125],mu:[-1,-.25],thickness:.375}]
  let worst=0,continuity=0
  for(const polarisation of ['TE','TM']) {
    const result=multilayer({frequency,angle:Math.asin(.75),polarisation,substrate:{eps:[2.25,-.125]},layers})
    const values=[...result.reflection,...result.transmission,result.R,result.T]
    worst=Math.max(worst,...values.map((x,j)=>Math.abs(x-reference[polarisation][j])))
    assert.ok(result.media[2].q.every(x=>x<0))
    assert.ok(result.absorption[0]>0 && result.absorption[2]>0)
    close(result.absorption[1],0)
    close(result.residual,0)
    for(let j=0;j<layers.length;j++) for(const end of [0,1]) {
      const probe=result.field(j,end*layers[j].thickness), face=result.faces[j+end]
      for(const key of ['E','H']) continuity=Math.max(continuity,difference(probe[key],face[key]))
    }
    const [a,b,c,d]=result.transfer, entrance=result.faces[0], last=result.faces.at(-1)
    close(difference(add(mul(a,last.E),mul(b,last.H)),entrance.E),0)
    close(difference(add(mul(c,last.E),mul(d,last.H)),entrance.H),0)
  }
  t.diagnostic(`Max amplitude component or power error ${worst}, interface mismatch ${continuity}`)
  assert.ok(worst<2e-13 && continuity<2e-13)
})

test('Multilayer · quarter-wave stack and exact internal cutoff',t=>{
  let worst=0
  for(const pairs of [1,4,12,64]) {
    const layers=Array.from({length:pairs},()=>[{eps:4,thickness:1/8},{thickness:1/4}]).flat()
    const result=multilayer({frequency,layers})
    const ratio=4**pairs
    worst=Math.max(worst,Math.abs(result.T/(4*ratio/(1+ratio)**2)-1))
    close(result.reflection[0],(1-ratio)/(1+ratio))
    if (pairs===64) assert.equal(result.transfer,null)
  }
  t.diagnostic(`Worst relative transmitted power error ${worst}`)
  assert.ok(worst<2e-12)
  const layer={frequency,eps:.25,thickness:.5,u:.5}
  const te=layerTransfer(layer), tm=layerTransfer({...layer,polarisation:'TM'})
  close(te[1][1],Math.PI)
  close(te[2][1],0)
  close(tm[1][1],0)
  close(tm[2][1],Math.PI/4)
})

test('Opaque gap, matched Drude layer and matched loss',()=>{
  const gap=multilayer({frequency,angle:Math.asin(.75),layers:[{eps:.25,thickness:1e4}]})
  assert.equal(gap.transfer,null)
  close(gap.R,1)
  close(gap.T,0)
  close(abs(gap.field(0,5e3).E),0)
  const drude={epsilonInf:1,oscillators:[{omega0:0,gamma:0,strength:2*(2*Math.PI*frequency)**2}]}
  const negative=multilayer({frequency,layers:[{eps:drude,mu:drude,thickness:.25}]})
  close(difference(negative.transmission,cis(Math.PI/2)),0)
  const lossy=multilayer({frequency,layers:[{eps:[1,-.25],mu:[1,-.25],thickness:2}]})
  close(lossy.R,0)
  close(lossy.T,Math.exp(-2*Math.PI))
  close(lossy.A,1-Math.exp(-2*Math.PI))
  close(lossy.field(0,1).flux,Math.exp(-Math.PI))
})

test('Scattering rejects unresolved feedback, invalid wave data, active loads and invalid probes',()=>{
  const mirror=[[1,0],[0,0],[0,0],[1,0]]
  assert.throws(()=>cascade(mirror,mirror),RangeError)
  for(const invalid of [{angle:Math.PI/2},{frequency:0},{polarisation:'TEM'},
    {incident:{mu:-1}},{substrate:{eps:[2,.2]}},{substrate:{mu:0}},
    {layers:[{thickness:-1}]},{layers:[{eps:[NaN,0],thickness:1}]}]) {
    assert.throws(()=>multilayer({frequency,...invalid}),RangeError)
  }
  assert.throws(()=>multilayer({frequency}).field(0,0),RangeError)
})
