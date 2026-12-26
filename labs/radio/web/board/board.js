import {nx,ny,width,height} from './fdtd.js'

export const designs = {
  array:'Patch pair', cubesat:'Clipped patch', meander:'Meander line', patch:'Four patches',
  vivaldi:'Tapered slot', loop:'Square spiral', dipole:'Split dipole', empty:'Bare substrate'
}
export function stroke(metal,from,to,radius,ink) {
  const dx=to[0]-from[0],dy=to[1]-from[1]
  const n=Math.max(Math.abs(dx),Math.abs(dy),1)
  for(let i=0;i<=n;i++){
    const u=Math.round(from[0]+i*dx/n),v=Math.round(from[1]+i*dy/n)
    for(let y=v-radius;y<=v+radius;y++)for(let x=u-radius;x<=u+radius;x++)
      if(x>=0&&y>=0&&x<width&&y<height)metal[x+width*y]=ink
  }
}

export function preset(id='array') {
  if(!Object.hasOwn(designs,id))throw new RangeError('Unknown board')
  const metal=new Uint8Array(width*height)
  const b={id,metal,volume:true,er:3.5,frequency:3.5,layers:2,ground:true,pulse:false,
    feed:[28,4],probe:[56,44],level:2}
  function fill(x,y,w,h,ink=1){
    for(let j=y;j<y+h;j++)metal.fill(ink,j*width+x,j*width+x+w)
  }
  function line(...points){
    for(let i=1;i<points.length;i++)stroke(metal,points[i-1],points[i],0,1)
  }
  switch(id) {
    case 'array':
      for(const x of [6,34]){
        fill(x,18,16,13)
        fill(x+7,11,2,8)
        fill(x+5,18,2,4,0);fill(x+9,18,2,4,0)
      }
      fill(13,10,30,2);fill(27,3,2,8);fill(26,2,4,4)
      break
    case 'cubesat':
      b.er=4.3;b.frequency=2.45;b.feed=[28,16];b.probe=[50,44]
      fill(19,11,19,19)
      for(let j=0;j<4;j++){fill(19,11+j,4-j,1,0);fill(34+j,29-j,4-j,1,0)}
      break
    case 'meander':
      b.frequency=1.6;b.feed=[10,6];b.probe=[60,42];b.ground=false
      fill(8,4,5,5)
      for(let i=0;i<6;i++){
        const x=10+i*7,y=i%2?11:31
        fill(x,10,2,22)
        if(i<5)fill(x,y-1,9,2)
      }
      fill(10,6,2,5)
      break
    case 'patch':
      b.frequency=5.8;b.feed=[28,20];b.probe=[57,48]
      for(const x of [10,36])for(const y of [5,27])fill(x,y,10,8)
      for(const x of [15,41])line([x,12],[x,27])
      line([15,20],[41,20]);fill(27,19,3,3)
      break
    case 'loop':
      b.frequency=1.2;b.feed=[28,20];b.probe=[45,48]
      line([28,20],[32,20],[32,24],[24,24],[24,16],[36,16],[36,28],[20,28],
        [20,12],[40,12],[40,32],[16,32],[16,8],[44,8],[44,36],[12,36],[12,4],[48,4])
      break
    case 'vivaldi':
      b.ground=false;b.frequency=5.5;b.feed=[28,9];b.probe=[44,56]
      for(let j=4;j<38;j++){
        const gap=Math.round(.85*Math.exp((j-5)/10.8))
        fill(6,j,22-gap,1);fill(28+gap,j,22-gap,1)
      }
      fill(24,4,8,4,0)
      break
    case 'dipole':
      b.ground=false;b.frequency=2.45;b.er=1;b.feed=[28,19];b.probe=[44,48]
      fill(12,19,15,2);fill(29,19,15,2)
      break
  }
  return b
}

const integer=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi
function point(p,x,y,pad=0){
  return Array.isArray(p)&&p.length===2&&integer(p[0],pad,x-1-pad)&&integer(p[1],pad,y-1-pad)
}
export function validate(b) {
  if(!b||!Object.hasOwn(designs,b.id)||!point(b.feed,width,height)||!point(b.probe,nx,ny,1)
    ||!integer(b.layers,1,4)||!integer(b.level,0,9)
    ||!Number.isFinite(b.er)||b.er<1||b.er>6
    ||!Number.isFinite(b.frequency)||b.frequency<.5||b.frequency>6
    ||[b.volume,b.ground,b.pulse].some(v=>typeof v!=='boolean')
    ||!(b.metal instanceof Uint8Array)||b.metal.length!==width*height||b.metal.some(v=>v>1))
    throw new RangeError('Invalid board or excitation')
  return b
}

// One bit per cell. Share the experiment, never the running field arrays.
export function encode(b){
  validate(b)
  let bits=''
  for(let i=0;i<b.metal.length;i+=8){
    let byte=0
    for(let k=0;k<8;k++)byte|=b.metal[i+k]<<k
    bits+=String.fromCharCode(byte)
  }
  return JSON.stringify({...b,metal:btoa(bits),version:1})
}
export function decode(text) {
  if(typeof text!=='string'||text.length>4096)throw new RangeError('Board file is too large')
  const obj=JSON.parse(text)
  if(obj?.version!==1||typeof obj.metal!=='string')throw new RangeError('Expected a version 1 board')
  const bytes=atob(obj.metal)
  if(bytes.length!==width*height/8)throw new RangeError('Wrong board size')
  const b=preset(obj.id)
  for(const k of Object.keys(b))if(k!=='metal')b[k]=obj[k]
  for(let i=0;i<b.metal.length;i++)b.metal[i]=bytes.charCodeAt(i>>3)>>(i&7)&1
  return validate(b)
}
