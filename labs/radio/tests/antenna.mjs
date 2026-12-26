import assert from 'node:assert/strict';
import {defaults,metrics,power} from '../web/antenna.js';

const rad = Math.PI/180;
const close = (x,y,tolerance=1e-10) => assert.ok(
  Math.abs(x-y) <= tolerance, `${x} differs from ${y} by more than ${tolerance}`
);
const short = {...defaults,type:'short'};
const dipole = {...defaults,type:'dipole'};
for (const state of [short,dipole]) {
  close(power(state,0),1);
  close(power(state,110,90),0);
  close(power(state,23,-90),0);
  close(power(state,87,17),power(state,-99,17));
  assert.equal(metrics(state).beamwidth,null);
}
close(metrics(short).directivity,10*Math.log10(1.5));
close(metrics(dipole).directivity,2.15088,1e-5);
close(power(short,71,60),.25);
close(power(dipole,30,30),2/3);

const pair={...defaults,elements:2,steering:0};
close(power(pair,90),0);
close(power(pair,30),.5);
close(metrics(pair).beamwidth,60);
close(metrics({...pair,steering:30}).phase,-90);
const grating={...defaults,spacing:1,steering:30};
close(power(grating,-30),1);
close(power(grating,150),1);
close(power({...grating,backed:true},150),0);
close(metrics({...grating,backed:true}).directivity-metrics(grating).directivity,10*Math.log10(2));
assert.equal(metrics({...pair,steering:60,backed:true}).beamwidth,null);

// Check the closed-form array factor against direct complex summation.
function direct(s,az,el) {
  const step=2*Math.PI*s.spacing*(Math.cos(el)*Math.sin(az)-Math.sin(s.steering*rad));
  let re=0,im=0;
  for (let k=0;k<s.elements;k++) {
    re+=Math.cos(k*step);
    im+=Math.sin(k*step);
  }
  return Math.cos(el)**2*(re*re+im*im)/s.elements**2;
}

// Simpson integration over elevation and a midpoint sum in azimuth.
// For a backed array integrate only the front hemisphere.
function integratedDirectivity(s) {
  const n=320, limit=s.backed?Math.PI/2:Math.PI;
  let sum=0;
  for (let j=0;j<=n;j++) {
    const el=Math.PI*(j/n-.5);
    const weight=(j===0||j===n ? 1 : j%2 ? 4 : 2)*Math.cos(el);
    for (let i=0;i<n;i++) {
      const az=limit*((2*i+1)/n-1);
      const p=direct(s,az,el);
      sum+=weight*p;
      if (j%40===0 && i%15===0) close(power(s,az/rad,el/rad),p);
    }
  }
  const integral=sum*(Math.PI/3/n)*(2*limit/n);
  return 10*Math.log10(4*Math.PI/integral);
}
const cases=[pair,defaults,grating,{...defaults,backed:true,steering:-18,spacing:.44},
  {...defaults,elements:12,steering:63,spacing:1.25}];
const err=Math.max(...cases.map(s=>Math.abs(metrics(s).directivity-integratedDirectivity(s))));
assert.ok(err < 1e-6, 'Power integral mismatch in dB '+err);
console.log('Antenna checks passed. Worst directivity error vs numerical integration',err,'dB.');

// Arbitrary planar arrays. Expand |Σ E|² into pairwise cosines, independent
// of the real/imaginary component summation used by the implementation.
const custom=(sources,backed=false)=>({...defaults,type:'custom',sources,backed});
function pairwise(s,angle,elevation) {
  const az=angle*rad, el=elevation*rad;
  if (s.backed && Math.cos(az)<-1e-14) return 0;
  let sum=0, total=0;
  for (const a of s.sources) {
    total+=a.amp;
    for (const b of s.sources) {
      const sep=(a.x-b.x)*Math.sin(az)+(a.y-b.y)*Math.cos(az);
      sum+=a.amp*b.amp*Math.cos(rad*(a.phase-b.phase+360*sep*Math.cos(el)));
    }
  }
  return total ? Math.cos(el)**2*sum/(total*total) : 0;
}
const seed={x:0,y:0,amp:1,phase:0};
const opposite={...seed,phase:180};
for (const s of [custom([]),custom([{...seed,amp:0}]), custom([seed,opposite])]) {
  assert.equal(power(s,0),0);
  assert.deepEqual(metrics(s),{peakPower:0,peakAzimuth:null});
}
const unbalanced=custom([seed,{...opposite,amp:.5}]);
close(power(unbalanced,-40),1/9);
close(power(unbalanced,-40,60),1/36);
close(metrics(unbalanced).peakPower,1/9);
assert.equal(metrics(unbalanced).peakAzimuth,null);
const cols=custom(Array.from({length:defaults.elements},(_,i)=>({
  x:(i-2)*defaults.spacing,y:0,amp:.4,phase:i*metrics(defaults).phase
})));
close(metrics(cols).peakAzimuth,defaults.steering);
for (let a=-180;a<=180;a+=5) for (let e=-90;e<=90;e+=10)
  close(power(cols,a,e),power(defaults,a,e));

// Set independent x/y phases to point towards a prescribed azimuth,
// including peaks just to either side of the ±180° seam.
for (const angle of [0,36.481,89.9,-55.72,179.99,-179.99]) {
  const sources=[[0,0,1],[.4,.1,.83],[-.3,.2,.14],[.2,-.1,.72]].map(([x,y,amp])=>({
    x,y,amp,phase:-360*(x*Math.sin(angle*rad)+y*Math.cos(angle*rad))
  }));
  const s=custom(sources);
  const {peakPower,peakAzimuth}=metrics(s);
  close(peakPower,1);
  close(peakAzimuth,angle,1e-5);
  close(power(s,peakAzimuth),peakPower);
  s.backed=true;
  if (Math.abs(angle)>90) assert.equal(power(s,angle),0);
  assert.ok(Math.abs(metrics(s).peakAzimuth)<=90);
}
const irregular=custom(Array.from({length:16},(_,i)=>({
  x:4*Math.cos(3.6*i), y:4*Math.sin(8.45*i), amp:i/15, phase:21.1*i-172.5
})));
let worst=0;
for(const backed of [false,true]) {
  irregular.backed=backed;
  const m=metrics(irregular);
  for(let i=0;i<7200;i++) assert.ok(power(irregular,i/20)<=m.peakPower+1e-11);
  for(let a=-180;a<=180;a+=6) for(let e=-85;e<=85;e+=17) {
    const expected=pairwise(irregular,a,e);
    worst=Math.max(worst, Math.abs(expected-power(irregular,a,e)));
  }
}
assert.ok(worst<1e-12);
console.log('Custom array checks passed. Worst absolute power error vs pairwise interference',worst);
