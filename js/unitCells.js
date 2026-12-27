// SI dimensions, periodic x and y, sample normal +z. The cell pitch is
// determined by shape and spacing. Feed returned arrays to createVolume.
import {box,cylinder,subtract,voxelise} from './geometry.js'

const periodic=[true,true,false]
const positive=x=>Number.isFinite(x)&&x>0
const axis=a=>['x','y','z'].indexOf(a)

function cell({shape,spacing,center}) {
  if (!Array.isArray(shape)||shape.length!==3||!Array.from(shape).every(x=>Number.isSafeInteger(x)&&x>0)||
      !positive(spacing)) throw new RangeError('Use a positive spacing and 3D cell shape')
  const span=shape.map(n=>n*spacing)
  const c=center??span.map(x=>x/2)
  if (!Array.isArray(c)||c.length!==3||!Array.from(c).every((x,j)=>Number.isFinite(x)&&x>=0&&x<span[j]))
    throw new RangeError('Place the centre in the unit cell')
  return {shape,spacing,center:c,span}
}

function sample(grid,objects,features) {
  const {shape,spacing}=grid
  const snap=x=>Math.abs(x-Math.round(x))<=32*Number.EPSILON*Math.max(1,Math.abs(x))?Math.round(x):x
  const faces=[Math.floor(snap(Math.min(...objects.map(a=>a.solid.min[2]))/spacing)),
    Math.ceil(snap(Math.max(...objects.map(a=>a.solid.max[2]))/spacing))]
  if (faces[0]<0||faces[1]>shape[2]) throw new RangeError('Sample crosses a z boundary')
  const result=voxelise({shape,spacing,objects,periodic})
  const n=result.pec.length/3
  const pecEdges=[0,1,2].map(j=>result.pec.subarray(n*j,n*(j+1)).reduce((a,b)=>a+b,0))
  if (!pecEdges.some(Boolean)) throw new RangeError('No metal sampled. Refine the mesh.')
  return {...result,objects,faces,pecEdges,featureCells:Math.min(...features)/spacing}
}

/** Circular planar split ring. Default H along y excites the magnetic
 * dipole. The gap cuts the +z side of the ring, across x. */
export function splitRing({outerRadius,width,gap,thickness,normal='y',
  gapAxis=normal==='z'?'x':'z',...options}) {
  const g=cell(options),{center:c,span}=g
  const n=axis(normal),a=axis(gapAxis),b=3-n-a
  if (n<0||a<0||n===a||![outerRadius,width,gap,thickness].every(positive)||
      width>=outerRadius||gap>=2*(outerRadius-width))
    throw new RangeError('Use perpendicular axes and a single open annulus')
  const limits=c.map((_,j)=>j===n?thickness:2*outerRadius)
  const clearance=span.slice(0,2).map((x,j)=>x-limits[j])
  if (!clearance.every(positive)) throw new RangeError('Adjacent rings would touch')
  const annulus=radius=>cylinder(c,radius,thickness,normal)
  const lo=c.map((v,j)=>v-limits[j]),hi=c.map((v,j)=>v+limits[j])
  lo[a]=c[a]
  lo[b]=c[b]-gap/2
  hi[b]=c[b]+gap/2
  const ring=subtract(annulus(outerRadius),annulus(outerRadius-width),box(lo,hi))
  return sample(g,[{solid:ring,pec:true}],[width,gap,thickness,...clearance])
}

/** A continuous circular PEC wire along a periodic axis. radius is in m. */
export function wire({axis:direction='x',radius,...options}) {
  const g=cell(options),a=axis(direction)
  if (![0,1].includes(a)||!positive(radius)||2*radius>=g.span[1-a])
    throw new RangeError('Use an isolated wire along x or y')
  const c=g.center.slice()
  c[a]=g.span[a]/2
  const rod=cylinder(c,radius,g.span[a],direction)
  return sample(g,[{solid:rod,pec:true}],[2*radius,g.span[1-a]-2*radius])
}

/** Two PEC films perforated with the same rectangular hole. A continuous
 * dielectric of thickness separation lies between their inner faces. */
export function fishnet({aperture,thickness,separation,eps,...options}) {
  const g=cell(options),[x,y,z]=g.center,[lx,ly]=g.span
  if (!Array.isArray(aperture)||aperture.length!==2||
      !Array.from(aperture).every((d,j)=>positive(d)&&d<g.span[j])||
      ![thickness,separation,eps].every(positive))
    throw new RangeError('Use a smaller rectangular aperture and positive films and spacer')
  const [w,h]=aperture,z0=z-separation/2,z1=z+separation/2
  const plate=(a,b)=>box([x-lx/2,y-ly/2,a],[x+lx/2,y+ly/2,b])
  const hole=box([x-w/2,y-h/2,z0-thickness],[x+w/2,y+h/2,z1+thickness])
  const film=(a,b)=>({solid:subtract(plate(a,b),hole),pec:true})
  return sample(g,[film(z0-thickness,z0),{solid:plate(z0,z1),eps},film(z1,z1+thickness)],
    [thickness,separation,w,h,lx-w,ly-h])
}
