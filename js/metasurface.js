// TE reflection above a sheet at z=0, exp(+iωt). x,z,pitch in millimetres,
// frequency in GHz, angles and tangential E phases in degrees. Unit incidence.
import {abs2, add, cis, div, fft, mul, scale, sinc, sub} from './waves.js'

const tau = 2*Math.PI, rad = tau/360
export const tiles = 32, designWave = 299.792458/10

export function quantise(degrees, levels=0) {
  if (!Number.isFinite(degrees) || !Number.isSafeInteger(levels) || levels<0) {
    throw new RangeError('Use a finite phase and a non-negative integer number of levels')
  }
  const phase = levels ? Math.round((degrees%360)*levels/360)*360/levels : degrees
  return (phase%360+360)%360
}

// Freeze the mask at the design frequency when sweeping. Focus coordinates
// use millimetres. A positive phase cancels outward propagation delay.
export function design(kind, pitch, angle=0, x=0, z=120, levels=0) {
  if (![pitch,angle,x,z].every(Number.isFinite) || pitch<=0 || Math.abs(angle)>=90 ||
      (kind==='steer' && Math.abs(x)>90) || (['lens','split'].includes(kind) && z<=0)) {
    throw new RangeError('Invalid sheet pitch, angle or focus')
  }
  const s = Math.sin(angle*rad)
  return Array.from({length:tiles}, (_, j) => {
    const u = (j+.5-tiles/2)*pitch
    let phase
    switch (kind) {
      case 'mirror': phase = 0; break
      case 'twins': phase = j%4<2 ? 0 : 180; break
      case 'ramp': phase = -90*j; break
      case 'steer': phase = 360*u*(s-Math.sin(x*rad))/designWave; break
      case 'lens': case 'split': {
        const path = target => tau*(Math.hypot(u-target,z)+u*s-z)/designWave
        const a = cis(path(x)), b = kind==='split' ? add(a,cis(path(-x))) : a
        phase = Math.atan2(b[1],b[0])/rad
        break
      }
      default: throw new RangeError('Unknown sheet design')
    }
    return quantise(phase,levels)
  })
}

// Fourier transform of piecewise constant cells divided by aperture width.
// m is a real number of cycles across the aperture, with a positive kernel.
export function coefficient(values,m) {
  let re=0, im=0
  const n = values.length
  for (let j=0;j<n;j++) {
    const t = tau*m*((j+.5)/n-.5), c = Math.cos(t), s = Math.sin(t)
    const [a,b] = values[j]
    re += a*c-b*s
    im += a*s+b*c
  }
  return scale([re,im],sinc(Math.PI*m/n)/n)
}

function vertical(u) {
  const s = 1-u*u
  if (Math.abs(s)<1e-12) return [0,0]
  return s>0 ? [Math.sqrt(s),0] : [0,-Math.sqrt(-s)]
}

// Complex Gaussian elimination with partial pivoting, interleaved row storage.
function solve(matrix) {
  const n = matrix.length
  for (let j=0;j<n;j++) {
    let pivot=j, size=0
    for (let r=j;r<n;r++) {
      const row=matrix[r], d=row[2*j]**2+row[2*j+1]**2
      if (d>size) { pivot=r; size=d }
    }
    if (!(size>1e-22)) throw new RangeError('Singular sheet. Shift frequency or add loss.')
    const p=matrix[pivot]
    matrix[pivot]=matrix[j]; matrix[j]=p
    const a=p[2*j], b=p[2*j+1]
    for (let k=2*j;k<=2*n;k+=2) {
      const x=p[k], y=p[k+1]
      p[k]=(x*a+y*b)/size; p[k+1]=(y*a-x*b)/size
    }
    for (let i=0;i<n;i++) {
      if (i===j) continue
      const row=matrix[i], x=row[2*j], y=row[2*j+1]
      for (let k=2*j;k<=2*n;k+=2) {
        row[k]-=x*p[k]-y*p[k+1]
        row[k+1]-=x*p[k+1]+y*p[k]
      }
    }
  }
  return matrix.map(row=>[row[2*n],row[2*n+1]])
}

// Spectral Galerkin condition Z₀ Hx = (g + i b) Ey on an impenetrable
// sheet. Use the exact cell integrals for all retained coupling differences.
function coupled(sheet, M) {
  const {phases,loss,q0,mode}=sheet
  const loads=phases.map(p=>{
    const signed = quantise(p+180,0)-180
    return [loss,-Math.tan(Math.max(-165,Math.min(165,signed))*rad/2)]
  })
  const adm=Array.from({length:4*M+1},(_,j)=>coefficient(loads,j-2*M))
  const modes=Array.from({length:2*M+1},(_,j)=>mode(j-M))
  const rows=modes.map(({q},i)=>{
    const row=new Float64Array(2*(modes.length+1))
    for (let j=0;j<modes.length;j++) row.set(adm[i-j+2*M],2*j)
    row[2*i]+=q[0]; row[2*i+1]+=q[1]
    if (i===M) row[2*modes.length]=2*q0
    return row
  })
  // A uniform load never excites grazing or guided harmonics, even at a pole.
  const uniform=loads.every(y=>y[1]===loads[0][1])
  const e=uniform ? modes.map(({m})=>m===0 ? div([2*q0,0],add([q0,0],loads[0])) : [0,0])
    : solve(rows.map(r=>r.slice()))
  let residual=0, absorbed=0
  modes.forEach((o,i)=>{
    o.a=sub(e[i],[o.m===0?1:0,0])
    absorbed+=loss*abs2(e[i])/q0
    let r=[-rows[i][2*modes.length],0]
    for (let j=0;j<e.length;j++) r=add(r,mul(e[j],[rows[i][2*j],rows[i][2*j+1]]))
    residual=Math.max(residual,Math.hypot(...r)/(2*q0))
  })
  return {modes,absorbed,residual}
}

