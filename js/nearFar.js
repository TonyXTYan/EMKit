// Closed-surface near-to-far transform, vacuum, peak exp(+iωt) phasors.
// Surface arrays contain area-weighted J = n × (Z₀H) and M = −n × E.
// Each vector uses interleaved complex x,y,z components. See docs/nearFar.md.
const tau=2*Math.PI, c=299792458;
export const Z0=1/(c*8.8541878128e-12);
const positive=x=>Number.isFinite(x) && x>0;
const triple=x=>Array.isArray(x) && x.length===3 && Array.from(x).every(Number.isFinite);
const sizes=x=>triple(x) && x.every(v=>Number.isSafeInteger(v)&&v>0);
const pair=z=>Array.isArray(z) && z.length===2 && Number.isFinite(z[0]) && Number.isFinite(z[1]);

// Midpoints of all six faces, each rectangular tile counted once.
// r is the physical centre and b the lower corner in local cell indices.
function faces(lower,upper,counts,visit) {
  if (!triple(lower) || !triple(upper) || !sizes(counts) || !lower.every((x,j)=>x<upper[j]))
    throw new RangeError("Use an ordered box with positive integer subdivisions");
  const h=counts.map((n,j)=>(upper[j]-lower[j])/n);
  const [x,y,z]=counts;
  const size=2*(x*y+y*z+z*x);
  if (!Number.isSafeInteger(size) || size>2**22) throw new RangeError("Surface too large");
  const positions=new Float64Array(3*size);
  let id=0;
  for (let d=0;d<3;d++) {
    const j=(d+1)%3, k=(d+2)%3;
    const area=h[j]*h[k];
    if (!positive(area)) throw new RangeError("Unresolved surface area");
    for (const sign of [-1,1]) for (let v=0;v<counts[k];v++) for (let u=0;u<counts[j];u++) {
      const r=lower.slice(), b=[0,0,0];
      if (sign>0) {r[d]=upper[d];b[d]=counts[d];}
      b[j]=u; b[k]=v;
      r[j]+=(u+.5)*h[j];
      r[k]+=(v+.5)*h[k];
      positions.set(r,3*id);
      visit(id++,r,b,d,j,k,sign*area);
    }
  }
  return positions;
}

function surface(frequency,positions,J,M) {
  if (!positive(frequency) || !J.every(Number.isFinite) || !M.every(Number.isFinite))
    throw new RangeError("Non-finite equivalent currents or invalid frequency");
  return {frequency,positions,J,M};
}

/** Sample continuum phasors supplied by field(x,y,z) in SI. Return a
 * surface suitable for farField and directivity. Coordinates in metres. */
export function box({frequency,lower,upper,counts,field}) {
  const J=[],M=[];
  const positions=faces(lower,upper,counts,(i,r,b,d,j,k,area)=>{
    const {E,H}=field(...r);
    if (![E,H].every(v=>Array.isArray(v)&&v.length===3&&Array.from(v).every(pair)))
      throw new TypeError("Expected E and H in three finite complex Cartesian components");
    for (let p=0;p<2;p++) {
      J[6*i+2*d+p]=M[6*i+2*d+p]=0;
      J[6*i+2*j+p]=-area*Z0*H[k][p];
      J[6*i+2*k+p]= area*Z0*H[j][p];
      M[6*i+2*j+p]= area*E[k][p];
      M[6*i+2*k+p]=-area*E[j][p];
    }
  });
  return surface(frequency,positions,Float64Array.from(J),Float64Array.from(M));
}

/** Accumulate rectangular or weighted Fourier coefficients from a
 * staggered Yee volume. lower and upper are integer grid coordinates. */
