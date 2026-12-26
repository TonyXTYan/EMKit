import {themes, PAGE_FONTS, SANS} from './kit/style.js';

// Far-field patterns. Angles are measured from broadside (+y) towards +x,
// elevation from the xy plane, and the dipoles are parallel to z.
// Frequencies are in GHz, distances in free-space wavelengths.
const pi = Math.PI, tau = 2*pi, rad = pi/180;
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
export const defaults = {
  type: 'array', elements: 6, spacing: 0.5, steering: 50, frequency: 2.4, backed: false
};

function arrayFactor(n, offset) {
  // Reduce modulo 1 before using the sine quotient at grating lobes.
  const x = pi * (offset - Math.round(offset));
  if (Math.abs(x) < 1e-10) return 1;
  return (Math.sin(n*x) / (n*Math.sin(x))) ** 2;
}

function element(type, z) {
  const sin2 = Math.max(0, (1-z)*(1+z));
  if (type !== 'dipole') return sin2;
  // Half-wave dipole. This form also behaves well near the removable poles.
  return sin2 ? Math.sin((1-Math.abs(z))*pi/2) ** 2 / sin2 : 0;
}

// x and y here are components of the unit observation direction. Each
// source contributes its feed phase plus the far-field path advance.
// The reference power assumes that all active feeds add in phase.
function planarFactor(sources, x, y) {
  if (!sources?.length) return 0;
  let re=0, im=0, total=0;
  for (let k=0;k<sources.length;k++) {
    const source=sources[k];
    if (!source.amp) continue;
    const phase=tau*(source.x*x+source.y*y)+rad*source.phase;
    re+=source.amp*Math.cos(phase);
    im+=source.amp*Math.sin(phase);
    total+=source.amp;
  }
  if (!total) return 0;
  const p=(re/total)**2+(im/total)**2;
  // Discard round-off at exact destructive interference.
  return p<1e-28 ? 0 : Math.min(1,p);
}

export function power(state, azimuthDeg, elevationDeg = 0) {
  const elevation = elevationDeg*rad;
  const p = element(state.type, Math.sin(elevation));
  if (state.type !== 'array' && state.type !== 'custom') return p;
  const az = azimuthDeg*rad;
  const y = Math.cos(az)*Math.cos(elevation);
  if (state.backed && y < -1e-14) return 0;
  const x = Math.cos(elevation)*Math.sin(az);
  if (state.type === 'custom') return p*planarFactor(state.sources,x,y);
  return p * arrayFactor(state.elements, state.spacing*(x-Math.sin(rad*state.steering)));
}

// Search the horizontal cut in quarter-degree steps. Refine every local
// maximum so a narrower beam can still win over a similar broad peak.
function horizontalPeak(state) {
  const limit=state.backed ? 90 : 180, step=.25;
  const n=2*limit/step, cut=new Float64Array(n+1);
  let high=0, low=1;
  for (let i=0;i<=n;i++) {
    const p=cut[i]=power(state,i*step-limit);
    high=Math.max(high,p);low=Math.min(low,p);
  }
  if (high-low<=1e-12*high) return {peakAzimuth:null,peakPower:high};
  let peakAzimuth=-limit, peakPower=cut[0];
  function consider(a) {
    const p=power(state,a);
    // For equal-height lobes choose the one nearest broadside.
    const tolerance=1e-12*high;
    if (p>peakPower+tolerance || (Math.abs(p-peakPower)<=tolerance && Math.abs(a)<Math.abs(peakAzimuth))) {
      peakPower=p;
      peakAzimuth=a;
    }
  }
  for (let i=0;i<=n;i++) {
    if ((i>0 && cut[i]<cut[i-1]) || (i<n && cut[i]<=cut[i+1])) continue;
    const centre=i*step-limit;
    let a=Math.max(-limit,centre-step), b=Math.min(limit,centre+step);
    for (let j=0;j<36;j++) {
      const u=(2*a+b)/3,v=(a+2*b)/3;
      if (power(state,u)<power(state,v)) a=u;
      else b=v;
    }
    const best=(a+b)/2;
    consider(cut[i]>=power(state,best)-1e-14*high ? centre : best);
  }
  return {peakAzimuth,peakPower};
}

