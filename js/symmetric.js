// Real symmetric eigensystems for lossless Fourier mode expansions.
// Row-major input. The returned vectors are unit columns, ordered by
// increasing eigenvalue. Signs and bases in repeated eigenspaces can vary.
export function symmetric(matrix) {
  if (!(matrix instanceof Float64Array)) throw new TypeError("Use a real Float64Array");
  const n = Math.sqrt(matrix.length);
  if (!Number.isInteger(n) || n < 1) throw new RangeError("Expected a nonempty square matrix");
  let scale=0;
  for (let i=0;i<n;i++) for (let j=0;j<=i;j++) {
    const x=matrix[n*i+j];
    if (!Number.isFinite(x) || x!==matrix[n*j+i]) throw new RangeError("Expected a finite symmetric matrix");
    scale=Math.max(scale,Math.abs(x));
  }
  const a=matrix.map(x=>x/(scale || 1)), v=new Float64Array(n*n);
  for (let i=0;i<n;i++) v[i*n+i]=1;
  // Cyclic Jacobi. Rotate rows of Vᵀ so both inner loops are contiguous.
  for (let sweep=0;sweep<64;sweep++) {
    let changed=false;
    for (let p=0;p<n-1;p++) for (let q=p+1;q<n;q++) {
      const i=p*n,j=q*n,b=a[i+q];
      if (Math.abs(b)<=Number.EPSILON) continue;
      changed=true;
      const d=a[j+q]-a[i+p], r=Math.sqrt(d*d+4*b*b);
      const t=2*b/(d<0 ? d-r : d+r), c=1/Math.sqrt(1+t*t), s=t*c;
      const pp=a[i+p]-t*b, qq=a[j+q]+t*b;
      for (let k=0;k<n;k++) {
        const x=a[i+k],y=a[j+k];
        a[i+k]=c*x-s*y;
        a[j+k]=s*x+c*y;
        const u=v[i+k],w=v[j+k];
        v[i+k]=c*u-s*w;
        v[j+k]=s*u+c*w;
      }
      a[i+p]=pp; a[j+q]=qq; a[i+q]=a[j+p]=0;
      for (let k=0;k<n;k++) {
        a[k*n+p]=a[i+k];
        a[k*n+q]=a[j+k];
      }
    }
    if (changed) continue;
    const order=Array.from({length:n},(_,k)=>k).sort((i,j)=>a[i*n+i]-a[j*n+j]);
    const values=new Float64Array(n),vectors=new Float64Array(n*n);
    for (let k=0;k<n;k++) {
      const i=order[k];
      values[k]=scale*a[i*n+i];
      if (!Number.isFinite(values[k])) throw new RangeError("Eigenvalue outside numeric range");
      for (let j=0;j<n;j++) vectors[j*n+k]=v[i*n+j];
    }
    return {values,vectors};
  }
  throw new RangeError("Symmetric eigensolver did not converge");
}