export function monitor({shape,spacing,lower,upper,dt,frequencies}) {
  if (!sizes(shape) || !positive(spacing) || !sizes(lower) || !sizes(upper) ||
      !shape.every((n,j)=>upper[j]<n && lower[j]<upper[j]) || !positive(dt) ||
      !(Array.isArray(frequencies)||frequencies instanceof Float64Array) || !frequencies.length ||
      !Array.from(frequencies).every(f=>positive(f)&&f*dt<.5))
    throw new RangeError("Use an interior box, positive sampling scales and frequencies below Nyquist");
  const [nx,ny,nz]=shape, stride=[1,nx,nx*ny], n=nx*ny*nz;
  const tiles=[];
  const positions=faces(lower.map(x=>x*spacing),upper.map(x=>x*spacing),
    upper.map((x,i)=>x-lower[i]),(i,r,b,d,j,k,area)=>{
      const start=stride.reduce((s,a,l)=>s+a*(b[l]+lower[l]),0);
      // Record both tangential components. An E edge is centred
      // along itself. An H face is centred along the other two axes.
      for (const [p,q,sign] of [[j,k,1],[k,j,-1]]) {
        tiles.push({offset:6*i+2*p,base:start+q*n,edge:stride[p],face:stride[q],
          normal:stride[d],weight:sign*area});
      }
    });
  const bins=Array.from(frequencies,frequency=>({frequency,J:new Float64Array(2*positions.length),
    M:new Float64Array(2*positions.length)}));
  let count=0, total=0, complex;
  function sample({e,h,ei,hi},weight=1) {
    const quadrature=!!(ei||hi);
    if (e?.length!==3*n || h?.length!==3*n ||
        (quadrature && (ei?.length!==3*n || hi?.length!==3*n)) ||
        (count && complex!==quadrature) || !Number.isFinite(weight) || weight<0)
      throw new RangeError("Use matching snapshots and finite nonnegative window weights");
    complex=quadrature;
    for (const bin of bins) {
      const angle=-tau*(bin.frequency*dt)*count;
      bin.c=weight*Math.cos(angle);
      bin.s=weight*Math.sin(angle);
    }
    for (const {offset,base:i,edge:a,face:b,normal:d,weight:w} of tiles) {
      const mr=.5*w*(e[i]+e[i+a]), mi=complex ? .5*w*(ei[i]+ei[i+a]) : 0;
      const jr=-.25*w*(h[i]+h[i+b]+h[i-d]+h[i+b-d]);
      const ji=complex ? -.25*w*(hi[i]+hi[i+b]+hi[i-d]+hi[i+b-d]) : 0;
      for (const bin of bins) {
        bin.M[offset]+=bin.c*mr-bin.s*mi;
        bin.M[offset+1]+=bin.c*mi+bin.s*mr;
        bin.J[offset]+=bin.c*jr-bin.s*ji;
        bin.J[offset+1]+=bin.c*ji+bin.s*jr;
      }
    }
    total+=weight;
    count++;
  }
  function extract(index=0) {
    if (!Number.isInteger(index) || !bins[index] || !positive(total))
      throw new RangeError("Expected a monitored frequency index and nonzero observation window");
    const bin=bins[index], scale=(complex ? 1 : 2)/total;
    const M=bin.M.map(v=>v*scale),J=new Float64Array(M.length);
    // A magnetic snapshot is half a step older than its electric pair.
    const a=Math.PI*bin.frequency*dt, cr=scale*Math.cos(a), ci=scale*Math.sin(a);
    for (let i=0;i<J.length;i+=2) {
      J[i]=cr*bin.J[i]-ci*bin.J[i+1];
      J[i+1]=ci*bin.J[i]+cr*bin.J[i+1];
    }
    return surface(bin.frequency,positions,J,M);
  }
  return {sample,surface:extract};
}

/** Asymptotic E and H coefficients after removing exp(−ikr)/r, and
 * power per steradian. The observation direction is normalised here. */