// The azimuthal -3.0103 dB crossings on each side of the selected peak.
// Follow the connected lobe across endfire, unless the backing truncates it.
function halfWidth(state, sign) {
  const step = Math.min(.25, 8/(state.spacing*state.elements));
  for (let a=step; a<=360; a+=step) {
    const azimuth = state.steering + sign*a;
    if (power(state, azimuth) >= .5) continue;
    let lo = a-step, hi = a;
    for (let i=0; i<32; i++) {
      const mid = (lo+hi)/2;
      if (power(state, state.steering + sign*mid) < .5) hi=mid;
      else lo=mid;
    }
    if (state.backed && Math.abs(state.steering + sign*hi) > 90+1e-8) return null;
    if (power(state, state.steering + sign*hi) < .49) return null;
    return (lo+hi)/2;
  }
  return null;
}

// Exact mean of power for an unbacked array. At fixed x direction
// cosine u, the circumferential mean of 1-z² is (1+u²)/2. Integrate
// each pair term (1+u²)cos(a u)/4 over [-1,1] to get its contribution.
function arrayMean(n, d, phase) {
  let sum = n*2/3;
  for (let k=1; k<n; k++) {
    const a = tau*d*k;
    const pair = Math.abs(a) < .01
      ? 2/3 - 2*a*a/15 + a**4/140
      : (Math.sin(a)*(1-1/(a*a)) + Math.cos(a)/a)/a;
    sum += 2*(n-k)*Math.cos(k*phase)*pair;
  }
  return sum/(n*n);
}
function dipoleMean() {
  // Simpson integral for z in [0,1] by axial and mirror symmetry.
  const n=256;
  let sum=1;
  for (let i=1; i<n; i++) sum += (i%2 ? 4 : 2)*element('dipole', i/n);
  return sum/(3*n);
}
const halfWaveMean = dipoleMean();

export function metrics(state) {
  if (state.type==='custom') return horizontalPeak(state);
  let phase=0, beamwidth=null, mean;
  if (state.type === 'array') {
    phase = -360*state.spacing*Math.sin(state.steering*rad);
    const left = halfWidth(state,-1), right = halfWidth(state,1);
    if (left !== null && right !== null) beamwidth = left+right;
    mean = arrayMean(state.elements,state.spacing,phase*rad)*(state.backed ? .5 : 1);
  } else {
    mean = state.type === 'dipole' ? halfWaveMean : 2/3;
  }
  return {directivity: -10*Math.log10(mean), beamwidth, phase: phase || 0};
}

const dbRadius = (p) => p < .001 ? 0 : 1+Math.log10(p)/3;
const colours = [[35,59,195],[0,139,255],[0,230,237],[156,246,83],[255,219,72],[255,138,43],[255,69,57]];
const palette = Array.from({length:1025},(_,j)=>{
  const x = j*(colours.length-1)/1024;
  const i = Math.min(colours.length-2, Math.floor(x)), f=x-i;
  return colours[i].map((c,k) => c+(colours[i+1][k]-c)*f);
});

// For arbitrary source positions neither direction cosine can be factored
// out. Sample an angular grid, reflecting across z=0 because all sources
// lie in the xy plane and have the same vertical polarisation.
function planarSurface(state,fast) {
  const sources=state.sources?.filter(s=>s.amp>0) || [];
  if (!sources.length) return {message:'No active elements'};
  let aperture=0;
  for (const a of sources) for (const b of sources) {
    aperture=Math.max(aperture, Math.hypot(a.x-b.x,a.y-b.y));
  }
  const divisions=fast ? 2 : clamp(Math.ceil(aperture*.65),4,7);
  const n=48*divisions, m=state.backed?n:2*n, row=m+1;
  const xyz=new Float32Array((n+1)*row*3), rgb=new Float32Array(xyz.length);
  const widths=new Float32Array(n+1);
  let high=0;
  for (let i=0;i<=n/2;i++) {
    const a=pi*(i/n-.5), r=Math.cos(a), z=Math.sin(a);
    widths[i]=i/divisions;
    widths[n-i]=(n-i)/divisions;
    for (let j=0;j<=m;j++) {
      const az=pi*(m/2-j)/n;
      const x=r*Math.sin(az), y=r*Math.cos(az);
      const p=r*r*planarFactor(sources,x,y);
      high=Math.max(high,p);
      const l=dbRadius(p), k=3*(i*row+j), mirror=3*((n-i)*row+j);
      xyz[k]=xyz[mirror]=l*x;
      xyz[k+1]=xyz[mirror+1]=l*y;
      xyz[k+2]=l*z;
      xyz[mirror+2]=-l*z;
      const colour=palette[Math.round(l*1024)];
      for (let c=0;c<3;c++) rgb[k+c]=rgb[mirror+c]=colour[c];
    }
  }
  if (high<=.001) return {message:high?'Pattern below −30 dB':'Fields cancel'};
  return finishSurface(xyz,rgb,widths,m,state.backed,1/divisions);
}

