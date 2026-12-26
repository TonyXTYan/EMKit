// Concept drawings. Top and reverse copper are shown together for clarity.
// Phase (degrees) per column from Selim Süleyman Hüthüt's Butler weights.
import {beams} from './pcb-beams.js'
const phases=beams.map(b=>b.weights.map(([,angle])=>angle))
const names={
  butler:'Eight by eight patch array with colour indicating column phase',
  cubesat:'Square patch with two clipped corners',vivaldi:'Vivaldi tapered slot',
  lpda:'Log-periodic dipole array',patch:'Four patches with equal feed lengths',
  piggysat:'Four quadrature feed paths',ifa:'Meandered inverted F',moxon:'Folded dipole and reflector'
}
const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('')
const box=(x,y,w,h,fill,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`
const disc=(x,y,r,fill)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const track=(d,w,stroke)=>`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round"/>`
const path=(d,fill)=>`<path d="${d}" fill="${fill}"/>`
const group=(t,body)=>`<g transform="${t}">${body}</g>`
const gold='#f2b968',ink='#071d26',silk='#daf7eb'
const via=(x,y,r=1.6)=>disc(x,y,r,gold)+disc(x,y,r*.58,ink)
const pairs=(xs,ys,draw)=>xs.map(x=>ys.map(y=>draw(x,y)).join('')).join('')
const holes=(x,y,a,b)=>pairs([x,a],[y,b],(x,y)=>via(x,y,4.3))
const pin=(x,y)=>disc(x,y,5.2,ink)+disc(x,y,3.9,silk)+via(x,y,2.7)
const label=(x,y,text)=>`<text x="${x}" y="${y}" fill="${silk}" text-anchor="middle" font-family="monospace" font-size="8">${text}</text>`
// Cyclic palette with amber at the reference phase. Hex keeps the drawing
// portable to viewers that only understand SVG 1.1 colours.
function phaseColour(angle){
  const hue=(401+angle)%360
  return '#'+[0,8,4].map(i=>{
    const k=(i+hue/30)%12
    return Math.round(163-72*Math.max(-1,Math.min(k-3,9-k,1))).toString(16)
  }).join('')
}
const chip=(x,y)=>group(`translate(${x} ${y})`,repeat(4,i=>group(`rotate(${90*i})`,
  repeat(5,j=>box(j*5-11,-18,2,6,'#d6ccae',.5))))+box(-14,-14,28,28,ink,2)+box(-12,-12,24,24,'#283744',2)+disc(-8,-8,1.8,silk))
let serial=0
export function boardSVG(id,port=1){
  if(!Object.hasOwn(names,id))return ''
  const index=+port>=1&&+port<=phases.length&&Number.isInteger(+port)?+port-1:0
  const key='pcb'+(++serial),metal=`url(#${key}metal)`,board=`url(#${key}board)`
  const trace=(d,w=3)=>track(d,w,gold)
  const jack=(x,y,rotation=0)=>group(`translate(${x} ${y})rotate(${rotation})`,
    box(-10,-9,20,10,metal,1)+box(-6,1,12,11,metal)+repeat(4,i=>box(-7,2+i*2.7,14,1.3,'#ab7139'))+
    box(-2,-11,4,9,ink)+box(-1,-13,2,10,gold))
  let mask='#11655a',outline,copper
  if(id==='butler'){
    mask='#22475d'
    outline='M48 10H272L279 17V169L272 176H48L41 169V17Z'
    copper=holes(50,19,270,167)+repeat(8,i=>{
      const x=69+26*i,active=i===index,colour=phaseColour(phases[index][i])
      return trace(`M${x} 22V161`,1.8)+repeat(8,j=>{
        const y=18+16*j
        return box(x-9,y,18,11,metal,.6)+box(x-8.4,y+.5,16.8,10,colour,.4)
      })+via(x,154,active?5:3.1)+(active?disc(x,154,3.4,'#faffef')+path(`M${x} 160l-4 5h8Z`,silk):'')+
        label(x,173,i+1)
    })
  }else if(id==='cubesat'){
    mask='#275585'
    outline='M89 10H231L244 23V165L231 178H89L76 165V23Z'
    copper=holes(90,24,230,164)+path('M125 37H217V129L195 151H103V59Z',metal)+
      pin(160,118)+track('M85 48V36H97M223 152H235V140',1,silk)+
      pairs([84,236],[59,69,79,89,99,109,119,129],via)+
      repeat(2,i=>repeat(7,j=>via(130+j*10,20+i*148)))
  }else if(id==='vivaldi'){
    outline='M61 16H259V172H61Z'
    copper=path('M65 20H255V24C203 73 170 92 115 92H65Z',metal)+
      path('M65 168H255V164C203 115 170 96 115 96H65Z',metal)+
      disc(97,94,16,'#11554c')+track('M61 113H115L126 102V76L139 63',4,'#aa602d')+
      disc(139,63,7,'#aa602d')+via(139,63,3)+via(75,31,4.3)+via(75,157,4.3)+jack(61,113,90)
  }else if(id==='lpda'){
    mask='#21675d'
    outline='M36 15L284 70L294 80V108L284 118L36 173L25 163V25Z'
    copper=via(35,27,4.3)+via(35,161,4.3)+trace('M26 91H284',4)+track('M26 97H284',4,'#cc8443')+
      repeat(13,i=>{
        const f=.85**i,x=52+256*(1-f),h=61*f+5,w=7*f+1.4
        return box(x-w/2,91-h,w,h,i%2?'#cc8443':metal)+box(x-w/2,97,w,h,i%2?metal:'#cc8443')
      })+jack(25,94,90)+via(286,94,3)
  }else if(id==='patch'){
    mask='#0e5750'
    outline='M79 12H241V174H79Z'
    copper=holes(87,20,233,166)+trace('M160 174V93M114 93H206',3.6)+
      pairs([114,206],[0],x=>trace(`M${x} 49V137`,2.3))+
      pairs([114,206],[46,140],(x,y)=>group(`translate(${x} ${y})scale(1 ${y===46?1:-1})`,
        path('M-22 -18H22V18H4V8H-4V18H-22Z',metal)+trace('M0 8V21',2.3)))+
      repeat(2,i=>repeat(4,j=>via(88+144*i,80+j*9)))+jack(160,174)
  }else if(id==='piggysat'){
    mask='#354b80'
    outline='M96 10H224V20H244V168H224V178H96V168H76V20H96Z'
    copper=holes(88,31,232,157)+repeat(4,i=>group(`rotate(${i*90} 160 94)`,
      trace('M160 78V68H139V48H153V35H179',2.8)+pin(179,35)+
      box(131,42,5,13,metal,.8)+box(147,60,10,5,metal,.8)+
      repeat(6,j=>via(112+j*8,24,1.4))+trace('M136 83V73H125V50',1.6)))+
      chip(160,94)+label(160,97,'RF')+label(198,32,'0°')+label(218,132,'90°')+
      label(114,158,'180°')+label(103,58,'270°')
  }else if(id==='ifa'){
    outline='M42 40H278L287 49V139L278 148H42L33 139V49Z'
    copper=box(39,46,104,96,'#154840',4)+via(47,54,4.3)+via(47,134,4.3)+
      trace('M143 130H158V58H183V130H207V58H231V130H255V58H273',7)+
      trace('M108 94H158',4)+repeat(6,i=>via(138,56+14*i))+
      track('M148 49V139',1,'#9ccdc1')+trace('M90 75V60H116V51M108 104H120V129H97M72 94H54V115M80 112V135',2)+
      chip(90,94)+pairs([66,73,80,87,94,101],[47],(x,y)=>box(x,y,4,9,metal,1))+
      pairs([112,126],[91],(x,y)=>box(x,y,9,6,metal,1)+box(x+2,y,5,6,ink))+
      repeat(4,i=>via(60+i*12,135,2.8))
  }else{
    mask='#1c516b'
    outline='M33 33H287L296 42V146L287 155H33L24 146V42Z'
    copper=holes(34,43,286,145)+trace('M49 91V133H271V91M49 80V55H154M166 55H271V80',8)+
      trace('M153 55V96M167 55V96',4)+pin(153,96)+pin(167,96)+
      track('M143 81V111H177V81',1,silk)+repeat(2,i=>repeat(5,j=>via(131+58*i,77+j*8,1.4)))
  }
  return `<svg class="pcb-drawing" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 190" role="img" aria-label="${names[id]}${id==='butler'?', input '+(index+1):''}">
    <defs>
      <linearGradient id="${key}board" x2=".65" y2="1"><stop stop-color="${mask}"/><stop offset="1" stop-color="#102f3b"/></linearGradient>
      <linearGradient id="${key}metal" x1="0" y1=".25" x2="1" y2=".7"><stop stop-color="#dd9658"/><stop offset=".4" stop-color="#ffdb8c"/><stop offset="1" stop-color="#dc9154"/></linearGradient>
    </defs>
    ${group('translate(0 2.5)',path(outline,'#061e24'))}<path d="${outline}" fill="${board}" stroke="#63968d" stroke-width=".9"/>${copper}
  </svg>`
}
