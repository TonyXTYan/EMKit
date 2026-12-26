import {wasmLattice} from '../wasm.js'

// Yee lattice. The electric edge (i,j,k) starts at the node (i,j,k).
// H is stored in electric units (Z0 H) at the positive face centres.
// Unit material permeability. Array order is z, y, x (x contiguous).
export const C = 299792458
export const S = 0.55
export const cell = 0.002
export const dt = S * cell / C
export const nx = 88, ny = 72, nz = 40, stride = nx * ny
export const inset = 16, width = nx - 2*inset, height = ny - 2*inset, bottom = 16
export const at = (x,y,z=0) => x + nx*y + stride*z

// Electric tangential edges inside a conducting sheet are clamped to zero.
// In a TMz run Ex, Ey, Hz vanish and the structure is invariant along z.
export function lattice(volume=true, sponge=10, fast=false) {
  const depth = volume ? nz : 1, size = stride * depth
  const simd = fast && wasmLattice(volume,nx,ny,nz,S)
  const [ex,ey,ez,hx,hy,hz,damping,ax,ay,az] =
    simd ? simd.fields : Array.from({length:10},()=>new Float32Array(size))
  const end = volume ? size-stride : size
  const start = volume ? stride : 0
  for (let k=0; k<depth; k++) for (let j=0; j<ny; j++) for (let i=0; i<nx; i++) {
    const p = at(i,j,k)
    const distance = Math.min(i,nx-1-i,j,ny-1-j,volume ? Math.min(k,nz-1-k) : Infinity)
    // Graded, equal attenuation of E and H in the outer cells. The edges
    // terminate on zero fields. There is no wrap to the opposite edge.
    damping[p] = distance < sponge ? Math.exp(-.55*(1-distance/sponge)**3) : 1
  }
  ax.fill(S); ay.fill(S); az.fill(S)
  function tick3() {
    for (let row=start; row<end; row+=stride) {
      for (let j=row+nx; j<row+stride-nx; j+=nx) {
        for (let i=j+1; i<j+nx-1; ++i) {
          const d=damping[i]
          hx[i]=d*(hx[i]+S*((ey[i+stride]-ey[i])-(ez[i+nx]-ez[i])))
          hy[i]=d*(hy[i]+S*((ez[i+1]-ez[i])-(ex[i+stride]-ex[i])))
          hz[i]=d*(hz[i]+S*((ex[i+nx]-ex[i])-(ey[i+1]-ey[i])))
        }
      }
    }
    for (let row=start; row<end; row+=stride) {
      for (let j=row+nx; j<row+stride-nx; j+=nx) {
        for (let i=j+1; i<j+nx-1; ++i) {
          const d=damping[i]
          ex[i]=d*(ex[i]+ax[i]*((hz[i]-hz[i-nx])-(hy[i]-hy[i-stride])))
          ey[i]=d*(ey[i]+ay[i]*((hx[i]-hx[i-stride])-(hz[i]-hz[i-1])))
          ez[i]=d*(ez[i]+az[i]*((hy[i]-hy[i-1])-(hx[i]-hx[i-nx])))
        }
      }
    }
  }
  function tick2() {
    for (let j=nx; j<stride-nx; j+=nx) for (let i=j+1; i<j+nx-1; ++i) {
      hx[i]=damping[i]*(hx[i]-S*(ez[i+nx]-ez[i]))
      hy[i]=damping[i]*(hy[i]+S*(ez[i+1]-ez[i]))
    }
    for (let j=nx; j<stride-nx; j+=nx) for (let i=j+1; i<j+nx-1; ++i) {
      ez[i]=damping[i]*(ez[i]+az[i]*((hy[i]-hy[i-1])-(hx[i]-hx[i-nx])))
    }
  }
  return {ex,ey,ez,hx,hy,hz,ax,ay,az,damping,backend:simd?'wasm-simd':'js',step:simd?simd.step:volume?tick3:tick2}
}

// A vertical gap must not overwrite a via. In TMz, a line source must
// avoid the top mask. The positive rim is always open to a 3D gap.
export function feedPoint({feed,volume,metal,vias}){
  const [u,v] = feed
  const blocked=volume?vias:metal
  if(!blocked?.[u+v*width])return [u+inset,v+inset]
  let best=Infinity, pin
  const first=volume?0:-1
  for(let y=first;y<=height;y++)for(let x=first;x<=width;x++){
    if(x>=0&&x<width&&y>=0&&y<height&&blocked[x+y*width])continue
    const d=(x-u)**2+(y-v)**2
    if(d<best){best=d;pin=[x+inset,y+inset]}
  }
  return pin
}

export function boardSolver(board,fast=false) {
  const {volume,metal,er,layers,ground,frequency,pulse,back,inner,vias} = board
  const f = lattice(volume,10,fast)
  const top = volume ? bottom+layers : 0
  for (let y=0; y<=height; y++) for (let x=0; x<=width; x++) {
    const i = x+inset, j = y+inset, p = x+y*width
    if (!volume) {
      if (x<width && y<height) f.az[at(i,j)] = metal[p] ? 0 : S/er
      continue
    }
    for (let z=bottom; z<=top; z++) {
      const n=at(i,j,z)
      // Sample permittivity at edge centres, averaging the media on an
      // interface. Each square of copper owns all four bounding edges.
      const fillX=x===0||x===width ? .5 : 1
      const fillY=y===0||y===height ? .5 : 1
      const fillZ=z===bottom||z===top ? .5 : 1
      const lower=z===bottom&&ground
      const sheet=z===top?metal:z===bottom?back:inner?.[z-bottom-1]
      const copperX=sheet&&((y<height&&sheet[p])||(y>0&&sheet[p-width]))
      const copperY=sheet&&((x<width&&sheet[p])||(x>0&&sheet[p-1]))
      if (x<width) f.ax[n]=lower||copperX ? 0 : S/(1+(er-1)*fillY*fillZ)
      if (y<height) f.ay[n]=lower||copperY ? 0 : S/(1+(er-1)*fillX*fillZ)
      // A via spans all vertical edges at its node, never the air above
      // the foil. The outermost x/y nodes cannot wrap to the next row.
      if (z<top) f.az[n]=x<width&&y<height&&vias?.[p] ? 0 : S/(1+(er-1)*fillX*fillY)
    }
  }
  const drive = at(...feedPoint(board),volume?bottom:0)
  const length = volume ? layers : 1
  let steps=0
  function voltage(step) {
    const cycles=step * dt * frequency * 1e9
    // A smooth two-cycle rise or a Gaussian-windowed sine burst. Impose
    // one volt across the gap (2D uses a single-cell line excitation).
    const envelope=pulse ? Math.exp(-(((cycles-2.5)/.85)**2)) : Math.sin(Math.PI/4*Math.min(2,cycles))**2
    return envelope*Math.sin(2*Math.PI*cycles)
  }
  function advance() {
    f.step()
    const v=voltage(++steps)
    for (let k=0;k<length;k++) f.ez[drive+k*stride]=v/(cell*length)
    return v
  }
  function read(probe,level) {
    return f.ez[at(probe[0],probe[1],volume?top+level:0)]
  }
  function planes(probe,level) {
    const start=volume ? (top+level)*stride : 0
    const xy=f.ez.slice(start,start+stride)
    const xz=new Float32Array(volume ? nx*nz : 0)
    if (volume) for(let z=0;z<nz;z++) {
      const p=at(0,probe[1],z)
      xz.set(f.ez.subarray(p,p+nx),z*nx)
    }
    return {xy,xz}
  }
  return {voltage,advance,read,planes,top,fields:f,backend:f.backend,get steps(){return steps}}
}