// Parameterise around the x axis for a linear array. Each ring has constant
// array factor, keeping deep, narrow nulls aligned with the mesh.
function makeSurface(state,fast=false) {
  if (state.type==='custom') return planarSurface(state,fast);
  const array = state.type === 'array';
  const half = array && state.backed;
  const length = array ? state.elements * state.spacing : 0;
  const centre = array ? Math.sin(state.steering*rad) : 0;
  const magnitude = a => array
    ? arrayFactor(state.elements, state.spacing*(Math.sin(a)-centre))
    : element(state.type,Math.sin(a));
  // Resample by the arc length of the equatorial cut. The wire spacing
  // remains legible as an increasing aperture compresses the lobes.
  const n = Math.ceil(Math.max(1024, length*128));
  const rings=[];
  let lastR=0, lastA=-pi/2, distance=0, next=0;
  for (let i=0;i<=n;i++) {
    const a=pi*(i/n-.5), r=dbRadius(magnitude(a));
    const ds=i ? Math.hypot(r-lastR, (a-lastA)*(r+lastR)/2) : 0;
    while (next<=distance+ds) {
      const f=ds ? (next-distance)/ds : 0;
      rings.push([lastA+f*(a-lastA), next]);
      next+=fast ? .044 : .022;
    }
    // Include the first point in each clipped null.
    if (r===0 && lastR>0) rings.push([a, distance+ds]);
    distance+=ds;
    lastA=a;
    lastR=r;
  }
  rings.push([pi/2, distance]);
  const m=(half ? 80 : 160)/(fast ? 2 : 1), row=m+1;
  const xyz = new Float32Array(rings.length*row*3);
  const rgb = new Float32Array(xyz.length);
  const widths = new Float32Array(rings.length);
  for (let i=0; i<rings.length; i++) {
    const [a, arc]=rings[i], x=Math.sin(a), r=Math.cos(a), p=magnitude(a);
    widths[i] = arc/.044;
    for (let j=0;j<=m;j++) {
      const b=(half ? pi : tau)*(j/m-.5);
      const y=r*Math.cos(b), z=r*Math.sin(b);
      const l=dbRadius(array ? p*element(state.type,z) : p), k=3*(i*row+j);
      xyz[k]=l*(array ? x : -z);
      xyz[k+1]=l*y;
      xyz[k+2]=l*(array ? z : x);
      const colour=palette[Math.round(l*1024)];
      rgb[k]=colour[0];rgb[k+1]=colour[1];rgb[k+2]=colour[2];
    }
  }
  return finishSurface(xyz,rgb,widths,m,half,fast?1:.5);
}

