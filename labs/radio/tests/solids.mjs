import assert from 'node:assert/strict'
import {extent,extrude,makeSolid,meshFor,solidNames} from '../web/solids.js'
import {antennaPreset,duplicate,examples,makeTarget,radarPreset,restore,snapshot} from '../web/scenes.js'
import {advance,echo,echoProfile,mapPower,metrics} from '../web/radar.js'
import {prepareSurface} from '../web/surface.js'

const close=(x,y,tol=1e-9)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u]
const diff=(a,b)=>a.map((x,i)=>x-b[i])
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const area=mesh=>mesh.reduce((s,{a,b,c})=>s+.5*Math.hypot(...cross(diff(b,a),diff(c,a))),0)
const volume=mesh=>mesh.reduce((s,{a,b,c})=>s+dot(a,cross(b,c))/6,0)

// A sealed, consistently oriented mesh uses each edge once in each direction.
// Merge differences near 1e-15 at the poles of the sampled sphere.
function sealed(mesh) {
  const key=p=>p.map(x=>Math.round(1e9*x)).join()
  const counts=new Map()
  for(const {a,b,c} of mesh){
    for(const [from,to] of [[a,b],[b,c],[c,a]]){
      const first=key(from),last=key(to),id=first+'|'+last
      assert.notEqual(first,last)
      counts.set(id,(counts.get(id)??0)+1)
    }
  }
  for(const [id,count] of counts){
    assert.equal(count,1,id)
    assert.equal(counts.get(id.split('|').reverse().join('|')),1,id)
  }
}

// An L with area 6 and perimeter 14. Taper is a linear size ratio, not
// an area ratio. Reversing the sketch must preserve outward orientation.
const points=[[0,0],[4,0],[4,1],[1,1],[1,3],[0,3]]
for(const outline of [points,points.slice().reverse(),[points[0],...points,points[0]]]){
  for(const ratio of [.5,1,1.5]){
    const mesh=extrude({points:outline,closed:true},6,ratio)
    assert.equal(mesh.capped,true)
    sealed(mesh)
    close(volume(mesh),6*6*(1+ratio+ratio**2)/3)
    const top=mesh.filter(t=>t.mat==='accent'),bottom=mesh.filter(t=>t.mat==='trim')
    close(area(top),6*ratio**2)
    close(area(bottom),6)
    if(ratio===1)close(area(mesh),2*6+6*14)
    // A concave notch must stay outside the lid, even after scaling.
    for(const {a,b,c} of top) {
      const x=((a[0]+b[0]+c[0])/3-2)/ratio+2
      const y=((a[1]+b[1]+c[1])/3-1.5)/ratio+1.5
      assert.ok(x<=1||y<=1)
    }
  }
}
const wall=extrude({points:[[0,0],[3,4]],closed:false},2,1)
assert.equal(wall.capped,false)
close(area(wall),10)
for(const p of [[],[[0,1]],[[1,1],[1,1]]])assert.equal(extrude({points:p,closed:true},2,1).length,0)
for(const p of [[[0,0],[3,2],[0,3],[2,0]],[[0,0],[2,2],[4,4]]]){
  const mesh=extrude({points:p,closed:true},4,1)
  assert.equal(mesh.capped,false)
  assert.equal(mesh.length,2*p.length)
  assert.ok(mesh.every(t=>t.mat==='body'))
}

for(const name of Object.keys(solidNames)) {
  const mesh=meshFor(makeSolid(name)),radius=extent(mesh)
  assert.ok(mesh.length>0&&radius>0&&Number.isFinite(radius))
  assert.equal(meshFor(makeSolid(name)),mesh)
  for(const t of mesh) {
    assert.ok(area([t])>0)
    for(const p of [t.a,t.b,t.c])assert.ok(Math.hypot(...p)<=radius)
  }
  const response=prepareSurface(mesh,42,-12,250)
  assert.ok(response.power>0 && response.power<=1)
  assert.ok(response.peak.power>0 && response.peak.power<=response.power)
  assert.equal(response.weights.length,mesh.length)
}
const box=meshFor(makeSolid('box')),sphere=meshFor(makeSolid('sphere')),cone=meshFor(makeSolid('cone'))
for(const mesh of [box,sphere,cone])sealed(mesh)
close(volume(box),10*6*5)
close(area(box),2*(10*6+10*5+6*5))
close(extent(sphere),5)
close(area(sphere)/(4*Math.PI*25),1,.003)
close(volume(sphere)/(4*Math.PI*125/3),1,.005)
close(area(cone)/(Math.PI*5*(Math.hypot(5,8)+5)),1,.002)
close(volume(cone)/(Math.PI*25*8/3),1,.002)

