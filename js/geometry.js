// Cartesian SI geometry for a staggered Yee lattice. Coordinates are measured
// from the lower grid corner. The x index changes fastest inside each component.
const positive=x=>x>0&&Number.isFinite(x)
const vector=(p,n=3,valid=Number.isFinite)=>Array.isArray(p)&&p.length===n&&Array.from(p).every(valid)
const size=n=>Number.isSafeInteger(n)&&n>0
const idx=axis=>{
  const i=['x','y','z'].indexOf(axis)
  if (i<0) throw new RangeError('Use an x, y or z axis')
  return i
}
const tolerance=16*Number.EPSILON
const near=(a,b)=>Math.abs(a-b)<=tolerance*Math.max(Math.abs(a),Math.abs(b))
const before=(a,b)=>a<b&&!near(a,b)
const inside=(x,a,b)=>!before(x,a)&&before(x,b)
const snap=x=>near(x,Math.round(x))?Math.round(x):x
const limits=(points,fn)=>points[0].map((_,j)=>points.reduce((v,p)=>fn(v,p[j]),points[0][j]))

/** A user-supplied membership function with finite conservative bounds. */
export function solid(min,max,contains) {
  if (!vector(min)||!vector(max)||!min.every((v,j)=>v<max[j])||typeof contains!=='function')
    throw new RangeError('Use increasing bounds and a membership function')
  return Object.freeze({min:Object.freeze(min.slice()),max:Object.freeze(max.slice()),contains})
}

export function box(min,max) {
  const lo=min?.slice(),hi=max?.slice()
  return solid(lo,hi,(x,y,z)=>inside(x,lo[0],hi[0])&&inside(y,lo[1],hi[1])&&inside(z,lo[2],hi[2]))
}

function round(center,radius,axis,height) {
  if (!vector(center)||!positive(radius)||!positive(height)) throw new RangeError('Invalid centre or radius')
  const half=center.map((_,j)=>j===axis?height/2:radius)
  const lo=center.map((v,j)=>v-half[j]),hi=center.map((v,j)=>v+half[j])
  const [a,b,c]=center
  const radialTol=tolerance*Math.max(radius,...center.map((v,j)=>j===axis?0:Math.abs(v)))/radius
  return solid(lo,hi,(x,y,z)=>{
    if (axis>=0&&!inside(axis===0?x:axis===1?y:z,lo[axis],hi[axis])) return false
    const dx=axis===0?0:(x-a)/radius,dy=axis===1?0:(y-b)/radius,dz=axis===2?0:(z-c)/radius
    return dx*dx+dy*dy+dz*dz<=1+radialTol
  })
}

export const sphere=(center,radius)=>round(center,radius,-1,radius)
export const cylinder=(center,radius,height,axis='z')=>round(center,radius,idx(axis),height)

function checked(s) {
  if (!s||typeof s.contains!=='function'||!vector(s.min)||!vector(s.max)||
      !s.min.every((x,j)=>x<s.max[j])) throw new RangeError('Invalid bounded solid')
  return s
}

export function union(...parts) {
  const p=parts.map(checked)
  if (!p.length) throw new RangeError('Empty union')
  return solid(limits(p.map(s=>s.min),Math.min),limits(p.map(s=>s.max),Math.max),
    (x,y,z)=>p.some(s=>s.contains(x,y,z)))
}

export function intersect(first,...others) {
  const a=checked(first),b=others.map(checked)
  return solid(a.min,a.max,(x,y,z)=>a.contains(x,y,z)&&b.every(s=>s.contains(x,y,z)))
}

export function subtract(first,...others) {
  const a=checked(first),b=others.map(checked)
  return solid(a.min,a.max,(x,y,z)=>a.contains(x,y,z)&&!b.some(s=>s.contains(x,y,z)))
}

