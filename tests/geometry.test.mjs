import test from 'node:test'
import assert from 'node:assert/strict'
import {solid,box,sphere,cylinder,union,intersect,subtract,rotate,extrude,voxelMask,
  voxelise,stl,pcb,boardVolume} from '../js/geometry.js'
import {preset,layerMask} from '../labs/radio/web/board/board.js'
import {boardSolver,S} from '../labs/radio/web/board/fdtd.js'

const count=mask=>mask.reduce((a,b)=>a+b,0)
const small={spacing:.001,shape:[8,7,6]}
const index=(a,i,j,k)=>a*8*7*6+i+8*(j+7*k)

test('One edge and its dual face have independent staggered material samples',()=>{
  for (let a=0;a<3;a++) for (const magnetic of [false,true]) {
    const center=[3,2,4].map((x,j)=>(x+((a===j)!==magnetic ? .5 : 0))*.001)
    const s=sphere(center,.0002),mask=voxelMask({...small,solid:s,magnetic})
    assert.equal(count(mask),1)
    assert.equal(mask[index(a,3,2,4)],1)
    const {eps,mu,pec}=voxelise({...small,objects:[{solid:s,eps:[2,3,4],mu:[5,6,7],pec:true}]})
    assert.equal(eps[index(a,3,2,4)],magnetic?1:a+2)
    assert.equal(mu[index(a,3,2,4)],magnetic?a+5:1)
    assert.equal(count(pec),magnetic?0:1)
  }
})

test('Boolean cut, positive rotation and last material precedence',()=>{
  const block=box([0,0,0],[4,4,1])
  const hole=cylinder([2,2,.5],.6,2)
  const slotted=subtract(block,hole)
  assert.equal(slotted.contains(2,2,.5),false)
  const l=extrude([[0,0],[3,0],[3,1],[1,1],[1,3],[0,3]],0,1)
  assert.equal(l.contains(.5,2,.7),true)
  assert.equal(l.contains(2,2,.7),false)
  const turn=rotate(l,Math.PI/2)
  assert.equal(turn.contains(-.5,2,.7),true)
  assert.equal(turn.contains(.5,2,.7),false)
  const c=intersect(union(slotted,hole),block)
  const g=voxelise({shape:[4,4,2],spacing:1,objects:[{solid:c,pec:true},
    {solid:solid([1,1,0],[3,3,1],(x,y,z)=>x>=1&&x<3&&y>=1&&y<3&&z>=0&&z<1),eps:4}]})
  assert.equal(count(g.pec),3*12)
  assert.equal(g.eps.filter(x=>x===4).length,3*4)
})

test('Wrapped geometry gives the same masks after a period translation',()=>{
  const run=x=>voxelMask({...small,periodic:[true,false,false],solid:box([x,0,0],[x+.003,.002,.002])})
  const a=run(-.001)
  assert.deepEqual(a,run(.007))
  assert.equal(count(a),3*3*2*2)
  assert.equal(a[index(0,7,0,0)],1)
})

function cube(x) {
  const v=Array.from({length:8},(_,i)=>[x+2*(i&1),1+2*((i>>1)&1),1+2*((i>>2)&1)])
  return [[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]]
    .flatMap(([a,b,c,d])=>[[v[a],v[b],v[c]],[v[a],v[c],v[d]]])
}
function ascii(facets) {
  const body=facets.map(f=>'facet normal 0 0 0\nouter loop\n'+
    f.map(p=>'vertex '+p.join(' ')).join('\n')+'\nendloop\nendfacet').join('\n')
  return 'solid boxes\n'+body+'\nendsolid boxes'
}
function binary(facets) {
  const bytes=new Uint8Array(84+50*facets.length+7).subarray(7)
  bytes.set(new TextEncoder().encode('solid binary meshes can have this header'))
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  v.setUint32(80,facets.length,true)
  facets.forEach((f,i)=>f.flat().forEach((x,j)=>v.setFloat32(96+50*i+4*j,x,true)))
  return bytes
}

