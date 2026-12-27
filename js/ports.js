// Vacuum Floquet ports normal to z, exp(+iωt), forward exp(−ik·r).
// Position inputs are in Yee cells unless explicitly marked SI.
import {createVolume} from "./volume.js";
import {abs,abs2,add,cis,div,mul,scale,sub} from "./waves.js";
import {retrieve as slabIndex} from "./effective.js";

const tau=2*Math.PI, c=299792458;
const positive=x=>Number.isFinite(x) && x>0;
const pair=a=>Array.isArray(a) && a.length===2 && Number.isFinite(a[0]) && Number.isFinite(a[1]);
const coName=p=>p==="x" ? "TM" : p==="y" ? "TE" : p;
const project=(a,b,u)=>add(scale(a,u[0]),scale(b,u[1]));

function grid(shape,spacing,bloch) {
  if (!Array.isArray(shape) || shape.length!==3 || !Array.from(shape).every(x=>Number.isSafeInteger(x)&&x>0) ||
      !positive(spacing) || !Array.isArray(bloch) || bloch.length!==3 || bloch[2]!==0 ||
      ![bloch[0],bloch[1]].every(p=>Number.isFinite(p)&&Math.abs(p)<=Math.PI))
    throw new RangeError("Use a positive cubic mesh and reduced x,y Bloch phases in [−π,π]");
}

function lateral([nx,ny],bloch,order) {
  if (!pair(order) || !order.every(Number.isSafeInteger)) throw new RangeError("Use integer diffraction orders");
  const x=(bloch[0]+tau*order[0])/nx, y=(bloch[1]+tau*order[1])/ny;
  if (Math.abs(x)>=Math.PI || Math.abs(y)>=Math.PI)
    throw new RangeError("Resolve the transverse order strictly below spatial Nyquist");
  const sx=2*Math.sin(x/2), sy=2*Math.sin(y/2), r=Math.hypot(sx,sy);
  const TM=r ? [sx/r,sy/r] : [1,0], TE=[-TM[1],TM[0]];
  return {x,y,r,TM,TE};
}

/** Vacuum mode of the actual difference equations. kx,ky,kz in rad/m.
 * The TM basis points along the discrete transverse gradient. */
export function channel({shape,spacing,bloch=[0,0,0],order=[0,0],dt,frequency}) {
  grid(shape,spacing,bloch);
  if (!positive(dt) || !positive(frequency) || !(frequency*dt<.5))
    throw new RangeError("Use positive frequencies below temporal Nyquist");
  const {x,y,r,TM,TE}=lateral(shape,bloch,order);
  const k=2*Math.sin(Math.PI*frequency*dt)*spacing/(c*dt);
  const z2=(k-r)*(k+r);
  if (!positive(k) || !(k<2)) throw new RangeError("Resolve the vacuum wavelength on the Yee grid");
  const cutoff=Math.abs(z2)<=64*Number.EPSILON*k*k;
  const open=z2>0 && !cutoff;
  const z=open ? Math.sqrt(z2) : 0;
  const kz=open ? 2*Math.asin(z/2)/spacing : null;
  const cosine=open ? Math.sqrt(1-z2/4) : null;
  return {frequency,order:[...order],kx:x/spacing,ky:y/spacing,kz,open,cutoff,cosine,TM,TE,
    admittance:open ? {TM:k/z,TE:z/k} : null};
}

// Transverse phase at Ex,Hy and Ey,Hx. Use conjugate factors to drive.
function weights(shape,bloch,order) {
  const [nx,ny]=shape, {x,y}=lateral(shape,bloch,order);
  const w=new Float64Array(4*nx*ny);
  for (let j=0;j<ny;j++) for (let i=0;i<nx;i++) {
    const phase=x*i+y*j, k=4*(i+nx*j);
    w[k]=Math.cos(phase+x/2); w[k+1]=Math.sin(phase+x/2);
    w[k+2]=Math.cos(phase+y/2); w[k+3]=Math.sin(phase+y/2);
  }
  return w;
}

