import test from 'node:test'
import assert from 'node:assert/strict'
import {splitRing,wire,fishnet} from '../js/unitCells.js'
import {voxelise} from '../js/geometry.js'
import {createVolume} from '../js/volume.js'

const cell={shape:[32,32,80],spacing:1e-4}
const ring={outerRadius:1e-3,width:3e-4,thickness:2e-4,gap:4e-4}
const sheet={thickness:2e-4,separation:4e-4,aperture:[2e-3,1.2e-3],eps:2.25}
const at=(a,x,y,z)=>a*32*32*80+x+32*(y+32*z)

test('Ring opening interrupts tangential current on the positive z side only',()=>{
  const {pec,faces,pecEdges,featureCells}=splitRing({...cell,...ring})
  assert.deepEqual(faces,[30,50])
  assert.deepEqual(pecEdges,[292,312,292])
  assert.equal(featureCells,2)
  for(let x=14;x<18;x++) {
    assert.equal(pec[at(0,x,16,48)],0)
    assert.equal(pec[at(0,x,16,32)],1)
  }
  assert.equal(pec[at(0,16,16,40)],0)
  assert.equal(pec[at(2,24,16,40)],1)
})

test('Cyclic permutation of the cell and normal preserves the ring component count',()=>{
  for(const [i,normal] of ['x','y','z'].entries()) {
    const r=splitRing({shape:[20,20,20],spacing:1,normal,outerRadius:7,width:2,gap:4,thickness:2})
    const expected=[136,136,136]
    expected[i]=120
    assert.deepEqual(r.pecEdges,expected)
  }
})

test('Wire seam wraps the transverse profile and connects every axial edge',()=>{
  const rod=wire({...cell,radius:2e-4,center:[.001,0,.004]})
  assert.deepEqual(rod.faces,[38,42])
  assert.deepEqual(rod.pecEdges,[416,384,384])
  for(let x=0;x<32;x++) {
    assert.equal(rod.pec[at(0,x,0,40)],1)
    assert.equal(rod.pec[at(0,x,31,40)],1)
    assert.equal(rod.pec[at(0,x,16,40)],0)
  }
  const twin=wire({...cell,radius:2e-4,axis:'y'})
  assert.deepEqual(twin.pecEdges,[384,416,384])
  const combined=voxelise({...cell,periodic:[true,true,false],objects:[...rod.objects,...twin.objects]})
  assert.equal(combined.pec[at(1,16,14,40)],1)
  assert.equal(combined.pec[at(0,7,31,40)],1)
})

test('Circular section · component-wise area versus πR² at four resolutions',t=>{
  const errors=[1,2,4,8].map(n=>{
    const {pecEdges}=wire({shape:[8,20*n,20*n],spacing:.001/n,radius:.003})
    return Math.max(...pecEdges.map(v=>Math.abs(v/(8*Math.PI*(3*n)**2)-1)))
  })
  t.diagnostic('Worst relative area errors '+errors)
  assert.ok(errors[3]<.01&&errors[3]<errors[0])
})

test('Two aligned fishnet films and continuous dielectric partition every component',()=>{
  const {faces,pecEdges,eps,pec}=fishnet({...cell,...sheet})
  assert.deepEqual(faces,[36,44])
  assert.deepEqual(pecEdges,Array(3).fill(2*2*(32*32-20*12)))
  assert.equal(eps.filter(x=>x===2.25).length,3*4*32*32)
  for(const z of [36,37,42,43]) {
    assert.equal(pec[at(0,1,16,z)],1)
    assert.equal(pec[at(0,16,16,z)],0)
  }
  for(const z of [38,39,40,41]) assert.equal(eps[at(0,16,16,z)],2.25)
  // At normal incidence, Ex and Ey sit on integer z planes. The half-open
  // films centre their samples half a cell before the geometric midpoint.
  for(let a=0;a<3;a++) {
    let moment=0
    for(let z=0;z<80;z++) for(let j=0;j<32;j++) for(let i=0;i<32;i++)
      moment+=(z+(a===2 ? .5 : 0))*pec[at(a,i,j,z)]
    assert.equal(moment/pecEdges[a],a===2?40:39.5)
  }
  const moved=fishnet({...cell,...sheet,center:[0,0,.004]})
  assert.deepEqual(moved.pecEdges,pecEdges)
  assert.equal(moved.pec[at(0,0,0,36)],0)
  assert.equal(moved.pec[at(0,31,31,36)],0)
})

test('Yee integration · nonzero fields evolve while every ring edge remains clamped',()=>{
  const volume=splitRing({shape:[16,16,24],spacing:.001,outerRadius:.006,
    width:.002,thickness:.002,gap:.003})
  const initialH=Float64Array.from(volume.pec,(_,i)=>Math.sin(.1*i))
  const domain=createVolume({...volume,initialH,boundary:['periodic','periodic','pec'],courant:.4})
  for(let j=0;j<3;j++) domain.step()
  assert.ok(domain.e.some(x=>Math.abs(x)>.01))
  assert.ok(domain.e.every((x,i)=>!volume.pec[i]||x===0))
  assert.ok(domain.energy()>0)
})

test('Reject merged rings, collapsed apertures and out-of-bounds samples',()=>{
  for(const bad of [{width:.001},{gap:.002},{gapAxis:'y'},{center:[0,0,.0001]},
    {outerRadius:.0016}]) assert.throws(()=>splitRing({...cell,...ring,...bad}),RangeError)
  assert.throws(()=>fishnet({...cell,...sheet,aperture:[.004,.001]}),RangeError)
  assert.throws(()=>wire({...cell,radius:.001,axis:'z'}),RangeError)
  assert.throws(()=>wire({...cell,radius:.002}),RangeError)
})