/** Positive right-handed rotation about an axis through the supplied point. */
export function rotate(part,angle,axis='z',center=[0,0,0]) {
  const a=checked(part),k=idx(axis),i=(k+1)%3,j=(k+2)%3
  if (!Number.isFinite(angle)||!vector(center)) throw new RangeError('Invalid rotation')
  const trig=x=>Math.abs(x)<tolerance?0:x
  const c=trig(Math.cos(angle)),s=trig(Math.sin(angle)),u=center[i],v=center[j]
  function turn(p,t) {
    const x=p[i]-u,y=p[j]-v
    p[i]=u+c*x-t*y
    p[j]=v+t*x+c*y
    return p
  }
  const corners=Array.from({length:8},(_,m)=>turn(a.min.map((x,l)=>m&(1<<l)?a.max[l]:x),s))
  return solid(limits(corners,Math.min),limits(corners,Math.max),
    (x,y,z)=>a.contains(...turn([x,y,z],-s)))
}

/** Extrude a simple XY polygon over the half-open interval [z0,z1). */
export function extrude(points,z0,z1) {
  if (!Array.isArray(points)||points.length<3||!Array.from(points).every(p=>vector(p,2)))
    throw new RangeError('Expected a polygon in the xy plane')
  const p=points.map(q=>q.slice())
  let area=0
  for (let j=0;j<p.length;j++) {
    const [a,b]=p[j], [d,e]=p[(j+1)%p.length]
    area+=(a-p[0][0])*(e-p[0][1])-(b-p[0][1])*(d-p[0][0])
  }
  if (!Number.isFinite(area)||area===0) throw new RangeError('Degenerate polygon')
  return solid([...limits(p,Math.min),z0],[...limits(p,Math.max),z1],(x,y,z)=>{
    if (!inside(z,z0,z1)) return false
    let odd=false
    for (let j=0,k=p.length-1;j<p.length;k=j++) {
      const [a,b]=p[k],[d,e]=p[j]
      if (before(y,b)!==before(y,e)&&before(x,a+(d-a)*((y-b)/(e-b)))) odd=!odd
    }
    return odd
  })
}

function grid(shape,h,periodic) {
  if (!vector(shape,3,size)||!positive(h)||!shape.every(n=>positive(n*h))||
      !vector(periodic,3,b=>typeof b==='boolean')) throw new RangeError('Invalid Yee lattice')
  const n=shape[0]*shape[1]*shape[2]
  if (!Number.isSafeInteger(n)||3*n>0xffffffff) throw new RangeError('Lattice size exceeds index range')
  return n
}

function stamp({shape,spacing:h,periodic},s,component,magnetic,target,value,pec,clamp) {
  const [nx,ny,nz]=shape
  const shift=shape.map((_,j)=>(j===component)!==magnetic ? .5 : 0)
  const first=s.min.map((x,j)=>Math.ceil(snap(x/h-shift[j])))
  const last=s.max.map((x,j)=>Math.floor(snap(x/h-shift[j])))
  for(let j=0;j<3;j++) {
    if (!periodic[j]) {
      first[j]=Math.max(0,first[j])
      last[j]=Math.min(shape[j]-1,last[j])
    }
    if (![first[j],last[j]].every(Number.isSafeInteger))
      throw new RangeError('Solid outside resolvable lattice coordinates')
  }
  const [a,b,c]=shift, offset=component*nx*ny*nz
  for(let k=first[2];k<=last[2];k++) {
    const z=(k+c)*h,row=offset+nx*ny*((k%nz+nz)%nz)
    for(let j=first[1];j<=last[1];j++) {
      const y=(j+b)*h,base=row+nx*((j%ny+ny)%ny)
      for(let i=first[0];i<=last[0];i++) {
        if (!s.contains((i+a)*h,y,z)) continue
        const q=base+(i%nx+nx)%nx
        target[q]=value
        if (pec) pec[q]=clamp
      }
    }
  }
}

const open=[false,false,false]

/** Component-major mask for a dispersive pole or a custom diagnostic. */
export function voxelMask({shape,spacing,periodic=open,solid:s,magnetic=false}) {
  const n=grid(shape,spacing,periodic)
  if (typeof magnetic!=='boolean') throw new RangeError('Expected magnetic flag')
  const mask=new Uint8Array(3*n)
  for (let a=0;a<3;a++) stamp({shape,spacing,periodic},checked(s),a,magnetic,mask,1)
  return mask
}

