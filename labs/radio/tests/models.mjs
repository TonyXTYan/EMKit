import assert from 'node:assert/strict'
import {makeModel} from '../web/models.js'

const dimensions={plane:[38,35.78,11.08],car:[4.68,2.14,1.30],boat:[35.68,9.48,12.18]}
const materials=['body','trim','glass','accent','engine','gold'].sort()

for(const [name,size] of Object.entries(dimensions)) {
  const mesh=makeModel(name)
  assert.ok(mesh.length>0 && mesh.length<=6000)
  assert.deepEqual([...new Set(mesh.map(f=>f.mat))].sort(),materials)
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  let signedSum=0
  const ids=new Set()
  for(const {a,b,c} of mesh){
    for(const point of [a,b,c]){
      assert.ok(Array.isArray(point) && point.length===3 && point.every(Number.isFinite))
      point.forEach((v,i)=>{min[i]=Math.min(v,min[i]);max[i]=Math.max(v,max[i])})
    }
    const id=[a,b,c].map(point=>point.join(',')).sort().join('|')
    assert.ok(!ids.has(id),'Duplicate triangle on '+name)
    ids.add(id)
    const [u,v,w]=b.map((p,i)=>p-a[i]),[x,y,z]=c.map((p,i)=>p-a[i])
    const n=[v*z-w*y,w*x-u*z,u*y-v*x]
    assert.ok(Math.hypot(...n)>1e-10,'Degenerate triangle on '+name)
    signedSum+=n[0]*a[0]+n[1]*a[1]+n[2]*a[2]
  }
  // The meshes combine shells and open details. The sign is a broad check
  // for a reversed model, not a watertightness condition.
  assert.ok(signedSum>0)
  assert.ok(Math.abs(min[1]+max[1])<1e-10)
  for(let i=0;i<3;i++) assert.ok(Math.abs(max[i]-min[i]-size[i])<.02)
  const copy=makeModel(name)
  assert.deepEqual(copy,mesh)
  assert.notEqual(copy[0].a,mesh[0].a)
  console.log(name,mesh.length,'triangles validated')
}
assert.throws(()=>makeModel('missing'))
