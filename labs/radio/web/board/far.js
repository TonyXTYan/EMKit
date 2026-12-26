import {at, nx, ny, nz, stride, C, cell} from './fdtd.js'

// Huygens surface in free space, between the board and the absorbing layer.
// Cyclic axes (d,b,c) give the outward normal sign*d and two tangents.
const size=[nx,ny,nz], offset=[1,nx,stride]
export function createSurface(margin=12) {
  const faces=[]
  for(let d=0;d<3;d++) for(const sign of [-1,1]) {
    const b=(d+1)%3, c=(d+2)%3
    const [da,db,dc]=[offset[d],offset[b],offset[c]]
    const nb=size[b]-2*margin, nc=size[c]-2*margin
    const r=sign*(size[d]/2-margin)
    const base=at(margin,margin,margin)+(sign>0 ? 2*r*da : 0)
    faces.push({d,b,c,da,db,dc,nb,nc,r,base,sign,data:new Float64Array(nb*nc*8)})
  }

  function add(f,step,omega,weight=1) {
    const E=[f.ex,f.ey,f.ez], G=[f.hx,f.hy,f.hz]
    // exp(+iωt). Magnetic samples are half a time step behind E.
    const er=weight*Math.cos(omega*step)/2, ei=-weight*Math.sin(omega*step)/2
    const gr=weight*Math.cos(omega*(step-.5))/4, gi=-weight*Math.sin(omega*(step-.5))/4
    for(const {b,c,da,db,dc,nb,nc,base,sign,data} of faces) {
      const eb=E[b], ec=E[c], gb=G[b], gc=G[c]
      let i=0
      for(let k=0;k<nc;k++) {
        let p=base+k*dc
        for(let j=0;j<nb;j++,p+=db) {
          // Interpolate tangential Yee samples to the same face centre.
          // J = n × (Z0 H), N = n × E. Interleave real and imaginary parts.
          const jb=-sign*(gc[p]+gc[p-da]+gc[p+dc]+gc[p-da+dc])
          const jc= sign*(gb[p]+gb[p-da]+gb[p+db]+gb[p-da+db])
          const nbE=-sign*(ec[p]+ec[p+db]), ncE=sign*(eb[p]+eb[p+dc])
          data[i++]+=jb*gr; data[i++]+=jb*gi
          data[i++]+=jc*gr; data[i++]+=jc*gi
          data[i++]+=nbE*er; data[i++]+=nbE*ei
          data[i++]+=ncE*er; data[i++]+=ncE*ei
        }
      }
    }
  }
  return {faces,add}
}

// Far-zone phase exp(+ik u·r'). The common area, range and DFT scale
// cancel in the power ratios. Restart the phase recurrence each row.
function project(faces,k,u,az,el) {
  let ar=0,ai=0,vr=0,vi=0
  for(const {d,b,c,nb,nc,r,data} of faces) {
    const delta=k*u[b], co=Math.cos(delta), si=Math.sin(delta)
    const start=k*(u[d]*r+u[c]*(.5-nc/2))+delta*(.5-nb/2)
    let br=0,bi=0,cr=0,ci=0,mr=0,mi=0,nr=0,ni=0,i=0
    for(let row=0;row<nc;row++) {
      const phase=start+k*u[c]*row
      let x=Math.cos(phase), y=Math.sin(phase)
      for(let col=0;col<nb;col++,i+=8) {
        br+=x*data[i]-y*data[i+1]; bi+=x*data[i+1]+y*data[i]
        cr+=x*data[i+2]-y*data[i+3]; ci+=x*data[i+3]+y*data[i+2]
        mr+=x*data[i+4]-y*data[i+5]; mi+=x*data[i+5]+y*data[i+4]
        nr+=x*data[i+6]-y*data[i+7]; ni+=x*data[i+7]+y*data[i+6]
        const next=x*co-y*si
        y=y*co+x*si; x=next
      }
    }
    // Project J_transverse + u × N on the two polarisation axes.
    ar+=br*az[b]+cr*az[c]+mr*el[b]+nr*el[c]
    ai+=bi*az[b]+ci*az[c]+mi*el[b]+ni*el[c]
    vr+=br*el[b]+cr*el[c]-mr*az[b]-nr*az[c]
    vi+=bi*el[b]+ci*el[c]-mi*az[b]-ni*az[c]
  }
  const power=ar*ar+ai*ai+vr*vr+vi*vi
  const circularity=power ? Math.min(1,2*Math.abs(ar*vi-ai*vr)/power) : 0
  return {power,axialRatio:circularity ? (1+Math.sqrt(1-circularity**2))/circularity : Infinity}
}

export function farPattern({faces},frequency,nAz=72,nEl=37) {
  const k=2*Math.PI*frequency*1e9*cell/C
  const power=new Float64Array(nAz*nEl), axialRatio=new Float64Array(power.length)
  const half=Math.PI/2, step=Math.PI/(nEl-1)
  let mean=0,peak=0,peakAz=0,peakEl=0
  for(let e=0;e<nEl;e++) {
    const el=step*e-half, se=Math.sin(el), ce=Math.cos(el)
    // Exact solid angle of each latitude band, including the two caps.
    const weight=(Math.sin(Math.min(half,el+step/2))-Math.sin(Math.max(-half,el-step/2)))/(2*nAz)
    for(let a=0;a<nAz;a++) {
      const az=2*Math.PI*a/nAz, sa=Math.sin(az), ca=Math.cos(az), i=e*nAz+a
      const p=project(faces,k,[sa*ce,ca*ce,se],[ca,-sa,0],[-sa*se,-ca*se,ce])
      power[i]=p.power; axialRatio[i]=p.axialRatio
      mean+=p.power*weight
      if(p.power>peak) {
        peak=p.power
        peakAz=e===0||e===nEl-1 ? 0 : a*360/nAz
        peakEl=e*180/(nEl-1)-90
      }
    }
  }
  if(!(peak>1e-24 && Number.isFinite(mean))) throw new Error('No measurable radiation. Check the feed and copper layout.')
  for(let i=0;i<power.length;i++) power[i]/=peak
  return {power,axialRatio,nAz,nEl,directivity:peak/mean,peakAz,peakEl}
}