test('STL scans two closed components, shared vertices, edges and diagonal crossings',()=>{
  const faces=[...cube(1),...cube(4)], text=ascii(faces)
  const model=union(box([.002,.001,.001],[.004,.003,.003]),box([.005,.001,.001],[.007,.003,.003]))
  for (const input of [text,new TextEncoder().encode(text),binary(faces)]) {
    const mesh=stl(input,{scale:.001,offset:[.001,0,0]})
    for (const magnetic of [false,true]) {
      const sample=solid=>voxelMask({...small,solid,magnetic})
      assert.deepEqual(sample(mesh),sample(model))
    }
  }
  assert.throws(()=>stl(ascii(faces.slice(1))),RangeError)
  assert.throws(()=>stl(binary(faces).subarray(0,120)))
  assert.throws(()=>stl(ascii([[[0,0,0],[1,1,1],[2,2,2]]])),RangeError)
})

test('Oblique STL tetrahedron agrees with its independent plane inequality',()=>{
  const a=[0,0,0],b=[6,0,0],c=[0,5,0],d=[0,0,4]
  const mesh=stl(binary([[a,b,c],[a,c,d],[a,b,d],[b,c,d]]))
  for(let k=0;k<17;k++) for(let j=0;j<21;j++) for(let i=0;i<25;i++)
    assert.equal(mesh.contains(i/4,j/4,k/4),10*i+12*j+15*k<240)
})

test('Sphere volume estimates converge against the continuum volume',t=>{
  const errors=[]
  for(const n of [12,24,48]) {
    const mask=voxelMask({shape:[n,n,n],spacing:1/n,solid:sphere([.5,.5,.5],.4)})
    errors.push(Math.abs(count(mask)/(3*n**3)/(4*Math.PI*.4**3/3)-1))
  }
  t.diagnostic('Relative volume errors '+errors)
  assert.ok(errors[2]<errors[0]&&errors[2]<.01)
})

test('Patterned stack with drilled via and clipped board-local polygon',()=>{
  const objects=pcb({size:[6,6],origin:[1,1,1],pixels:[2,2],layers:[
    {thickness:1,pec:true,mask:Uint8Array.of(1,0,0,0)},
    {thickness:2,eps:4},
    {thickness:1,pec:true,polygons:[[[3,0],[9,0],[9,6],[3,6]]]}
  ],vias:[{center:[3,3],radius:1.2,drill:.6}]})
  const {pec,eps}=voxelise({...small,spacing:1,objects})
  assert.equal(pec[index(0,1,2,1)],1)
  assert.equal(pec[index(0,5,2,1)],0)
  assert.equal(pec[index(0,5,2,4)],1)
  assert.equal(pec[index(0,7,2,4)],0)
  assert.equal(pec[index(2,5,4,2)],1)
  assert.equal(pec[index(2,4,4,2)],0)
  assert.equal(eps[index(2,4,4,2)],1)
  assert.equal(eps[index(2,2,2,2)],4)
})

test('Decoded workbench board matches all three existing edge coefficient arrays',t=>{
  const board=preset('cubesat')
  board.ground=false
  layerMask(board,'1')[300]=1
  layerMask(board,'via')[300]=1
  layerMask(board,'back')[300]=1
  const {fields}=boardSolver(board)
  const {eps,pec}=boardVolume({board})
  const arrays=[fields.ax,fields.ay,fields.az]
  let worst=0
  arrays.forEach((a,j)=>a.forEach((value,i)=>{
    const k=i+a.length*j,expected=pec[k]?0:S/eps[k]
    worst=Math.max(worst,Math.abs(value-expected))
    if (value!==Math.fround(expected)) assert.fail('Mismatch at '+k)
  }))
  t.diagnostic('Largest binary32 rounding error '+worst)
  assert.ok(worst<3e-8)
})

test('Invalid bounds, mask shapes and constitutive values are rejected',()=>{
  assert.throws(()=>voxelise({...small,shape:[1,0,2]}),RangeError)
  assert.throws(()=>voxelise({...small,background:{eps:-2}}),RangeError)
  assert.throws(()=>voxelise({...small,periodic:[1,false,false]}),RangeError)
  assert.throws(()=>box([0,0,1],[2,2,1]),RangeError)
  assert.throws(()=>extrude([[0,0],[1,1],[2,2]],1,2),RangeError)
  assert.throws(()=>boardVolume({board:{layers:1,ground:true,er:2,metal:[1]}}),RangeError)
  assert.throws(()=>pcb({size:[1,1],pixels:[1,1],layers:[{thickness:1,mask:Uint8Array.of(2)}]}),RangeError)
})