function reducePlane({e,h,ei,hi},w,z,n,out) {
  const area=w.length/4, start=z*area;
  out.fill(0);
  for (let j=0;j<area;j++) {
    const i=start+j;
    for (let a=0;a<2;a++) {
      const k=4*j+2*a, u=w[k], v=w[k+1];
      const p=i+a*n, q=i+(1-a)*n;
      const er=e[p], ed=ei ? ei[p] : 0;
      const sign=a ? -.5 : .5;
      const hr=sign*(h[q]+h[q-area]), hd=hi ? sign*(hi[q]+hi[q-area]) : 0;
      out[2*a]+=u*er-v*ed;
      out[2*a+1]+=u*ed+v*er;
      out[4+2*a]+=u*hr-v*hd;
      out[5+2*a]+=u*hd+v*hr;
    }
  }
  for (let j=0;j<8;j++) out[j]/=area;
}

function split(raw,mode,pol,dt,norm) {
  const u=mode[pol], Y=mode.admittance[pol];
  const E=project([raw[0],raw[1]],[raw[2],raw[3]],u);
  const h=project([raw[4],raw[5]],[raw[6],raw[7]],u);
  // Undo half-step magnetic lag and the mean of the two half-cell
  // magnetic samples. Both propagation directions have the same cosine.
  const correction=scale(cis(Math.PI*mode.frequency*dt),1/(Y*mode.cosine));
  const difference=mul(h,correction);
  return {forward:scale(add(E,difference),.5*norm),backward:scale(sub(E,difference),.5*norm)};
}

/** Accumulate weighted Fourier coefficients on two integer z
 * planes. The first supplied E snapshot defines time zero. */
export function monitor({shape,spacing,dt,bloch=[0,0,0],planes,frequencies,orders=[[0,0]]}) {
  grid(shape,spacing,bloch);
  const [nx,ny,nz]=shape, n=nx*ny*nz;
  if (!pair(planes) || !planes.every(Number.isInteger) || planes[0]<1 ||
      planes[1]>=nz || planes[0]>=planes[1]) throw new RangeError("Use two ordered interior port planes");
  if (!Array.isArray(orders) || !orders.length || !orders.every(pair) ||
      new Set(orders.map(x=>x.join(","))).size!==orders.length || !orders.some(([a,b])=>!a&&!b))
    throw new RangeError("Supply distinct diffraction orders including [0,0]");
  if (!(Array.isArray(frequencies)||frequencies instanceof Float64Array) || !frequencies.length)
    throw new RangeError("Supply a nonempty frequency list in Hz");
  const masks=orders.map(order=>weights(shape,bloch,order));
  const bins=Array.from(frequencies,frequency=>({
    frequency, data:orders.map(order=>({
      mode:channel({shape,spacing,bloch,dt,order,frequency}),
      planes:[new Float64Array(8),new Float64Array(8)]
    }))
  }));
  const value=new Float64Array(8);
  let samples=0,totalWeight=0;
  function sample(volume,weight=1) {
    if (!Number.isFinite(weight) || weight<0) throw new RangeError("Use finite nonnegative window weights");
    const {e,h,ei,hi}=volume;
    if (e?.length!==3*n || h?.length!==3*n ||
        ((ei||hi||bloch[0]||bloch[1]) && (ei?.length!==3*n || hi?.length!==3*n)))
      throw new RangeError("Expected matching Yee snapshots");
    for (const bin of bins) {
      const angle=-tau*(bin.frequency*dt)*samples;
      bin.re=weight*Math.cos(angle);
      bin.im=weight*Math.sin(angle);
    }
    for (let m=0;m<masks.length;m++) for (let p=0;p<2;p++) {
      reducePlane(volume,masks[m],planes[p],n,value);
      for (const bin of bins) {
        const out=bin.data[m].planes[p];
        for (let i=0;i<8;i+=2) {
          out[i]+=value[i]*bin.re-value[i+1]*bin.im;
          out[i+1]+=value[i]*bin.im+value[i+1]*bin.re;
        }
      }
    }
    samples++;
    totalWeight+=weight;
  }
  function result() {
    if (!positive(totalWeight)) throw new RangeError("No weighted port observations");
    return bins.map(({frequency,data})=>{
      const channels=[];
      for (const {mode,planes} of data) {
        if (!planes.every(p=>p.every(Number.isFinite))) throw new RangeError("Non-finite monitored fields");
        if (!mode.open) continue;
        for (const polarisation of ["TM","TE"]) {
          const [front,back]=planes.map(p=>split(p,mode,polarisation,dt,1/totalWeight));
          channels.push({order:mode.order,polarisation,kz:mode.kz,front,back,
            flux:mode.admittance[polarisation]*mode.cosine});
        }
      }
      return {frequency,channels};
    });
  }
  return {sample,result};
}

