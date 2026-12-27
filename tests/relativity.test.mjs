import test from 'node:test';
import assert from 'node:assert/strict';
import {
  boostEvent, boostFields, fieldInvariants, retardedEvent, movingChargeField,
  lienardWiechert, lienardWiechertPotentials, c, epsilon0
} from '../js/relativity.js';

const zero=[0,0,0];
const scale=(a,k)=>a.map(x=>x*k);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const norm=a=>Math.hypot(...a);
const combine=({E,B})=>[...E,...scale(B,c)];
const relative=(a,b)=>norm(sub(a,b))/norm(b);
const coulomb=1/(4*Math.PI*epsilon0);

// Independent passive Lorentz matrix acting on both indices of F^{μν}.
// F^{i0}=E_i and F^{12}=−c B_z with cyclic spatial components.
function tensorBoost(E,B,v) {
  const beta=scale(v,1/c), b=norm(beta), g=1/Math.sqrt(1-b*b);
  const [x,y,z]=E, [a,d,e]=scale(B,c);
  const tensor=[[0,-x,-y,-z],[x,0,-e,d],[y,e,0,-a],[z,-d,a,0]];
  const indices=[0,1,2,3];
  function lambda(i,j) {
    if (!i && !j) return g;
    if (!i || !j) return -g*beta[i+j-1];
    return Number(i===j)+(b ? (g-1)*beta[i-1]*beta[j-1]/b**2 : 0);
  }
  function component(i,j) {
    let value=0;
    for (const u of indices) for (const w of indices) value+=lambda(i,u)*lambda(j,w)*tensor[u][w];
    return value;
  }
  return [component(1,0),component(2,0),component(3,0),component(3,2),component(1,3),component(2,1)];
}

test('Observer boost · field tensor, both invariants and inverse',t=>{
  const fields=[
    {E:[1,2,-3],B:scale([-.4,.9,1.5],1/c)},
    {E:[0,1,0],B:[0,0,1/c]},
    {E:[1,0,0],B:zero}, {E:zero,B:[.2,0,-.35]}
  ];
  let matrix=0, inverse=0, invariant=0;
  for (const {E,B} of fields) for (const beta of [zero,[.6,0,0],[-.8,.3,.25],[.1,-.12,.98]]) {
    const v=scale(beta,c), boosted=boostFields(E,B,v);
    const original=combine({E,B});
    matrix=Math.max(matrix,relative(combine(boosted),tensorBoost(E,B,v)));
    inverse=Math.max(inverse,relative(combine(boostFields(boosted.E,boosted.B,scale(v,-1))),original));
    const before=fieldInvariants(E,B), after=fieldInvariants(boosted.E,boosted.B);
    invariant=Math.max(invariant,Math.abs(before.electricMinusMagnetic-after.electricMinusMagnetic)/norm(original)**2,
      c*Math.abs(before.dot-after.dot)/norm(original)**2);
  }
  assert.ok(Math.max(matrix,inverse,invariant)<2e-13);
  t.diagnostic('Tensor relative '+matrix+', inverse relative '+inverse+', scaled invariant '+invariant);
});

test('Observer boost · longitudinal field and co-propagating light',()=>{
  const v=[.6*c,0,0];
  const beam=boostFields([0,1,0],[0,0,1/c],v);
  assert.ok(relative(combine(beam),[0,.5,0,0,0,.5])<1e-15);
  assert.deepEqual(boostFields([2,0,0],zero,v).E,[2,0,0]);
  const event=boostEvent({time:1/c,position:[1,0,0]},v);
  assert.ok(Math.abs(event.time*c-.5)<1e-15);
  assert.ok(Math.abs(event.position[0]-.5)<1e-15);
});