function finishSurface(xyz,rgb,widths,m,half,wireStep) {
  const normals=new Float32Array(xyz.length), row=m+1;
  for (let i=0; i<widths.length; i++) {
    for (let j=0; j<=m; j++) {
      const k=3*(i*row+j);
      const a=i===0 ? k : k-3*row, b=i===widths.length-1 ? k : k+3*row;
      const c=j===0 ? (half ? k : k+3*(m-1)) : k-3;
      const d=j===m ? (half ? k : k-3*(m-1)) : k+3;
      const ax=xyz[d]-xyz[c], ay=xyz[d+1]-xyz[c+1], az=xyz[d+2]-xyz[c+2];
      const bx=xyz[b]-xyz[a], by=xyz[b+1]-xyz[a+1], bz=xyz[b+2]-xyz[a+2];
      const nx=ay*bz-az*by, ny=az*bx-ax*bz, nz=ax*by-ay*bx;
      const l=Math.sqrt(nx*nx+ny*ny+nz*nz) || 1;
      normals[k]=nx/l;
      normals[k+1]=ny/l;
      normals[k+2]=nz/l;
    }
  }
  return {xyz, rgb, normals, widths, row, wireStep, vertices: new Float32Array(xyz.length/3*8)};
}

// A small software depth buffer keeps the same surface in browsers with
// and without GPU acceleration. Drawn only when the view or pattern changes.
function triangle(v,a,b,c,buffer) {
  const ax=v[a], ay=v[a+1], bx=v[b]-ax, by=v[b+1]-ay, cx=v[c]-ax, cy=v[c+1]-ay;
  const det=bx*cy-by*cx;
  if (Math.abs(det)<.0001) return;
  const {width,height,depth,pixels,density}=buffer;
  const x0=Math.max(0,Math.ceil(ax+Math.min(0,bx,cx)));
  const x1=Math.min(width-1,Math.floor(ax+Math.max(0,bx,cx)));
  const y0=Math.max(0,Math.ceil(ay+Math.min(0,by,cy)));
  const y1=Math.min(height-1,Math.floor(ay+Math.max(0,by,cy)));
  if (x0>x1 || y0>y1) return;
  const sx=cy/det, sy=-cx/det, tx=-by/det, ty=bx/det;
  const du=v[b+6]-v[a+6], eu=v[c+6]-v[a+6];
  const dv=v[b+7]-v[a+7], ev=v[c+7]-v[a+7];
  const ux=du*sx+eu*tx, uy=du*sy+eu*ty, vx=dv*sx+ev*tx, vy=dv*sy+ev*ty;
  const us=1/(Math.sqrt(ux*ux+uy*uy)+.00001);
  const vs=1/(Math.sqrt(vx*vx+vy*vy)+.00001);
  const line = density*.68;
  const ud = .52*Math.min(1,us/(density*3));
  const vd = .52*Math.min(1,vs/(density*3));
  for (let y=y0; y<=y1; y++) {
    let s=(x0-ax)*sx+(y-ay)*sy, t=(x0-ax)*tx+(y-ay)*ty;
    let k=y*width+x0;
    for (let x=x0; x<=x1; x++,k++,s+=sx,t+=tx) {
      if (s<-.0001 || t<-.0001 || s+t>1.0001) continue;
      const f=1-s-t;
      const z=f*v[a+2]+s*v[b+2]+t*v[c+2];
      if (z<=depth[k]) continue;
      depth[k]=z;
      const u=v[a+6]+s*du+t*eu, w=v[a+7]+s*dv+t*ev;
      const lu=Math.max(0, 1-Math.abs(u-Math.round(u))*us/line);
      const lv=Math.max(0, 1-Math.abs(w-Math.round(w))*vs/line);
      const shade=1-Math.max(lu*ud,lv*vd);
      pixels[k*4]=(f*v[a+3]+s*v[b+3]+t*v[c+3])*shade;
      pixels[k*4+1]=(f*v[a+4]+s*v[b+4]+t*v[c+4])*shade;
      pixels[k*4+2]=(f*v[a+5]+s*v[b+5]+t*v[c+5])*shade;
      pixels[k*4+3]=255;
    }
  }
}

