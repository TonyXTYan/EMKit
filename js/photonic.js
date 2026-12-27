// 2D lossless dielectric crystals, time factor exp(+iωt).
// Scalar TE = H_z and TM = E_z at k_z = 0. See docs/photonic.md.
import {symmetric} from "./symmetric.js";
import {sinc} from "./waves.js";

const tau = 2*Math.PI, c = 299792458;
const positive = x=>Number.isFinite(x) && x>0;
const pair = a=>Array.isArray(a) && a.length===2 && Number.isFinite(a[0]) && Number.isFinite(a[1]);
const axis = (n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const average = (a,b)=>(a+b)/2;

// A disk of radius r has normalised form factor 2 J₁(t)/t,
// t = 2πr|G|. Integrate on the circle using the periodic trapezoid
// rule for 2 sin²θ cos(t cos θ). At t=0 the integral mean is one.
function disk(t) {
  if (t===0) return 1;
  let sum=0;
  for (let j=0; j<256; ++j) {
    const theta = tau*j/256;
    sum += 2*Math.sin(theta)**2*Math.cos(t*Math.cos(theta));
  }
  return sum/256;
}

function box(m,width) {
  if (!m) return width;
  return width===1 ? 0 : width*sinc(Math.PI*m*width);
}

// Exact rectangular pixel integrals. Cache the moments along each
// row so the second Fourier sum costs only the height of the raster.
function raster(pixels,material) {
  if (!Array.isArray(pixels) || !pixels.length || pixels.length>512)
    throw new RangeError("Use 1–512 rows in the dielectric cell");
  const ny=pixels.length, nx=pixels[0]?.length;
  let real=true;
  for (const row of pixels) {
    if (!(Array.isArray(row) || row instanceof Float64Array) ||
        !nx || nx>512 || row.length!==nx || !Array.from(row).every(positive))
      throw new RangeError("Expected a rectangular grid of positive permittivities");
  }
  for (let j=0;j<ny;j++) for (let i=0;i<nx;i++)
    if (pixels[j][i]!==pixels[ny-1-j][nx-1-i]) real=false;
  const cache=new Map();
  const coefficient=(m,n)=>{
    if (!cache.has(m)) {
      const angle=axis(nx,i=>tau*m*((i+.5)/nx-.5));
      const cos=angle.map(Math.cos),sin=angle.map(Math.sin);
      cache.set(m,pixels.map(row=>{
        let x=0,y=0;
        for (let i=0;i<nx;i++) {
          const v=material(row[i]);
          x+=v*cos[i];
          y+=v*sin[i];
        }
        return [x,y];
      }));
    }
    const moments=cache.get(m);
    let x=0,y=0;
    for (let j=0;j<ny;j++) {
      const a=tau*n*((j+.5)/ny-.5), c=Math.cos(a), s=Math.sin(a);
      x+=c*moments[j][0]-s*moments[j][1];
      y+=s*moments[j][0]+c*moments[j][1];
    }
    const scale=box(m,1/nx)*box(n,1/ny);
    return [scale*x,real ? 0 : scale*y];
  };
  return {coefficient,real};
}

function geometry({background,epsilon,radius,width,height=width,pixels,offset=[0,0]},material) {
  if (!pair(offset) || offset.some(x=>Math.abs(x)>.5))
    throw new RangeError("Offset must be a pair in the centred unit cell");
  const centred=offset[0]===0 && offset[1]===0;
  if (pixels!==undefined) {
    if (!centred || [background,epsilon,radius,width,height].some(x=>x!==undefined))
      throw new RangeError("Supply either a complete raster or one analytic inclusion");
    return raster(pixels,material);
  }
  if (!positive(background)) throw new RangeError("Use a positive background permittivity");
  const base=material(background);
  if (epsilon===undefined && radius===undefined && width===undefined && height===undefined)
    return {real:true, coefficient:(m,n)=>[m||n ? 0 : base,0]};
  if (!positive(epsilon)) throw new RangeError("Use a positive inclusion permittivity");
  const contrast=material(epsilon)-base;
  let form;
  if (radius!==undefined) {
    if (!positive(radius) || radius>.5 || width!==undefined || height!==undefined)
      throw new RangeError("Use one circular inclusion with radius in (0, 1/2]");
    form=(m,n)=>Math.PI*radius**2*disk(tau*radius*Math.hypot(m,n));
  } else {
    if (!positive(width) || !positive(height) || width>1 || height>1)
      throw new RangeError("Use a rectangular inclusion with sides in (0, 1]");
    form=(m,n)=>box(m,width)*box(n,height);
  }
  const coefficient=(m,n)=>{
    const a=tau*(m*offset[0]+n*offset[1]);
    const v=contrast*form(m,n);
    return [(m||n ? 0 : base)+v*Math.cos(a),v*Math.sin(a)];
  };
  return {real:centred,coefficient};
}

// Use a 2×2 real block per complex entry for asymmetric patterns.
// Interleave real and imaginary components so Cholesky elimination
// preserves the complex structure needed by the basis selection.
function convolution(G,{coefficient,real}) {
  const n=G.length, size=real ? n : 2*n;
  const W=new Float64Array(size*size);
  const cache=new Map();
  for (let i=0;i<n;i++) for (let j=0;j<=i;j++) {
    const m=G[i][0]-G[j][0], p=G[i][1]-G[j][1], key=m+","+p;
    if (!cache.has(key)) cache.set(key,coefficient(m,p));
    const [x,y]=cache.get(key);
    const r=real ? i : 2*i, c=real ? j : 2*j;
    W[size*r+c]=W[size*c+r]=x;
    if (!real) {
      W[size*(r+1)+c+1]=W[size*(c+1)+r+1]=x;
      if (i!==j) {
        W[size*(r+1)+c]=W[size*c+r+1]=y;
        W[size*(c+1)+r]=W[size*r+c+1]=-y;
      }
    }
  }
  return W;
}

// For TM, D v = λ ε v with ε = L Lᵀ positive definite in real
// coordinates. U = L⁻¹ maps this to (U D Uᵀ) u = λ u, v = Uᵀu.
function inverseCholesky(W,n) {
  const L=new Float64Array(n*n), U=new Float64Array(n*n);
  for (let i=0;i<n;i++) {
    for (let j=0;j<=i;j++) {
      let s=W[n*i+j];
      for (let k=0;k<j;k++) s-=L[n*i+k]*L[n*j+k];
      if (j===i && !(s>64*Number.EPSILON*W[n*i+i]))
        throw new RangeError("Unresolved permittivity matrix");
      L[n*i+j]=i===j ? Math.sqrt(s) : s/L[n*j+j];
    }
    for (let j=0;j<=i;j++) {
      let s=i===j ? 1 : 0;
      for (let k=j;k<i;k++) s-=L[n*i+k]*U[n*k+j];
      U[n*i+j]=s/L[n*i+i];
    }
  }
  return U;
}

// The real lift doubles every eigenvalue. Its real basis can mix the
// phases of all degenerate modes. Select a complex orthonormal basis
// with pivoted Gram–Schmidt, retaining genuine physical degeneracy.
function basis(vectors,n,count,real) {
  const size=real ? n : 2*n;
  const column=j=>Float64Array.from({length:size},(_,i)=>vectors[size*i+j]);
  if (real) return axis(count,column);
  const kept=[], candidates=[];
  function project(v,u) {
    let x=0,y=0;
    for (let i=0;i<size;i+=2) {
      x+=u[i]*v[i]+u[i+1]*v[i+1];
      y+=u[i]*v[i+1]-u[i+1]*v[i];
    }
    for (let i=0;i<size;i+=2) {
      v[i]-=u[i]*x-u[i+1]*y;
      v[i+1]-=u[i]*y+u[i+1]*x;
    }
  }
  for (let j=0;j<count;j++) {
    for (let k=2*j;k<=2*j+1;k++) {
      const v=column(k);
      for (const u of kept) project(v,u);
      candidates.push(v);
    }
    let pivot=0, best=0;
    for (let k=0;k<candidates.length;k++) {
      const norm=candidates[k].reduce((s,x)=>s+x*x,0);
      if (norm>best) { pivot=k; best=norm; }
    }
    if (!(best>1e-12)) throw new RangeError("Unresolved complex eigenspace");
    const u=candidates.splice(pivot,1)[0];
    for (let i=0;i<size;i++) u[i]/=Math.sqrt(best);
    kept.push(u);
    for (const v of candidates) project(v,u);
  }
  return kept;
}

function problem({cell,period,order=2,count=Math.min(4,(2*order+1)**2),polarisation="TE",eigen=symmetric}) {
  if (!positive(period) || !Number.isInteger(order) || order<0 || order>8 ||
      !Number.isInteger(count) || count<1 || count>(2*order+1)**2 ||
      !["TE","TM"].includes(polarisation))
    throw new RangeError("Expected positive period, order 0–8, resolvable band count and TE or TM");
  const te=polarisation==="TE", side=2*order+1, n=side*side;
  const G=axis(n,j=>[j%side-order,Math.floor(j/side)-order]);
  const pattern=geometry(cell,x=>te ? 1/x : x);
  const W=convolution(G,pattern), size=pattern.real ? n : 2*n;
  if (!W.every(Number.isFinite) || !(W[0]>0)) throw new RangeError("Invalid cell transform");
  const U=te ? null : inverseCholesky(W,size);

  function at(k) {
    if (!pair(k) || k.some(x=>Math.abs(x)>.5))
      throw new RangeError("Use a finite wavevector in the first Brillouin zone");
    const shifted=G.map(([m,p])=>[k[0]+m,k[1]+p]);
    const q=axis(size,i=>shifted[pattern.real ? i : i>>1]);
    const d=q.map(([x,y])=>x*x+y*y);
    const A=new Float64Array(size*size);
    for (let i=0;i<size;i++) for (let j=0;j<=i;j++) {
      let value=0;
      if (te) value=W[size*i+j]*(q[i][0]*q[j][0]+q[i][1]*q[j][1]);
      else for (let r=0;r<=j;r++) value+=U[size*i+r]*d[r]*U[size*j+r];
      A[size*i+j]=A[size*j+i]=value;
    }
    const {vectors}=eigen(A);
    const modes=basis(vectors,n,count,pattern.real).map((u,band)=>{
      const v=te ? u : u.map((_,i)=>{
        let sum=0;
        for (let j=i;j<size;j++) sum+=U[size*j+i]*u[j];
        return sum;
      });

      // Use the known constant null mode at Γ, then evaluate the
      // Rayleigh quotient and backward error in the original pencil.
      if (band===0 && k[0]===0 && k[1]===0) {
        v.fill(0);
        v[(pattern.real ? 1 : 2)*(n-1)/2]=1;
      }
      const a=new Float64Array(size), b=new Float64Array(size);
      let mass=0, stiffness=0, maxA=0, maxB=0, norm=0;
      for (let i=0;i<size;i++) {
        let row=0, sum=0;
        for (let j=0;j<size;j++) {
          const p=te ? A[size*i+j] : W[size*i+j];
          row+=Math.abs(p);
          sum+=p*v[j];
        }
        a[i]=te ? sum : d[i]*v[i];
        b[i]=te ? v[i] : sum;
        maxA=Math.max(maxA,te ? row : d[i]);
        maxB=Math.max(maxB,te ? 1 : row);
        norm+=v[i]*v[i];
        stiffness+=a[i]*v[i];
        mass+=b[i]*v[i];
      }
      const lambda=stiffness/mass;
      let error=0;
      for (let i=0;i<size;i++) error+=(a[i]-lambda*b[i])**2;
      const residual=Math.sqrt(error/norm)/(maxA+lambda*maxB || 1);
      const normalised=Math.sqrt(lambda), frequency=normalised*c/period;
      if (!(mass>0 && residual<1e-8 && Number.isFinite(frequency)))
        throw new RangeError("Unresolved Bloch mode");
      const coefficients=axis(n,j=>pattern.real ? [v[j]/Math.sqrt(mass),0] :
        [v[2*j]/Math.sqrt(mass),v[2*j+1]/Math.sqrt(mass)]);
      function field(x,y) {
        let re=0, im=0;
        for (let i=0;i<n;i++) {
          const angle=-tau*(shifted[i][0]*x+shifted[i][1]*y)/period;
          const [r,s]=coefficients[i], ct=Math.cos(angle), st=Math.sin(angle);
          re+=r*ct-s*st;
          im+=r*st+s*ct;
        }
        if (![re,im].every(Number.isFinite)) throw new RangeError("Invalid field point");
        return [re,im];
      }
      return {frequency,normalised,residual,coefficients,field};
    });
    modes.sort((a,b)=>a.normalised-b.normalised);
    return {k:[...k],G,modes};
  }
  return at;
}

/** Solve at one reduced wavevector in units 2π/period. Frequencies
 * in Hz and normalised as f·period/c. Evaluate field(x,y) in metres. */
export function modes(options) {
  return problem(options)(options.k);
}

/** Γ → X → M → Γ, with the same number of intervals on each leg. */
export function squarePath(segments=8) {
  if (!Number.isSafeInteger(segments) || segments<1 || segments>10000)
    throw new RangeError("Use 1–10,000 path intervals per leg");
  return axis(3*segments+1,i=>{
    const t=i/(2*segments);
    if (i<=segments) return [t,0];
    if (i<=2*segments) return [.5,t-.5];
    return [1.5-t,1.5-t];
  });
}

/** Ordered bands on a sampled reduced-k path. Positive sampled gaps
 * can close between points or elsewhere in the Brillouin zone. */
export function bands({path=squarePath(),...options}) {
  if (!Array.isArray(path) || !path.length) throw new RangeError("Expected a nonempty band path");
  const at=problem(options);
  let distance=0;
  const points=path.map((k,i)=>{
    const {modes}=at(k);
    if (i) distance+=Math.hypot(k[0]-path[i-1][0],k[1]-path[i-1][1]);
    return {k:[...k],distance,normalised:modes.map(m=>m.normalised),
      frequencies:modes.map(m=>m.frequency),residual:Math.max(...modes.map(m=>m.residual))};
  });
  const gaps=[];
  for (let j=1;j<points[0].normalised.length;j++) {
    let lower=0, upper=Infinity;
    for (const point of points) {
      lower=Math.max(lower,point.normalised[j-1]);
      upper=Math.min(upper,point.normalised[j]);
    }
    if (upper-lower>128*Number.EPSILON*upper)
      gaps.push({below:j,above:j+1,lower,upper,relativeWidth:(upper-lower)/average(lower,upper)});
  }
  return {points,gaps};
}