test('Uniform charge · past light cone, supplied retarded fields and boosted Coulomb field',t=>{
  let cone=0, comparison=0, rest=0;
  const point=[2,-.4,.3];
  for (const beta of [zero,[.6,0,0],[.3,.7,-.4],[-.99,0,0],[.99,0,0]]) {
    for (const time of [-4/c,0,3/c,6/c]) {
      const velocity=scale(beta,c), charge=-1.7e-9;
      const source={position:zero,velocity,charge};
      const field=movingChargeField(source,point,time);
      const e=field.event;
      assert.ok(e.time<time);
      cone=Math.max(cone,Math.abs(norm(sub(point,e.position))/(c*e.delay)-1),
        norm(sub(e.position,scale(velocity,e.time)))/e.distance,
        norm(sub(e.direction,scale(sub(point,e.position),1/e.distance))));
      const supplied=lienardWiechert({...e,charge,acceleration:zero},point);
      comparison=Math.max(comparison,relative(combine(supplied),combine(field)));
      assert.ok(Math.abs(supplied.arrivalTime-time)<2e-13*e.delay);
      const local=boostEvent({position:point,time},velocity);
      const E=scale(local.position,coulomb*charge/norm(local.position)**3);
      const ref=boostFields(E,zero,scale(velocity,-1));
      rest=Math.max(rest,relative(combine(field),combine(ref)));
    }
  }
  assert.ok(Math.max(cone,comparison,rest)<2e-12);
  t.diagnostic('Normalised event error '+cone+', retarded field relative '+comparison+', rest-frame relative '+rest);
});

test('Uniform charge · stable receding branch and explicit reference epoch',()=>{
  const speed=.999999999*c, v=[speed,0,0];
  const e=retardedEvent({position:[2,0,0],velocity:v,epoch:1},[1,0,0],1);
  assert.ok(Math.abs(e.delay*(c+speed)-1)<5e-16);
  assert.ok(Math.abs(e.direction[0]+1)<1e-15);
});

test('Lorenz-gauge potentials · static, approaching, receding and transverse motion',t=>{
  const charge=-2e-9, point=[3,2,1], position=[1,2,1], time=2/c;
  let worst=0;
  for (const [beta,factor] of [[zero,1],[[.6,0,0],2.5],[[-.6,0,0],.625],[[0,.8,0],1]]) {
    const event={charge,position,velocity:scale(beta,c),time};
    const p=lienardWiechertPotentials(event,point);
    const expected=coulomb*charge*factor/2;
    const reference=[expected,...scale(beta,expected)];
    worst=Math.max(worst,relative([p.phi,...scale(p.A,c)],reference));
    assert.equal(p.delay,2/c);
    assert.equal(p.arrivalTime,4/c);
  }
  assert.ok(worst<2e-15);
  t.diagnostic('Worst four-potential relative error '+worst);
});

test('Accelerated charge · transverse radiation decays as inverse distance',()=>{
  const event={position:zero,velocity:zero,acceleration:[9,2*c*c,0],time:0,charge:2e-9};
  for (const r of [.2,1,10]) {
    const f=lienardWiechert(event,[r,0,0]);
    const a=coulomb*event.charge;
    assert.ok(relative(f.radiationField,[0,-2*a/r,0])<1e-15);
    assert.ok(relative(f.velocityField,[a/r**2,0,0])<1e-15);
    assert.ok(relative(f.B,[0,0,-2*a/(c*r)])<1e-15);
  }
});

test('Relativity · reject nonphysical speeds and coincidence, preserve true zero',()=>{
  for (const v of [[c,0,0],[c/Math.SQRT2,c/Math.SQRT2,0],[0,.9*c,.9*c],[0,0,-1.01*c]]) {
    assert.throws(()=>boostFields(zero,zero,v),RangeError);
    assert.throws(()=>retardedEvent({position:zero,velocity:v},[1,0,0],0),RangeError);
  }
  const source={charge:0,position:zero,velocity:zero};
  assert.throws(()=>movingChargeField(source,zero,0),RangeError);
  assert.throws(()=>lienardWiechert({...source,acceleration:zero,time:0},zero),RangeError);
  assert.throws(()=>lienardWiechertPotentials({...source,time:0},zero),RangeError);
  assert.equal(norm(combine(movingChargeField(source,[1,0,0],0))),0);
  assert.throws(()=>fieldInvariants([NaN,0,0],zero),TypeError);
});