function camera(az,el) {
  const sa=Math.sin(az),ca=Math.cos(az),se=Math.sin(el),ce=Math.cos(el);
  return {
    right: [ca, sa, 0], up: [-sa*se, ca*se, ce], front: [sa*ce, -ca*ce, se],
  };
}
function raster(surface,buf,cam,cx,cy,scale,wire) {
  const {xyz:p,rgb,normals:n,vertices:v,row,widths}=surface;
  const {right:R,up:U,front:F}=cam;
  buf.pixels.fill(0);
  buf.depth.fill(-2);
  let i=0,j=0;
  for (let k=0,b=0;k<p.length;k+=3,b+=8) {
    const x=p[k], y=p[k+1], z=p[k+2];
    v[b]   = cx+scale*(R[0]*x+R[1]*y);
    v[b+1] = cy-scale*(U[0]*x+U[1]*y+U[2]*z);
    v[b+2] = F[0]*x+F[1]*y+F[2]*z;
    const nx=R[0]*n[k]+R[1]*n[k+1];
    const ny=U[0]*n[k]+U[1]*n[k+1]+U[2]*n[k+2];
    const nz=F[0]*n[k]+F[1]*n[k+1]+F[2]*n[k+2];
    const light=Math.max(0,-.38*nx+.57*ny+.727*nz);
    const rim=(1-Math.abs(nz))**3;
    const shade=.72+.36*light+.085*rim;
    const shine=23*light**14+29*rim;
    v[b+3]=rgb[k]*shade+shine;
    v[b+4]=rgb[k+1]*shade+shine;
    v[b+5]=rgb[k+2]*shade+shine;
    v[b+6]=wire ? widths[i] : .5;
    v[b+7]=wire ? j*surface.wireStep : .5;
    if (i>0 && j>0) {
      const a=b-row*8;
      triangle(v, a-8, a, b, buf);
      triangle(v, a-8, b, b-8, buf);
    }
    if (++j===row) { i++; j=0; }
  }
  buf.ctx.putImageData(buf.image,0,0);
}

function makeBuffer(width,height,density) {
  const layer=document.createElement('canvas');
  layer.width=width; layer.height=height;
  const ctx=layer.getContext('2d'), image=ctx.createImageData(width,height);
  return {layer,ctx,width,height,image,pixels:image.data,depth:new Float32Array(width*height),density};
}

const font='12px ' + PAGE_FONTS.mono;
function drawGrid(ctx,cam,cx,cy,w,h,r,theme) {
  const {right:R,up:U} = cam;
  const point=(x,y) => [cx+r*(R[0]*x+R[1]*y), cy-r*(U[0]*x+U[1]*y)];
  const fade=ctx.createRadialGradient(cx,cy,0,cx,cy,w*.65);
  fade.addColorStop(0,theme.veil(.25));
  fade.addColorStop(.5,theme.veil(.14));
  fade.addColorStop(1,theme.veil(0));
  if (Math.abs(cam.front[2])>.035) {
    ctx.beginPath();
    for (let i=-40; i<=40; i++) {
      const m=i*.15;
      ctx.moveTo(...point(m,-6)); ctx.lineTo(...point(m,6));
      ctx.moveTo(...point(-6,m)); ctx.lineTo(...point(6,m));
    }
    ctx.lineWidth=.76;
    ctx.strokeStyle=fade;
    ctx.globalAlpha=Math.min(1,Math.abs(cam.front[2])*3);
    ctx.stroke();
    ctx.globalAlpha=1;
  }
  ctx.setLineDash([4,5]);
  ctx.font=font;
  ctx.textBaseline='middle';
  ctx.textAlign='center';
  for (let i=0;i<3;i++) {
    const ax=R[i],ay=-U[i], len=Math.hypot(ax,ay);
    if (len<.12) continue;
    const dx=ax/len,dy=ay/len;
    const avail=Math.min((Math.min(cx,w-cx)-30)/Math.abs(dx),((dy<0?cy:h-cy)-20)/Math.abs(dy));
    const l=Math.min(avail,r*1.27);
    ctx.beginPath();
    const neg=Math.min(l, (Math.min(cx,w-cx)-22)/Math.abs(dx), ((dy<0?h-cy:cy)-20)/Math.abs(dy));
    ctx.moveTo(cx-dx*neg,cy-dy*neg); ctx.lineTo(cx+dx*(l-14),cy+dy*(l-14));
    ctx.strokeStyle=theme.soft;
    ctx.lineWidth=.95;ctx.stroke();
    ctx.fillStyle=theme.text;
    ctx.fillText('XYZ'[i],cx+dx*l,cy+dy*l);
  }
  ctx.setLineDash([]);
}