function material({eps=1,mu=1,pec=false}) {
  const triple=x=>positive(x)?[x,x,x]:x
  const e=triple(eps),m=triple(mu)
  if (!vector(e,3,positive)||!vector(m,3,positive)||typeof pec!=='boolean')
    throw new RangeError('Use positive relative coefficients and a Boolean conductor flag')
  return {e,m,pec}
}

/** Paint objects in list order. Each replaces all coefficients of the
 * previous material at covered samples. Electric and magnetic masks
 * are sampled at different physical positions on the Yee lattice. */
export function voxelise({shape,spacing,objects=[],periodic=open,background={}}) {
  const n=grid(shape,spacing,periodic),medium=material(background)
  if (!Array.isArray(objects)) throw new RangeError('Expected ordered material objects')
  const eps=new Float64Array(3*n),mu=new Float64Array(3*n),pec=new Uint8Array(3*n)
  const g={shape,spacing,periodic}
  for(let a=0;a<3;a++) {
    eps.fill(medium.e[a],a*n,(a+1)*n)
    mu.fill(medium.m[a],a*n,(a+1)*n)
  }
  pec.fill(+medium.pec)
  for (const obj of objects) {
    const s=checked(obj.solid),m=material(obj)
    for (let a=0;a<3;a++) {
      stamp(g,s,a,false,eps,m.e[a],pec,+m.pec)
      stamp(g,s,a,true,mu,m.m[a])
    }
  }
  return {shape:shape.slice(),spacing,eps,mu,pec}
}

// STL has no standard length unit. Keep the boundary mesh and sample its
// interior by +x scan lines. Cache the current row for the Yee rasteriser.
function readFacets(data) {
  if (typeof data!=='string') {
    const bytes=data instanceof ArrayBuffer?new Uint8Array(data):ArrayBuffer.isView(data)?
      new Uint8Array(data.buffer,data.byteOffset,data.byteLength):null
    if (!bytes) throw new TypeError('Expected STL text or bytes')
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    const count=bytes.length>=84?view.getUint32(80,true):0
    // Some binary writers start the 80-byte header with the word solid.
    if (bytes.length===84+50*count) return Array.from({length:count},(_,j)=>
      Array.from({length:3},(_,k)=>[0,1,2].map(l=>view.getFloat32(96+50*j+12*k+4*l,true))))
    data=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  }
  const lines=data.trim().split(/\r\n?|\n/).map(x=>x.trim()).filter(Boolean)
  if (!/^solid(?:\s|$)/i.test(lines[0])||!/^endsolid(?:\s|$)/i.test(lines.at(-1)))
    throw new RangeError('Missing STL header or footer')
  const tokens=lines.slice(1,-1).join(' ').toLowerCase().split(/\s+/)
  let j=0
  function take(word) {
    if (tokens[j++]!==word) throw new RangeError('Malformed ASCII STL facet')
  }
  function triple() {
    const v=tokens.slice(j,j+3).map(Number)
    if (!vector(v)) throw new RangeError('Invalid STL vector')
    j+=3
    return v
  }
  const faces=[]
  while (j<tokens.length) {
    take('facet');take('normal');triple()
    take('outer');take('loop')
    faces.push([0,1,2].map(()=>{take('vertex');return triple()}))
    take('endloop');take('endfacet')
  }
  return faces
}

// Signed edge functions on the yz projection. The half-open tie rule
// assigns a common diagonal to just one triangle and tangencies in pairs.
function side(a,b,y,z) {
  const u=(b[1]-a[1])*(z-a[2]),v=(b[2]-a[2])*(y-a[1])
  return Math.abs(u-v)<=tolerance*(Math.abs(u)+Math.abs(v))?0:u-v
}
function owned(a,b,t) {
  return t>0||(t===0&&(b[2]<a[2]||(a[2]===b[2]&&b[1]>a[1])))
}

