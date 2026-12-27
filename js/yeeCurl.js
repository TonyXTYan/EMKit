// With forward=true this is −S curl⁺. With backward offsets the same
// expression gives +S curl⁻. Nonperiodic faces have zero tangential E.
export function curl(source,out,nx,ny,nz,S,forward) {
  const xy=nx*ny, n=xy*nz, sign=forward?1:-1;
  const bx=forward ? nx-1 : 0, by=forward ? ny-1 : 0, bz=forward ? nz-1 : 0;
  let i=0;
  for (let z=0;z<nz;z++) {
    const dz=sign*(z===bz ? xy-n : xy);
    for (let y=0;y<ny;y++) {
      const dy=sign*(y===by ? nx-xy : nx);
      for (let x=0;x<nx;x++,i++) {
        const dx=sign*(x===bx ? 1-nx : 1), j=i+n, k=j+n;
        const a=source[i], b=source[j], d=source[k];
        out[i]=S*((source[j+dz]-b)-(source[k+dy]-d));
        out[j]=S*((source[k+dx]-d)-(source[i+dz]-a));
        out[k]=S*((source[i+dy]-a)-(source[j+dx]-b));
      }
    }
  }
}