function hint(ctx,message,x,y,theme) {
  ctx.save();
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='14px ' + SANS;
  const width=ctx.measureText(message).width+24;
  ctx.fillStyle=theme.well;
  ctx.fillRect(x-width/2,y-17,width,34);
  ctx.fillStyle=theme.ink;
  ctx.fillText(message,x,y);
  ctx.restore();
}

function drawPolar(ctx,state,w,h,theme) {
  const cx=w/2, cy=h/2;
  const r=Math.min(w/2-48,h/2-40);
  if (r<10) return;
  ctx.save();
  ctx.translate(cx,cy);
  ctx.strokeStyle=theme.line;
  ctx.lineWidth=1;
  ctx.font=font;
  ctx.textBaseline='middle';
  ctx.textAlign='center';
  ctx.fillStyle=theme.soft;
  for (let i=0;i<12;i++) {
    const d=i*30, x=Math.sin(d*rad),y=-Math.cos(d*rad);
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.lineTo(x*r,y*r);
    ctx.stroke();
    ctx.fillText((d>180 ? d-360 : d)+'°',x*(r+25),y*(r+20));
  }
  for (let i=1;i<=6;i++) {
    ctx.beginPath();
    ctx.arc(0,0,r*i/6,0,tau);
    ctx.stroke();
  }
  const fill=ctx.createRadialGradient(0,0,0,0,0,r);
  for (let i=0;i<colours.length;i++) fill.addColorStop(i/6,'rgb('+colours[i]+')');
  ctx.beginPath();
  let high=0;
  for (let i=0;i<=2160;i++) {
    const theta = i/6;
    const p=power(state,theta), l=r*dbRadius(p);
    high=Math.max(high,p);
    ctx.lineTo(l*Math.sin(theta*rad),-l*Math.cos(theta*rad));
  }
  ctx.closePath();
  ctx.fillStyle=fill;ctx.globalAlpha=.25;ctx.fill();ctx.globalAlpha=1;
  // Preserve the dB scale and give the bright yellow band an edge on paper.
  if (theme.light) {
    ctx.strokeStyle=theme.veil(.63); ctx.lineWidth=4; ctx.stroke();
  }
  ctx.strokeStyle=fill; ctx.lineWidth=2.4;ctx.stroke();
  ctx.font=font;
  ctx.fillStyle=theme.ink;
  ctx.strokeStyle=theme.paper;
  ctx.lineWidth=3;
  for (let i=2;i<=6;i+=2) {
    const text='−'+(30-5*i)+' dB';
    const angle=-75*rad;
    const x=r*i/6*Math.sin(angle), y=-r*i/6*Math.cos(angle);
    ctx.strokeText(i===6?'0 dB':text,x,y);
    ctx.fillText(i===6?'0 dB':text,x,y);
  }
  ctx.restore();
  if (state.type==='custom' && high<=.001) {
    const message=!state.sources?.some(s=>s.amp) ? 'No active elements'
      : high ? 'Pattern below −30 dB' : 'No horizontal signal';
    hint(ctx,message,cx,cy+r*.34,theme);
  }
}