// Scene files contain the editor's solid and independent target copies.
const sketch={...makeSolid('sketch'),heat:false,height:6,taper:120,sketch:{points,closed:true,angle:0}}
const antenna=antennaPreset('ring')
assert.deepEqual(examples[3],solidNames)
assert.deepEqual(restore({mode:'solid',radar:{}}).radar.solid,makeSolid())
assert.equal(restore({mode:'scope',radar:{}}).radar.solid,undefined)
for(const solid of [...Object.keys(solidNames).map(makeSolid),sketch]){
  const radar=radarPreset('crossing')
  radar.solid=solid
  radar.targets[0].solid=solid
  const saved=snapshot(antenna,radar,'solid',[.5,4])
  const data=restore(JSON.parse(JSON.stringify(saved)))
  assert.equal(data.mode,'solid')
  assert.deepEqual(data.rates,[.5,4])
  assert.deepEqual(data.radar.solid,solid)
  assert.deepEqual(data.radar.targets[0].solid,solid)
  assert.notStrictEqual(data.radar.targets[0].solid,data.radar.solid)
  close(echo(data.radar,radar.targets[0].range),echo(radar,radar.targets[0].range))
  if(solid.name==='sketch'){
    data.radar.solid.sketch.points[0][0]+=1
    assert.deepEqual(data.radar.targets[0].solid.sketch.points,points)
    duplicate(data.radar)
    data.radar.targets.at(-1).solid.sketch.points[1][0]+=1
    assert.deepEqual(data.radar.targets[0].solid.sketch.points,points)
  }
}
function invalid(solid) {
  assert.throws(()=>restore({radar:{solid}}))
  assert.throws(()=>restore({radar:{targets:[{solid}]}}))
}
for(const [key,low,high] of [
  ['angle',0,360],['elevation',-90,90],['bandwidth',1,2000],['height',.2,20],['taper',10,150]
]){
  for(const x of [low,high])assert.equal(restore({radar:{solid:{...sketch,[key]:x}}}).radar.solid[key],x)
  for(const x of [low-.001,high+.001,NaN,Infinity,String(low)])invalid({...sketch,[key]:x})
}
for(const name of ['unknown','toString','__proto__',0])invalid({name})
invalid(makeSolid('sketch'))
for(const p of [[],[[0,0]],[[1,1],[1,1]],[[23,0],[0,1]],[[1,1,1],[2,2]],Array(97).fill([1,2])]){
  invalid({...sketch,sketch:{...sketch.sketch,points:p}})
}

// A broadside wall 2 m north of the centre gives a single nearer echo.
// Use the radar's 2 m resolution rather than the editor's 250 MHz bandwidth.
const target=makeTarget(500,27,18,-10)
target.solid={...makeSolid('sketch'),angle:0,elevation:0,taper:100,
  sketch:{closed:false,points:[[-2,2],[2,2]],angle:0}}
const r={...radarPreset('start'),targets:[target],bandwidth:74.9481145,gain:()=>.5}
const weight=.25*.1
close(metrics(r).rangeResolution,2)
close(echo(r,498),weight)
close(echo(r,500),0)
close(echo(r,499),weight*4/Math.PI**2)
close(mapPower(r,498,18),weight)
close(mapPower(r,498,18+metrics(r).velocityResolution),0)
const initial=echoProfile(r),mesh=meshFor(target.solid)
advance(r,1)
close(echo(r,480),weight)
target.bearing=115
close(echo(r,480),weight)
target.solid.angle=90
close(echo(r,480),0)
target.solid.angle=0
target.solid.elevation=90
close(echo(r,480),0)
target.solid.elevation=0
assert.equal(meshFor(target.solid),mesh)
for(const p of target.solid.sketch.points)p[1]=4
assert.notEqual(meshFor(target.solid),mesh)
close(echo(r,478),weight)
r.bandwidth/=2
close(echo(r,480),weight*4/Math.PI**2)
close(initial(498),weight)

// Two equal illuminated box faces at ±3 m. The back face is exactly three
// resolution cells away. A point at the same range adds independently.
r.bandwidth*=2
target.solid={...makeSolid('box'),angle:0,elevation:0}
const front=target.range-3
close(echo(r,front),weight*50/280)
close(mapPower(r,front+6,18),weight*50/280)
r.targets.push(makeTarget(front,27,18))
close(echoProfile(r)(front),weight*50/280+.25)
close(mapPower(r,front,18),weight*50/280+.25)
console.log('Solid geometry, scene persistence and radar coupling checks passed')
