// Steady, oriented vacuum filaments. Right-handed Cartesian metres, A, T, H.
// See docs/magnetostatics.md for orientation, quadrature and singularities.
export const mu0 = 1 / (8.8541878128e-12 * 299792458**2);
const factor = mu0 / (4 * Math.PI);
const resolution = 64 * Number.EPSILON;
const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const sub = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const add = (a,b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
const scale = (a,k) => [a[0]*k, a[1]*k, a[2]*k];
const norm = a => Math.hypot(...a);

function vector(a, name) {
  if (a?.length !== 3 || ![0,1,2].every(i => Number.isFinite(a[i]))) {
    throw new TypeError(name + ' must have three finite components');
  }
}
function finite(x) {
  if (!Number.isFinite(x)) throw new RangeError('Outside the numerical range');
  return x;
}
function result(v) {
  if (!v.every(Number.isFinite)) throw new RangeError('Field outside the numerical range');
  return v;
}
function count(n) {
  if (!Number.isInteger(n) || n<1 || n>1024) throw new RangeError('Use 1 to 1024 panels');
  return n;
}

function edge(a,b) {
  const delta = sub(b,a), length = finite(norm(delta));
  if (!length) throw new RangeError('Zero-length segment');
  return {a,b,delta,length,unit:scale(delta,1/length)};
}
function polygon(vertices) {
  if (!Array.isArray(vertices)) throw new TypeError('Expected an array of vertices');
  for (const v of vertices) vector(v,'Vertex');
  let n = vertices.length;
  if (n>1 && norm(sub(vertices[0],vertices[n-1]))===0) n--;
  if (n<3) throw new RangeError('A closed loop needs at least three vertices');
  const edges = Array.from({length:n}, (_,i)=>edge(vertices[i],vertices[(i+1)%n]));
  if (edges.every(({a})=>norm(sub(a,vertices[0]))===0 || norm(sub(a,vertices[1]))===0)) {
    throw new RangeError('A closed loop needs at least three distinct vertices');
  }
  return edges;
}

function segment({a,b,delta,length},point) {
  const r = sub(point,a), s = sub(point,b), w = cross(delta,r);
  const ra = norm(r), rb = norm(s), m = ra*rb, t = dot(r,s);
  // Rationalise m+t at obtuse endpoint angles. The exact cross product
  // vanishes on the exterior extension, which is a regular point.
  if (!ra || !rb || (t<=0 && norm(w)<=resolution*length*Math.max(ra,rb))) {
    throw new RangeError('Point on or numerically indistinguishable from the wire');
  }
  const h = t<0 ? dot(w,w)/(m-t) : m+t;
  return scale(w, (ra+rb)/(m*h));
}

/** Contribution of a straight segment carrying positive current from a to b. */
export function segmentField(a,b,current,point) {
  vector(a,'Start'); vector(b,'End'); vector(point,'Observation point');
  return result(scale(segment(edge(a,b),point),factor*finite(current)));
}

// Compensated accumulation matters for opposing sides of a distant loop.
function accumulator() {
  let sum=0, correction=0;
  return {
    add(x) {
      const next=sum+x;
      correction += Math.abs(sum)>=Math.abs(x) ? (sum-next)+x : (x-next)+sum;
      sum=next;
    },
    value:()=>sum+correction
  };
}

/** Implicit closing edge, with an optional repeated final vertex. */
export function loopField(vertices,current,point) {
  vector(point,'Observation point');
  const totals = [accumulator(),accumulator(),accumulator()];
  for (const line of polygon(vertices)) {
    const v = segment(line,point);
    for (let i=0;i<3;i++) totals[i].add(v[i]);
  }
  return result(totals.map(t=>t.value()*factor*finite(current)));
}

function circle({centre,normal,radius}) {
  vector(centre,'Centre'); vector(normal,'Normal');
  const n = finite(norm(normal));
  if (!n || !(finite(radius)>0)) throw new RangeError('Use a positive radius and nonzero normal');
  return scale(normal,1/n);
}

/** Inscribed polygon with the right-hand orientation of the supplied normal. */
export function circularLoop(loop, count=64) {
  if (!Number.isInteger(count) || count<3 || count>65536) throw new RangeError('Use 3 to 65536 edges');
  const n=circle(loop), {centre,radius}=loop;
  const tangent=cross(n,Math.abs(n[0])<.8 ? [1,0,0] : [0,1,0]);
  const u=scale(tangent,1/norm(tangent)), v=cross(n,u);
  return Array.from({length:count},(_,i)=>{
    const t=2*Math.PI*i/count;
    return result(add(centre,add(scale(u,radius*Math.cos(t)),scale(v,radius*Math.sin(t)))));
  });
}

// Positive half of the order-eight Gauss–Legendre rule on [−1,1].
const nodes = [
  [.1834346424956498,.3626837833783620],
  [.5255324099163290,.3137066458778873],
  [.7966664774136267,.2223810344533745],
  [.9602898564975363,.1012285362903763]
];

// Integrate outwards from a closest approach. Geometric shells resolve
// sharply peaked kernels before subdividing each shell into equal panels.
function shells(length,width,panels,visit) {
  let start=0, end=Math.min(width,length);
  if (!(end>0) && length>0) throw new RangeError('Unresolved quadrature scale');
  while (start<length) {
    const half=(end-start)/(2*panels);
    for (let i=0;i<panels;i++) {
      const centre=start+(2*i+1)*half;
      for (const [x,w] of nodes) {
        visit(centre-x*half,w*half);
        visit(centre+x*half,w*half);
      }
    }
    start=end;
    end=Math.min(2*end,length);
  }
}

/** Circular filament, with the exact on-axis result and off-axis integration. */
export function circularField(loop,point,{panels=2}={}) {
  const n=circle(loop), {centre,radius:R,current}=loop;
  vector(point,'Observation point');
  count(panels);
  const displacement=sub(point,centre), z=dot(displacement,n);
  const radial=cross(n,cross(displacement,n)), r=norm(radial);
  const gap=Math.hypot(r-R,z), k=factor*finite(current);
  if (gap<=resolution*Math.max(R,r)) throw new RangeError('Point on the circular wire');
  if (r===0) return result(scale(n,2*Math.PI*k*R**2/Math.hypot(R,z)**3));

  // Pair φ with π−φ and reflect across the observer's meridian. At large
  // range rationalise the radial difference D₋⁻³ − D₊⁻³. Near the wire use
  // 1−cos φ = 2 sin²(φ/2) to keep both distance and axial numerator resolved.
  const axial=accumulator(), sideways=accumulator();
  shells(Math.PI/2, gap/Math.sqrt(R*r),panels,(phi,w)=>{
    const c=Math.cos(phi), h=2*Math.sin(phi/2)**2;
    const a=Math.hypot(gap,Math.sqrt(2*R*r*h));
    const b=Math.hypot(gap,Math.sqrt(2*R*r*(1+c)));
    const diff=4*R*r*c*(a*a+a*b+b*b)/((a+b)*a**3*b**3);
    sideways.add(w*z*c*diff);
    axial.add(w*(gap<R ? ((R-r)+r*h)/a**3+(R+r*c)/b**3 :
      R*(1/a**3+1/b**3)-r*c*diff));
  });
  return result(scale(add(scale(n,axial.value()),scale(radial,sideways.value()/r)),2*k*R));
}

// Closest point on p to segment q. A minimum is attained at the closest
// pair of infinite lines (when both feet lie inside), or at an endpoint.
function closest(p,q) {
  const a=p.unit, b=q.unit, n=cross(a,b), m=norm(n), r=sub(q.a,p.a);
  let distance=Infinity, along=0;
  function candidate(u,v) {
    const separation=norm(sub(scale(a,u),add(r,scale(b,v))));
    if (separation<distance) { distance=separation; along=u; }
  }
  if (m>0) {
    const normal=scale(n,1/m);
    // Project one foot to obtain the other. Computing both separately
    // loses a large common longitudinal displacement in near-parallel pairs.
    const u=dot(cross(r,b),normal)/m;
    const v=dot(sub(scale(a,u),r),b);
    if (u>=0 && u<=p.length && v>=0 && v<=q.length) candidate(u,v);
  }
  for (const u of [0,p.length]) candidate(u,Math.max(0,Math.min(q.length,dot(sub(scale(a,u),r),b))));
  for (const v of [0,q.length]) candidate(Math.max(0,Math.min(p.length,dot(add(r,scale(b,v)),a))),v);
  if (distance<=resolution*Math.max(p.length,q.length)) {
    throw new RangeError('Mutual inductance requires disjoint wires with resolved separation');
  }
  return {distance,along};
}

// Exact line integral ∫ ds / |p−q(s)|. Outside the segment use a log ratio
// that is well defined even on its collinear extension.
function linePotential(q,point) {
  const r=sub(point,q.a), z=dot(r,q.unit), end=q.length-z;
  const h=norm(cross(q.unit,r));
  if (z<=0 || end<=0) {
    const offset=Math.max(-z,-end), far=offset+q.length;
    // Rationalise hypot(far,h) − far near an endpoint.
    const residual=Math.hypot(offset,h)+offset+h*(h/(Math.hypot(far,h)+far));
    return Math.log1p(2*q.length/residual);
  }
  return Math.asinh(z/h)+Math.asinh(end/h);
}

function edgeIntegral(p,q,panels) {
  const {distance,along}=closest(p,q);
  const cosine=dot(p.unit,q.unit);
  if (!cosine) return 0;
  const sum=accumulator();
  // Parallel segments can remain close over their entire common
  // projection. Resolve both ends of that interval as well as the
  // closest approach of a skew pair.
  const project=x=>Math.max(0,Math.min(p.length,dot(sub(x,p.a),p.unit)));
  const nodes=[...new Set([along,project(q.a),project(q.b)])].sort((a,b)=>a-b);
  for (const [i,u] of nodes.entries()) {
    const left=i===0 ? 0 : (u+nodes[i-1])/2;
    const right=i===nodes.length-1 ? p.length : (u+nodes[i+1])/2;
    for (const sign of [-1,1]) {
      shells(sign<0 ? u-left : right-u,distance,panels,(t,w)=>{
        sum.add(w*linePotential(q,add(p.a,scale(p.unit,u+sign*t))));
      });
    }
  }
  return cosine*sum.value();
}

/** Signed Neumann mutual inductance in H, excluding self or touching wires. */
export function mutualInductance(verticesA,verticesB,{panels=2}={}) {
  const a=polygon(verticesA), b=polygon(verticesB), total=accumulator();
  count(panels);
  for (const p of a) for (const q of b) {
    total.add((edgeIntegral(p,q,panels)+edgeIntegral(q,p,panels))/2);
  }
  return finite(factor*total.value());
}