export function createAntenna(canvas) {
  const ctx=canvas.getContext('2d');
  const home={az:-31*rad,el:43*rad,zoom:1};
  let view={...home}, state=defaults, mode='3d', theme=themes.dark;
  let key, frame=0, qualityTimer=0, lastUpdate=-Infinity;
  const meshes=[], buffers=[];
  function paint(active=false) {
    const {width:w,height:h}=canvas.getBoundingClientRect();
    if (!w || !h) return;
    const dpr=Math.min(2.25,window.devicePixelRatio||1,Math.sqrt(6000000/(w*h)));
    const W=Math.round(w*dpr), H=Math.round(h*dpr);
    if (canvas.width!==W || canvas.height!==H) {
      canvas.width=W;canvas.height=H;
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle=theme.paper;
    ctx.fillRect(0,0,w,h);
    if (mode==='polar') { drawPolar(ctx,state,w,h,theme); return; }
    const signature=state.type==='custom' ? JSON.stringify([state.backed,state.sources])
      : [state.type,state.elements,state.spacing,state.steering,state.backed].join('/');
    if (key!==signature) {
      meshes.length=0;
      key=signature;
    }
    const slot=active ? 1 : 0;
    const surface=meshes[slot] ??= makeSurface(state,active);
    const cam=camera(view.az,view.el);
    if (surface.message) {
      drawGrid(ctx,cam,w/2,h/2,w,h,h*.5,theme);
      hint(ctx,surface.message,w/2,h/2,theme);
      return;
    }
    const {xyz:p}=surface;
    let low=0,high=0,left=0,right=0;
    for (let k=0;k<p.length;k+=9) {
      const x=p[k]*cam.right[0]+p[k+1]*cam.right[1];
      const y=p[k]*cam.up[0]+p[k+1]*cam.up[1]+p[k+2]*cam.up[2];
      low=Math.min(low,y);high=Math.max(high,y);
      left=Math.min(left,x);right=Math.max(right,x);
    }
    const margin=w>620?16:20;
    const fit=Math.min(.58*h,.88*h/(high-low),.88*(w-2*margin)/(right-left));
    const cx=w/2+margin-fit*(right+left)/2;
    const cy=h/2+fit*(high+low)/2;
    const scale=fit*view.zoom;
    drawGrid(ctx,cam,cx,cy,w,h,scale,theme);
    const density=Math.min(active?1:Math.max(1.8,dpr), Math.sqrt(2400000/(w*h)));
    const bw=Math.round(w*density),bh=Math.round(h*density);
    let buffer=buffers[slot];
    if (!buffer || buffer.width!==bw || buffer.height!==bh) {
      buffer=buffers[slot]=makeBuffer(bw,bh,density);
    }
    raster(surface,buffer,cam,cx*density,cy*density,scale*density,state.wire!==false);
    ctx.drawImage(buffer.layer,0,0,w,h);
  }
  function redraw() {
    if (frame || mode!=='3d') return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      paint(true);
      clearTimeout(qualityTimer);
      qualityTimer=setTimeout(()=>paint(),120);
    });
  }
  function draw(next,nextMode='3d',style=themes.dark) {
    state=next;
    mode=nextMode;
    const restyle=theme!==style;
    theme=style;
    canvas.style.touchAction=mode==='3d' ? 'none' : 'auto';
    canvas.style.cursor=mode==='3d' ? 'grab' : 'default';
    const now=performance.now();
    if (!restyle && now-lastUpdate<160 && mode==='3d') redraw();
    else paint();
    lastUpdate=now;
  }
  function zoom(factor) {
    view.zoom=clamp(view.zoom*factor,.42,2.85);
    redraw();
  }
  function rotate(deltaRadians) {
    view.az+=deltaRadians;
    redraw();
  }
  function reset() {
    view={...home};
    redraw();
  }
  const pointers=new Map();
  const separation=()=>{
    const [a,b]=pointers.values();
    return Math.hypot(a.x-b.x,a.y-b.y);
  };
  canvas.addEventListener('pointerdown',e=>{
    if (mode!=='3d' || e.button!==0 || pointers.size>1) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    canvas.style.cursor='grabbing';
  });
  canvas.addEventListener('pointermove',e=>{
    if (!pointers.has(e.pointerId)) return;
    const p=pointers.get(e.pointerId);
    const prev=pointers.size>1?separation():0;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    p.x=e.clientX;p.y=e.clientY;
    if (pointers.size>1) {
      if (prev>0) zoom(separation()/prev);
      return;
    }
    view.az+=dx*.007;
    view.el=clamp(view.el+dy*.007,-pi*.49,pi*.49);
    redraw();
  });
  canvas.addEventListener('lostpointercapture',e=>{
    pointers.delete(e.pointerId);
    if (!pointers.size && mode==='3d') canvas.style.cursor='grab';
  });
  canvas.addEventListener('wheel',e=>{
    if (mode!=='3d') return;
    e.preventDefault();
    const d=e.deltaY*(e.deltaMode===1?14:1);
    zoom(Math.exp(-.0015*d));
  },{passive:false});
  return {draw,reset,zoom,rotate};
}
