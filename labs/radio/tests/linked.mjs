import assert from 'node:assert/strict'
import * as A from '../web/antenna.js'
import * as R from '../web/radar.js'
import {fieldAt} from '../web/waves.js'
import {validateSetup} from '../web/controls.js'

const a=structuredClone(A.defaults),r=structuredClone(R.defaults)
const radians=Math.PI/180
const close=(x,y,tolerance=1e-10)=>assert.ok(Math.abs(x-y)<tolerance,x+' vs '+y)
const out=[0,0]
fieldAt(0,2,[{x:0,delay:0}],out)
close(out[0],.5)
close(out[1],0)
fieldAt(0,1,[{x:-.25,delay:0},{x:.25,delay:.5}],out)
close(Math.hypot(...out),0)

// In the distant horizontal plane, the normalised wave field converges to
// the far-field pattern. Use the exact probe path rather than display colours.
const emitters=Array.from({length:a.elements},(_,i)=>{
  const x=(i-(a.elements-1)/2)*a.spacing
  return {x,delay:x*Math.sin(a.steering*radians)}
})
for(const bearing of [-90,-60,-5,0,20,50,135,160,215,315]){
  const t=bearing*radians,D=100000
  fieldAt(D*Math.sin(t),D*Math.cos(t),emitters,out)
  close((D*Math.hypot(...out))**2,A.power(a,bearing),1e-8)
}
const t=r.targets[0]
close(t.bearing,a.steering)
r.gain=theta=>A.power(a,theta)
r.targets=[t]
close(R.echo(r,t.range),1)
a.steering=0
close(R.echo(r,t.range),A.power(a,t.bearing)**2)
assert.ok(R.echo(r,t.range)<.01)
validateSetup({radar:{targets:[{range:5.123,speed:200}]},antenna:{type:'fake',elements:150}},a,r)
assert.equal(t.range,5.123)
assert.equal(t.speed,14)
assert.equal(a.type,'array')
assert.equal(a.elements,6)
console.log('Wave probe, antenna–radar coupling and setup checks passed')