function scanTree(facets) {
  const lo=limits(facets.map(f=>f.min),Math.min),hi=limits(facets.map(f=>f.max),Math.max)
  let visit
  if (facets.length>12) {
    const k=hi[1]-lo[1]>hi[2]-lo[2]?1:2,m=Math.floor(facets.length/2)
    facets.sort((a,b)=>(a.min[k]+a.max[k])-(b.min[k]+b.max[k]))
    const left=scanTree(facets.slice(0,m)),right=scanTree(facets.slice(m))
    visit=(y,z,x)=>{left(y,z,x);right(y,z,x)}
  } else visit=(y,z,x)=>{
    for(const {a,b,c,area} of facets) {
      const u=side(b,c,y,z),v=side(c,a,y,z),w=side(a,b,y,z)
      if (owned(b,c,u)&&owned(c,a,v)&&owned(a,b,w))
        x.push(a[0]+(v/area)*(b[0]-a[0])+(w/area)*(c[0]-a[0]))
    }
  }
  return (y,z,x)=>{
    if (y>=lo[1]&&y<=hi[1]&&z>=lo[2]&&z<=hi[2]) visit(y,z,x)
  }
}

/** Convert a closed, non-self-intersecting triangle boundary into a solid.
 * scale is metres per file unit. offset is applied afterwards in metres. */
export function stl(data,{scale=1,offset=[0,0,0]}={}) {
  if (!positive(scale)||!vector(offset)) throw new RangeError('Invalid STL transform')
  const edges=new Map(),ids=new Map(),faces=new Set(),vertices=[],facets=[]
  function vertex(v) {
    const p=v.map((x,j)=>x*scale+offset[j])
    if (!vector(p)) throw new RangeError('Non-finite STL vertex')
    const key=p.join(',')
    if (!ids.has(key)) {
      ids.set(key,vertices.length)
      vertices.push(p)
    }
    return ids.get(key)
  }
  for(const face of readFacets(data)) {
    const tri=face.map(vertex)
    const id=tri.slice().sort((a,b)=>a-b).join(',')
    if (faces.has(id)) throw new RangeError('Duplicate STL facet')
    faces.add(id)
    for(let j=0;j<3;j++) {
      const a=tri[j],b=tri[(j+1)%3]
      const key=a<b?a+','+b:b+','+a
      edges.set(key,(edges.get(key)??0)+1)
    }
    const [a,b,c]=tri.map(i=>vertices[i])
    const u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i])
    const area=side(a,b,c[1],c[2])
    if (!positive(Math.hypot(area,u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])))
      throw new RangeError('Degenerate STL triangle')
    if (area!==0) facets.push({a,b:area>0?b:c,c:area>0?c:b,area:Math.abs(area),
      min:limits([a,b,c],Math.min),max:limits([a,b,c],Math.max)})
  }
  if (!facets.length||Array.from(edges.values()).some(n=>n!==2))
    throw new RangeError('STL mesh must be closed with two faces per edge')
  const scan=scanTree(facets)
  let lastY,lastZ,hits
  return solid(limits(vertices,Math.min),limits(vertices,Math.max),(x,y,z)=>{
    if (y!==lastY||z!==lastZ) {
      hits=[]
      scan(y,z,hits)
      if (hits.length%2) throw new RangeError('Unpaired STL crossing')
      hits.sort((a,b)=>a-b)
      lastY=y
      lastZ=z
    }
    let lo=0,hi=hits.length
    while(lo<hi) {
      const m=Math.floor((lo+hi)/2)
      if (before(x,hits[m])) hi=m
      else lo=m+1
    }
    return lo%2===1
  })
}

function binaryMask(mask,pixels) {
  if (!vector(pixels,2,size)||!(mask instanceof Uint8Array)||mask.length!==pixels[0]*pixels[1]||
      !mask.every(x=>x<=1)) throw new RangeError('Expected a binary x-contiguous PCB mask')
  return mask.slice()
}

/** Physical stack, bottom to top. A layer covers the board rectangle,
 * an x-contiguous mask, or a union of board-local XY polygons. */
