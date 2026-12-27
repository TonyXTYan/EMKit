// Orientation-preserving coordinate maps from virtual to physical space.
// Right-handed Cartesian coordinates in metres. See docs/transformation.md.

function check(x) {
  if (!Number.isFinite(x)) throw new RangeError("Non-finite transformation data");
  return x;
}

function vector(x) {
  if (!(Array.isArray(x) || x instanceof Float64Array) || x.length!==3)
    throw new TypeError("Expected three Cartesian components");
  return [check(x[0]),check(x[1]),check(x[2])];
}

function det(a) {
  return a[0]*(a[4]*a[8]-a[5]*a[7]) - a[1]*(a[3]*a[8]-a[5]*a[6])
    + a[2]*(a[3]*a[7]-a[4]*a[6]);
}

/** Push forward a batch of real 3×3 material tensors in row-major order.
 * J and T are equally sized binary64 buffers of read-only input. */
export function pushForward(J,T) {
  if (!(J instanceof Float64Array && T instanceof Float64Array) ||
      !J.length || J.length%9 || J.length!==T.length)
    throw new TypeError("Expected matching nonempty batches of 3×3 matrices");
  const out=new Float64Array(J.length), a=new Float64Array(9), b=new Float64Array(9);
  for (let p=0; p<J.length; p+=9) {
    let s=0;
    for (let i=0;i<9;i++) s=Math.max(s,Math.abs(check(J[p+i])));
    if (s===0) throw new RangeError("Zero Jacobian");
    for (let i=0;i<9;i++) a[i]=J[p+i]/s;
    const d=det(a);
    if (!(d>64*Number.EPSILON)) throw new RangeError("Singular, unresolved or reversed Jacobian");
    for (let i=0;i<9;i+=3) for (let j=0;j<3;j++)
      b[i+j]=a[i]*T[p+j]+a[i+1]*T[p+j+3]+a[i+2]*T[p+j+6];
    for (let i=0;i<9;i+=3) for (let j=0;j<3;j++)
      out[p+i+j]=check((b[i]*a[3*j]+b[i+1]*a[3*j+1]+b[i+2]*a[3*j+2])/d/s);
  }
  return out;
}

function dot(a,b) {
  return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
}

/** Radial vacuum map for a spherical or infinite cylindrical device.
 * The interface at radius virtual is mapped to inner. The outer boundary
 * stays fixed. The default virtual = 0 excludes the ideal cloaked core. */
export function radialDevice({inner,outer,virtual=0,geometry="cylindrical",pushForward:push=pushForward}) {
  if (![inner,outer,virtual].every(Number.isFinite) ||
      !(0<inner && inner<outer && 0<=virtual && virtual<outer) ||
      !["cylindrical","spherical"].includes(geometry) || typeof push!=="function")
    throw new RangeError("Invalid device radii, geometry or tensor kernel");
  const cylinder=geometry==="cylindrical", shell=(outer-inner)/(outer-virtual);
  const core=virtual===0 ? 0 : inner/virtual;
  if (![shell,core].every(Number.isFinite) || !shell || (virtual>0 && !core))
    throw new RangeError("Unresolved radial stretch");
  function active([x,y,z]) { return [x,y,cylinder ? 0 : z]; }

  // At a seam choose the derivative from the larger-radius side.
  function local(point,inverse) {
    const p=vector(point), a=active(p), radius=Math.hypot(...a);
    const from=inverse ? inner : virtual, to=inverse ? virtual : inner;
    if (virtual===0 && radius<=from) throw new RangeError("Ideal cloak is undefined at the core");
    const outside=radius>=outer, inside=radius<from;
    const radial=outside ? 1 : inside ? core : shell;
    const mapped=outside ? radius : inside ? (inverse ? radius/radial : radius*radial)
      : to+(radius-from)*(inverse ? 1/radial : radial);
    const tangential=radius===0 ? radial : check(inverse ? radius/mapped : mapped/radius);
    if (tangential===0) throw new RangeError("Unresolved circumferential stretch");
    const normal=radius===0 ? [1,0,0] : a.map(x=>x/radius);
    const image=p.map((x,i)=>cylinder && i===2 ? x : check(inverse ? x/tangential : x*tangential));
    return {image,radial,tangential,normal,region:outside ? "exterior" : inside ? "core" : "shell"};
  }
  function map(point) { return local(point,false).image; }
  function inverse(point) { return local(point,true).image; }

  // The Jacobian is symmetric in this geometry. The longitudinal stretch
  // of a cylinder is one, while both tangential stretches coincide on a sphere.
  function transform(v,{radial,tangential,normal},dual) {
    const a=dual ? 1/radial : radial, b=dual ? 1/tangential : tangential;
    const r=dot(v,normal);
    return v.map((x,i)=>cylinder && i===2 ? x : check(b*x+(a-b)*r*normal[i]));
  }
  const determinant=({radial,tangential})=>check(radial*tangential*(cylinder ? 1 : tangential));
  function material(point) {
    const m=local(point,true);
    const I=Float64Array.of(1,0,0,0,1,0,0,0,1), J=new Float64Array(9);
    for (let i=0;i<9;i+=3) J.set(transform(Array.from(I.subarray(i,i+3)),m,false),i);
    const eps=push(J,I);
    return {eps,mu:eps.slice(),J,det:determinant(m),region:m.region,
      virtual:m.image,radial:m.radial,tangential:m.tangential};
  }

  /** Map a segment of a straight virtual vacuum ray. samples includes
   * both endpoints. Normalised k pairs with tangent to give unit phase rate. */
  function ray({origin,direction,length,samples=257}) {
    const p=vector(origin), d=vector(direction), norm=Math.hypot(...d);
    if (!Number.isFinite(norm) || norm===0 || !Number.isFinite(length) || length<=0 ||
        !Number.isSafeInteger(samples) || samples<2 || samples>2**20)
      throw new RangeError("Invalid ray parameters");
    const v=d.map(x=>x/norm);
    if (virtual===0) {
      // Reject a crossing of the excluded point or axis even if it
      // falls between samples and both endpoints appear well defined.
      const x=active(p), y=active(v), speed2=dot(y,y);
      const t=speed2===0 ? 0 : Math.max(0,Math.min(length,-dot(x,y)/speed2));
      const miss=Math.hypot(...x.map((a,i)=>a+t*y[i]));
      if (miss<=64*Number.EPSILON*(Math.hypot(...x)+outer))
        throw new RangeError("Ray intersects the ideal cloak singularity");
    }
    return Array.from({length:samples},(_,j)=>{
      const opticalLength=length*(j/(samples-1));
      const source=p.map((a,i)=>a+v[i]*opticalLength);
      const m=local(source,false), tangent=transform(v,m,false);
      const k=transform(v,m,true), det=determinant(m);
      return {point:m.image,virtual:source,tangent,k,opticalLength,
        flux:tangent.map(x=>check(x/det)),region:m.region};
    });
  }
  return {map,inverse,material,ray};
}
