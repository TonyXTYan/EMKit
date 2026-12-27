// Solve AX = B with one or more incident channels. A, B and X are
// row-major complex matrices with interleaved real, imaginary parts.
// Normalise each equation before partial pivoting. Never mutate inputs.
export function solveComplex(matrix,rhs) {
  if (!(matrix instanceof Float64Array && rhs instanceof Float64Array))
    throw new TypeError("Use interleaved Float64Arrays");
  const n=Math.sqrt(matrix.length/2), width=rhs.length/n;
  if (!Number.isInteger(n) || !n || !rhs.length || rhs.length%(2*n))
    throw new RangeError("Expected a square matrix and matching right-hand sides");
  const a=matrix.slice(), x=rhs.slice(), h=2*n;
  for (let i=0;i<n;i++) {
    let scale=0;
    for (let j=0;j<h;j++) scale=Math.max(scale,Math.abs(a[i*h+j]));
    if (!Number.isFinite(scale) || !scale) throw new RangeError("Zero or invalid scattering row");
    for (let j=0;j<h;j++) a[i*h+j]/=scale;
    for (let j=0;j<width;j++) x[i*width+j]/=scale;
  }
  // Eliminate below each pivot. The diagonal is scaled to one.
  function swap(m,w,i,j) {
    for(let k=0;k<w;k++) {
      const y=m[i*w+k]; m[i*w+k]=m[j*w+k]; m[j*w+k]=y;
    }
  }
  function normalise(m,i,end,u,v) {
    for (;i<end;i+=2) {
      const r=m[i],s=m[i+1];
      m[i]=r*u-s*v; m[i+1]=r*v+s*u;
    }
  }
  function reduce(m,i,j,end,u,v) {
    for (;i<end;i+=2,j+=2) {
      m[i]-=u*m[j]-v*m[j+1];
      m[i+1]-=v*m[j]+u*m[j+1];
    }
  }
  for (let k=0;k<n;k++) {
    let pivot=k,best=0;
    for (let i=k;i<n;i++) {
      const j=i*h+2*k,d=a[j]**2+a[j+1]**2;
      if (d>best) {best=d;pivot=i;}
    }
    // With rows scaled to unit component size, pivot growth beyond
    // 1/√ε can consume half of the available significant bits.
    if (!(best>(32*n*Number.EPSILON)**2 && best<=1/Number.EPSILON))
      throw new RangeError("Unresolved scattering system");
    if (pivot!==k) {swap(a,h,k,pivot);swap(x,width,k,pivot);}
    const j=k*h+2*k,u=a[j]/best,v=-a[j+1]/best;
    normalise(a,j+2,(k+1)*h,u,v);
    normalise(x,k*width,(k+1)*width,u,v);
    for (let i=k+1;i<n;i++) {
      const t=i*h+2*k,r=a[t],s=a[t+1];
      if (r===0 && s===0) continue;
      reduce(a,t+2,j+2,(i+1)*h,r,s);
      reduce(x,i*width,k*width,(i+1)*width,r,s);
    }
  }
  for (let i=n-2;i>=0;i--) for (let k=i+1;k<n;k++) {
    const j=i*h+2*k;
    reduce(x,i*width,k*width,(i+1)*width,a[j],a[j+1]);
  }
  if (!x.every(Number.isFinite)) throw new RangeError("Scattering solution outside numeric range");
  return x;
}