export function pcb({origin=[0,0,0],size:extent,pixels,layers,vias=[]}) {
  if (!vector(origin)||!vector(extent,2,positive)||!Array.isArray(layers)||!layers.length||
      !Array.isArray(vias)) throw new RangeError('Invalid PCB stack')
  const [x,y,bottom]=origin,[w,h]=extent
  let z=bottom
  const parts=layers.map(({thickness,mask,polygons,pec=false,eps=1,mu=1})=>{
    if (!positive(thickness)||(mask!==undefined&&polygons!==undefined))
      throw new RangeError('Use positive PCB layers with one pattern each')
    const a=z,b=z+thickness,lo=[x,y,a],hi=[x+w,y+h,b]
    z=b
    let s=box(lo,hi)
    if (mask!==undefined) {
      const bits=binaryMask(mask,pixels),[nx,ny]=pixels
      s=solid(lo,hi,(u,v,t)=>{
        const i=Math.floor(snap((u-x)/w*nx)),j=Math.floor(snap((v-y)/h*ny))
        return i>=0&&i<nx&&j>=0&&j<ny&&inside(t,a,b)&&bits[i+nx*j]===1
      })
    } else if (polygons!==undefined) {
      if (!Array.isArray(polygons)||!polygons.length) throw new RangeError('Missing PCB polygons')
      const paths=polygons.map(p=>extrude(p.map(([u,v])=>[u+x,v+y]),a,b))
      s=intersect(s,union(...paths))
    }
    material({pec,eps,mu})
    return {solid:s,pec,eps,mu}
  })
  for (const {center,radius,drill=0} of vias) {
    if (!vector(center,2)||!positive(radius)||!Number.isFinite(drill)||drill<0||drill>=radius||
        !center.every((v,j)=>v>=radius&&v<=extent[j]-radius)) throw new RangeError('Invalid through via')
    const c=[x+center[0],y+center[1],(bottom+z)/2]
    parts.push({solid:cylinder(c,radius,z-bottom),pec:true})
    if (drill>0) parts.push({solid:cylinder(c,drill,z-bottom),eps:1})
  }
  return parts
}

/** Convert a decoded EMKit PCB workbench board to a 3D Yee lattice.
 * Copper pixels constrain their four perimeter edges. A via occupies
 * the z edges at its node. Offset is an integer grid translation. */
export function boardVolume({board,shape=[88,72,40],spacing=.002,
  pixels=[56,40],offset=[16,16,16]}) {
  const {layers,er,ground,metal,back,inner=[],vias}=board
  if (!vector(pixels,2,size)||!vector(offset,3,n=>Number.isSafeInteger(n)&&n>=0)||
      !size(layers)||!positive(er)||typeof ground!=='boolean'||!Array.isArray(inner)||
      inner.length>=layers||board.volume===false) throw new RangeError('Invalid volume board')
  const n=grid(shape,spacing,open)
  const [w,h]=pixels,[i,j,k]=offset,[nx,ny,nz]=shape
  if (i+w>=nx||j+h>=ny||k+layers>=nz) throw new RangeError('Board perimeter outside grid')
  const top=binaryMask(metal,pixels),base=back===undefined?null:binaryMask(back,pixels)
  const copper=inner.map(m=>binaryMask(m,pixels))
  const pins=vias===undefined?null:binaryMask(vias,pixels)
  const result=voxelise({shape,spacing}),{eps,pec}=result
  for(let z=0;z<=layers;z++) for(let y=0;y<=h;y++) for(let x=0;x<=w;x++) {
    const p=x+w*y,r=i+x+nx*(j+y+ny*(k+z))
    const fx=x===0||x===w ? .5 : 1,fy=y===0||y===h ? .5 : 1,fz=z===0||z===layers ? .5 : 1
    const sheet=z===0?base:z===layers?top:copper[z-1]
    const plane=z===0&&ground
    if (x<w) {
      eps[r]=1+(er-1)*fy*fz
      if (plane||(sheet&&((y<h&&sheet[p])||(y>0&&sheet[p-w])))) pec[r]=1
    }
    if (y<h) {
      eps[n+r]=1+(er-1)*fx*fz
      if (plane||(sheet&&((x<w&&sheet[p])||(x>0&&sheet[p-1])))) pec[n+r]=1
    }
    if (z<layers) {
      eps[2*n+r]=1+(er-1)*fx*fy
      if (x<w&&y<h&&pins?.[p]) pec[2*n+r]=1
    }
  }
  return {...result,faces:[k,k+layers]}
}