const specular=a=>!a.order[0] && !a.order[1];
const openPower=(a,b)=>abs2(a)+abs2(b);

// Invert the measured pair of incoming waves. Both independent launches
// can have small counter-illumination from the truncation boundaries.
function scattering(left,right,co) {
  const a=left.channels[co].front.forward, b=left.channels[co].back.backward;
  const d=right?.channels[co].back.backward, e=right?.channels[co].front.forward;
  const det=right ? sub(mul(a,d),mul(b,e)) : a;
  if (!positive(abs(det)) || (right && abs(det)<1e-9*abs(a)*abs(d)))
    throw new RangeError("Unresolved incident port basis");
  return left.channels.map((x,i)=>{
    const y=right?.channels[i];
    function coefficients(v,w) {
      if (!right) return [div(v,a)];
      return [div(sub(mul(v,d),mul(w,b)),det),div(sub(mul(w,a),mul(v,e)),det)];
    }
    const L=coefficients(x.front.backward,y?.front.backward);
    const R=coefficients(x.back.forward,y?.back.forward);
    return {L,R};
  });
}

// Count the open transverse Fourier orders on the grid to flag omitted
// power. Each order represents two independent tangential polarisations.
function openOrders({shape:[nx,ny],spacing,bloch},frequency,dt) {
  const p=2*Math.sin(Math.PI*frequency*dt)*spacing/(c*dt);
  let count=0;
  for (let i=0;i<nx;i++) for (let j=0;j<ny;j++) {
    const x=2*Math.sin((tau*i+bloch[0])/(2*nx)), y=2*Math.sin((tau*j+bloch[1])/(2*ny));
    if (x*x+y*y < (1-64*Number.EPSILON)*p*p) count++;
  }
  return count;
}

function calibrated({left,right,empty,reverse,settings,polarisation,faces,planes,dt}) {
  const {frequency,channels}=left;
  const co=channels.findIndex(x=>specular(x)&&x.polarisation===polarisation);
  if (co<0) throw new RangeError("Fundamental port is evanescent or at cutoff");
  const input=channels[co], ref=empty.channels[co];
  const reference=abs(ref.front.forward);
  if (!positive(reference) || !positive(abs(ref.back.forward)) ||
      abs(input.front.forward)<reference*1e-9) throw new RangeError("Dark port reference");
  const S=scattering(left,right,co), B=scattering(empty,reverse,co);
  const dl=(faces[0]-planes[0])*settings.spacing, dr=(planes[1]-faces[1])*settings.spacing;
  const thickness=(faces[1]-faces[0])*settings.spacing, k=input.kz;
  const result=channels.map(({order,polarisation,kz,flux},j)=>{
    const weight=Math.sqrt(flux/input.flux);
    function outgoing(destination,launch) {
      const distance=destination==="L" ? dl : dr;
      const travel=launch===0 ? dl : dr;
      const v=S[j][destination][launch], background=B[j][destination][launch];
      if (co===j && (destination==="L")!==(launch===0))
        return mul(div(v,background),cis(-k*thickness));
      return scale(mul(sub(v,background),cis(k*travel+kz*distance)),weight);
    }
    const r=outgoing("L",0), t=outgoing("R",0);
    const out={order,polarisation,kz,r,t,R:abs2(r),T:abs2(t)};
    if (right) Object.assign(out,{tBack:outgoing("L",1),rBack:outgoing("R",1)});
    return out;
  });
  const R=result.reduce((total,a)=>total+a.R,0), T=result.reduce((total,a)=>total+a.T,0);
  const {r:s11,t:s21,rBack:s22,tBack:s12}=result[co];
  const all=openOrders(settings,frequency,dt);
  const output={frequency,s11,s21,R,T,A:1-R-T,channels:result,reference,
    openOrders:all,missingOpen:all-result.length/2,
    converted:result.reduce((sum,a,j)=>sum+(j===co ? 0 : a.R+a.T),0),
    counter:abs(input.back.backward)/abs(input.front.forward),
    referenceReflection:abs(B[co].L[0]),
    referenceError:abs(sub(B[co].R[0],cis(-k*(dl+thickness+dr))))};
  if (right) Object.assign(output,{s22,s12,asymmetry:abs(sub(s11,s22)),reciprocity:abs(sub(s21,s12)),
    reverseConverted:result.reduce((sum,a,j)=>sum+(j===co ? 0 : openPower(a.tBack,a.rBack)),0)});
  if (!Number.isFinite(R+T+(output.reverseConverted??0)+(right?openPower(s12,s22):0)))
    throw new RangeError("Scattering outside numeric range");
  return output;
}