export function farField({frequency,positions,J,M},direction) {
  if (!triple(direction) || !positive(Math.hypot(...direction)) || !positive(frequency) ||
      !(positions instanceof Float64Array) || !positions.length || positions.length%3 ||
      J?.length!==2*positions.length || M?.length!==J.length)
    throw new RangeError("Use a nonzero direction and a complete Huygens surface");
  const norm=Math.hypot(...direction), u=direction.map(x=>x/norm);
  const k=tau*(frequency/c), j=new Float64Array(6), m=new Float64Array(6);
  for (let i=0;i<positions.length;i+=3) {
    const a=k*(u[0]*positions[i]+u[1]*positions[i+1]+u[2]*positions[i+2]);
    const cr=Math.cos(a), ci=Math.sin(a);
    for (let p=0;p<6;p+=2) {
      const q=2*i+p;
      j[p]+=cr*J[q]-ci*J[q+1];
      j[p+1]+=ci*J[q]+cr*J[q+1];
      m[p]+=cr*M[q]-ci*M[q+1];
      m[p+1]+=ci*M[q]+cr*M[q+1];
    }
  }
  const E=[[0,0],[0,0],[0,0]], H=[[0,0],[0,0],[0,0]];
  let power=0;
  for (let p=0;p<2;p++) {
    const longitudinal=u[0]*j[p]+u[1]*j[p+2]+u[2]*j[p+4];
    for (let a=0;a<3;a++) {
      const b=(a+1)%3, d=(a+2)%3;
      const projection=j[p+2*a]-u[a]*longitudinal-(u[b]*m[p+2*d]-u[d]*m[p+2*b]);
      const value=(p ? 1 : -1)*k/(2*tau)*projection;
      E[a][1-p]=value;
      power+=value*value;
    }
  }
  for (let a=0;a<3;a++) {
    const b=(a+1)%3, d=(a+2)%3;
    for (let p=0;p<2;p++) H[a][p]=(u[b]*E[d][p]-u[d]*E[b][p])/Z0;
  }
  if (!Number.isFinite(power)) throw new RangeError("Unresolved radiation integral");
  return {E,H,intensity:power/(2*Z0)};
}

// Gauss–Legendre nodes and weights on −1 ≤ cos θ ≤ 1.
function legendre(n,i) {
  let x=Math.cos(Math.PI*(i+.75)/(n+.5));
  for (let iter=0;iter<24;iter++) {
    let p=1,q=0;
    for (let j=1;j<=n;j++) {
      const next=((2*j-1)*x*p-(j-1)*q)/j;
      q=p; p=next;
    }
    const slope=n*(q-x*p)/(1-x*x);
    const dx=p/slope;
    if (Math.abs(dx)<1e-15) return [x,2/((1-x*x)*slope*slope)];
    x-=dx;
  }
  throw new RangeError("Unresolved angular quadrature");
}

/** Integrated power, sampled peak linear directivity and evaluator
 * at a specified direction. Zero total radiation has undefined directivity. */
export function directivity(data,{polar=12,azimuthal=24}={}) {
  if (!Number.isInteger(polar) || polar<2 || polar>512 ||
      !Number.isInteger(azimuthal) || azimuthal<4 || azimuthal>4096)
    throw new RangeError("Use 2–512 polar nodes and 4–4096 azimuths");
  let power=0,peak=0,direction=null;
  function ring(z,w) {
    const count=Math.abs(z)===1 ? 1 : azimuthal;
    const r=Math.sqrt(1-z*z);
    for (let j=0;j<count;j++) {
      const a=tau*j/count,u=[r*Math.cos(a),r*Math.sin(a),z];
      const {intensity}=farField(data,u);
      power+=w*tau/count*intensity;
      if (intensity>peak) {peak=intensity;direction=u;}
    }
  }
  for (let i=0;i<polar;i++) ring(...legendre(polar,i));
  // Include equator and poles in the peak search even for even orders.
  ring(-1,0); ring(0,0); ring(1,0);
  if (!positive(power)) throw new RangeError("No resolved radiated power");
  const scale=2*tau/power;
  return {power,maximum:scale*peak,direction,at:u=>scale*farField(data,u).intensity};
}