function sheetData({phases,pitch,frequency,angle=0,model='periodic',loss=0,cutoff=48}) {
  if (!Array.isArray(phases)||phases.length!==tiles||!phases.every(Number.isFinite)||
      !(pitch>=5&&pitch<=20&&frequency>=5&&frequency<=15&&Math.abs(angle)<=60&&
        loss>=0&&loss<=1&&[32,48,64,96].includes(cutoff))||
      ![pitch,frequency,angle,loss].every(Number.isFinite)||
      !['periodic','finite','coupled'].includes(model)) throw new RangeError('Invalid sheet parameters')
  const width=pitch*tiles, wave=299.792458/frequency, span=width/wave
  const s=Math.sin(angle*rad), q0=Math.cos(angle*rad)
  const values=phases.map(p=>cis(rad*quantise(p,0)))
  const mode=m=>{
    const u=s+m/span, q=vertical(u)
    return {m,u,q,angle:Math.abs(u)<=1+1e-12?Math.asin(Math.max(-1,Math.min(1,u)))/rad:null}
  }
  return {width,wave,span,s,q0,mode,values,phases,pitch,frequency,angle,loss,model,cutoff}
}

export function analyse(parameters) {
  const sheet=sheetData(parameters)
  const {span,q0,mode,s,values,model,cutoff}=sheet
  const orders=[]
  let reflected=0, diagnostics=null
  if (model==='finite') {
    // Midpoint integration in observation angle. One cosine is TE admittance,
    // the other the Jacobian d(sin θ)/dθ. Units are fraction per radian.
    const count=720
    for (let j=0;j<count;j++) {
      const theta=Math.PI*((j+.5)/count-.5), u=Math.sin(theta)
      const a=coefficient(values,(u-s)*span)
      const flux=span*Math.cos(theta)**2*abs2(a)/q0
      reflected+=flux*Math.PI/count
      orders.push({angle:theta/rad,a,flux})
    }
  } else {
    if (model==='coupled') {
      const fine=coupled(sheet,cutoff), coarse=coupled(sheet,Math.max(24,Math.floor(cutoff*2/3)))
      let change=0
      for (const o of fine.modes) {
        if (o.angle===null) continue
        const old=coarse.modes[o.m+(coarse.modes.length-1)/2]
        change=Math.max(change,Math.abs(abs2(o.a)-(old?abs2(old.a):0))*o.q[0]/q0)
        orders.push(o)
      }
      // A balanced truncated system can still omit propagating channels.
      let missingOpen=0
      for (let m=cutoff+1;m<=Math.ceil(2*span);m++) {
        if (mode(m).q[0]>0) missingOpen++
        if (mode(-m).q[0]>0) missingOpen++
      }
      diagnostics={...fine,change,missingOpen,coarse:(coarse.modes.length-1)/2}
    } else {
      const limit=Math.ceil(2*span)
      for (let m=-limit;m<=limit;m++) {
        const o=mode(m)
        if (o.angle!==null) orders.push({...o,a:coefficient(values,m)})
      }
    }
    for (const o of orders) {
      o.flux=o.q[0]*abs2(o.a)/q0
      reflected+=o.flux
    }
  }
  const peak=orders.reduce((best,p)=>best.flux>=p.flux?best:p)
  return {...sheet,orders,reflected,diagnostics,peak}
}

// Angular spectrum of reflected Ey. Periodic modes carry the Bloch phase.
// For a finite strip, pad to 4 widths to approximate the isolated spectrum.
// Rows progress from the sheet outwards. Columns start at the left edge.
export function field(sheet,height,rows=144) {
  if (!(height>0&&Number.isFinite(height)&&Number.isInteger(rows)&&rows>=2&&rows<=1024))
    throw new RangeError('Invalid field extent')
  const {span,s,values,wave,model,diagnostics}=sheet
  const pad=model==='finite'?4:1, cols=pad===4?256:512, n=cols*pad
  const re=new Float64Array(n), im=new Float64Array(n)
  const dr=new Float64Array(n), di=new Float64Array(n)
  const k=tau/wave, step=k*height/(rows-1)
  for (let i=0;i<n;i++) {
    const m=i<n/2?i:i-n
    if (i===n/2 || (diagnostics && Math.abs(m)>sheet.cutoff)) continue
    const t=m/pad
    const a=diagnostics?diagnostics.modes[m+sheet.cutoff].a:scale(coefficient(values,t),1/pad)
    const [qr,qi]=vertical(s+t/span)
    ;[re[i],im[i]]=mul(a,cis(Math.PI*t))
    dr[i]=Math.exp(step*qi)*Math.cos(step*qr)
    di[i]=-Math.exp(step*qi)*Math.sin(step*qr)
  }
  const real=new Float64Array(cols*rows), imag=new Float64Array(cols*rows)
  const carrier=Array.from({length:cols},(_,j)=>cis(-tau*s*span*(j/cols-.5)))
  for (let r=0;r<rows;r++) {
    const x=re.slice(), y=im.slice()
    fft(x,y)
    for (let j=0;j<cols;j++) {
      const [a,b]=carrier[j], i=r*cols+j
      real[i]=x[j]*a-y[j]*b
      imag[i]=y[j]*a+x[j]*b
    }
    for (let j=0;j<n;j++) {
      const v=re[j]*dr[j]-im[j]*di[j]
      im[j]=im[j]*dr[j]+re[j]*di[j]
      re[j]=v
    }
  }
  return {real,imag,cols,rows,height}
}