// A wave split against vacuum admittance is meaningful only if neither
// source nor observation plane is inside a dielectric, pole mask or PEC.
function checkExterior(settings,planes) {
  const {shape:[nx,ny,nz],eps=1,mu=1,pec,electric=[],magnetic=[]}=settings;
  const area=nx*ny, size=area*nz;
  function check(values,expected) {
    if (typeof values==="number") {
      if (values!==expected) throw new RangeError("The exterior must be vacuum");
      return;
    }
    for (let a=0;a<3;a++) {
      const start=a*size, hi=start+size;
      for (let i=start;i<start+area*(planes[0]+1);i++)
        if (values[i]!==expected) throw new RangeError("Left port exterior must be vacuum");
      for (let i=start+area*(planes[1]-1);i<hi;i++)
        if (values[i]!==expected) throw new RangeError("Right port exterior must be vacuum");
    }
  }
  check(eps,1);
  check(mu,1);
  if (pec) check(pec,0);
  for (const pole of [...electric,...magnetic]) {
    if (pole.strength) check(pole.mask??1,0);
  }
}

/** Calibrated broadband unit-cell experiment, SI. Front/back, source
 * and face locations are measured in cells along +z. */
export function runCell({volume,frequencies,faces=volume.faces,planes,steps,
  polarisation="x",both=false,orders=[[0,0]],pulse={},taper=.2,create=createVolume}) {
  const {shape,spacing,bloch=[0,0,0],pml=8}=volume;
  grid(shape,spacing,bloch);
  const [nx,ny,nz]=shape;
  if (!["TE","TM","x","y"].includes(polarisation) || typeof both!=="boolean" ||
      ((bloch[0]||bloch[1]) && ["x","y"].includes(polarisation)))
    throw new RangeError("Use TE or TM for oblique incidence, x or y also work at normal incidence");
  if (!pair(faces) || faces[0]>=faces[1] || faces[0]<pml+6 || faces[1]>nz-pml-6)
    throw new RangeError("Leave six or more vacuum cells between each face and the CPML");
  const source=[pml+2,nz-pml-2];
  planes??=[Math.floor((source[0]+faces[0])/2),Math.ceil((source[1]+faces[1])/2)];
  if (!pair(planes) || !planes.every(Number.isInteger) || !(source[0]<planes[0] && planes[0]<faces[0] &&
      faces[1]<planes[1] && planes[1]<source[1])) throw new RangeError("Ports must lie between the sources and faces");
  if (["initialE","initialEi","initialH","initialHi"].some(k=>volume[k]!==undefined))
    throw new RangeError("Start the calibrated runs at rest");
  const settings={...volume,bloch,pml,boundary:["periodic","periodic","cpml"]};
  const first=create(settings), {dt,courant}=first;
  checkExterior(settings,planes);
  const vacuum={...settings,courant,eps:1,mu:1,pec:undefined,electric:[],magnetic:[]};
  const config={shape,spacing,bloch,dt,planes,frequencies,orders};
  const firstMonitor=monitor(config);
  let low=Infinity,high=0;
  for (const f of frequencies) {
    const mode=channel({...config,frequency:f});
    if (!mode.open) throw new RangeError("Fundamental port is evanescent or at cutoff");
    low=Math.min(low,f);
    high=Math.max(high,f);
  }
  const {frequency=(low+high)/2,width=Math.min(.6/frequency,.45/(high-low)),centre=8*width}=pulse;
  if (!positive(frequency) || !positive(width) || !positive(centre) || frequency*dt>=.5)
    throw new RangeError("Expected a resolved positive pulse frequency, width and centre");
  if (!Number.isFinite(taper) || taper<0 || taper>=1) throw new RangeError("Use a taper fraction in [0,1)");
  steps??=Math.ceil((centre+7*width+4*nz*spacing/c)/((1-taper)*dt));
  if (!Number.isSafeInteger(steps) || steps<1 || steps*dt*(1-taper)<centre+3*width)
    throw new RangeError("Take enough steps to include the pulse");
  const pol=coName(polarisation), axis=lateral(shape,bloch,[0,0])[pol];
  const w=weights(shape,bloch,[0,0]), area=nx*ny, n=area*nz;
  function run(v,side,m=monitor(config)) {
    if (v.dt!==dt) throw new RangeError("The vacuum reference and sample need identical time steps");
    for (let j=0;j<steps;j++) {
      v.step();
      const t=(j+1)*dt-centre, a=t/width, angle=tau*frequency*t;
      // Differentiate a Gaussian-windowed sine to suppress DC.
      const drive=Math.exp(-.5*a*a)*(Math.cos(angle)-a*Math.sin(angle)/(tau*frequency*width));
      if (Math.abs(a)<9) for (let b=0;b<2;b++) {
        const factor=axis[b]*drive, start=source[side]*area+b*n;
        if (factor===0) continue;
        for (let i=0;i<area;i++) {
          v.e[start+i]+=factor*w[4*i+2*b];
          if (v.ei) v.ei[start+i]-=factor*w[4*i+2*b+1];
        }
      }
      const tail=(steps-1-j)/steps;
      const fall=tail<taper ? .5-.5*Math.cos(Math.PI*tail/taper) : 1;
      m.sample(v,fall*fall*fall*(10+fall*(6*fall-15)));
    }
    return m.result();
  }
  const left=run(first,0,firstMonitor), empty=run(create(vacuum),0);
  const right=both ? run(create(settings),1) : null;
  const reverse=both ? run(create(vacuum),1) : null;
  const samples=left.map((bin,i)=>calibrated({left:bin,right:right?.[i],empty:empty[i],reverse:reverse?.[i],
    settings,polarisation:pol,faces,planes,dt}));
  const peak=samples.reduce((s,a)=>Math.max(s,a.reference),0);
  for (const a of samples) a.relativeReference=a.reference/peak;
  return {samples,dt,steps,planes,faces,source,bloch,polarisation:pol,thickness:(faces[1]-faces[0])*spacing,
    pulse:{frequency,width,centre},taper};
}

/** Apply the symmetric vacuum slab inverse per bin. Unresolved or
 * incompatible measurements remain explicit, without clipping S. */
export function retrieve(run,{branch,indexHint,tolerance=1e-3}={}) {
  if (!Number.isFinite(tolerance) || tolerance<0) throw new RangeError("Use nonnegative tolerance");
  return run.samples.map(({frequency,s11,s21,asymmetry,reciprocity,converted,reverseConverted,openOrders})=>{
    try {
      if (run.bloch[0] || run.bloch[1] || openOrders!==1)
        throw new RangeError("Retrieval needs normal incidence and only the fundamental open order");
      if (Math.max(asymmetry??0,reciprocity??0,Math.sqrt(converted),Math.sqrt(reverseConverted??0))>tolerance)
        throw new RangeError("Conversion, asymmetry or nonreciprocity exceeds the retrieval tolerance");
      const result=slabIndex({frequency,reflection:s11,transmission:s21,thickness:run.thickness,branch,indexHint});
      return {frequency,ok:true,...result};
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      return {frequency,ok:false,error:error.message};
    }
  });
}
