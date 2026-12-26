import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parsePCB,importPCB} from '../labs/radio/web/board/import.js'
import {preset,encode,decode,validate} from '../labs/radio/web/board/board.js'
import {width,height,at,inset,bottom,boardSolver} from '../labs/radio/web/board/fdtd.js'

const kicad=(body,base)=>parsePCB([{name:'test.kicad_pcb',text:'(kicad_pcb '+body+')'}],base)
const outline='(gr_rect (start 0 0) (end 40 40) (layer "Edge.Cuts"))'
const gerber=(name,body,units='%FSLAX34Y34*%%MOMM*%')=>({name,text:units+'\n'+body+'\nM02*'})
const count=a=>a.reduce((n,x)=>n+x,0)
const index=(x,y)=>x+y*width

test('One KiCad transform registers asymmetric front, back, two inner layers and a via',()=>{
  const base=preset('patch')
  const before=encode(base)
  const {board:b,warnings}=kicad(outline+`
    (layers (0 "F.Cu" signal) (4 "In1.Cu" signal) (6 "In2.Cu" signal) (2 "B.Cu" signal))
    (gr_rect (start 4 4) (end 8 12) (fill yes) (layer "F.Cu"))
    (zone (layer B.Cu) (filled_polygon (pts (xy 32 28) (xy 36 28) (xy 36 36) (xy 32 36))))
    (gr_circle (center 10 20) (end 13 20) (fill yes) (layer In1.Cu))
    (gr_circle (center 30 20) (end 33 20) (fill yes) (layer In2.Cu))
    (via (at 22 20) (size 0.6) (layers F.Cu B.Cu))`,base)
  assert.equal(encode(base),before)
  assert.equal(b.frequency,base.frequency)
  assert.equal(b.ground,false)
  assert.equal(b.volume,true)
  assert.equal(b.layers,3)
  assert.equal(b.inner.length,2)
  assert.equal(b.metal[index(20,24)],1)
  assert.equal(b.metal[index(21,27)],1)
  assert.equal(b.metal[index(20,23)],0)
  assert.equal(b.back[index(34,12)],1)
  assert.equal(b.back[index(35,15)],1)
  assert.equal(b.back[index(20,24)],0)
  assert.equal(b.inner[0][index(33,20)],1)
  assert.equal(b.inner[0][index(23,20)],0)
  assert.equal(b.inner[1][index(23,20)],1)
  assert.equal(count(b.vias),1)
  assert.equal(b.vias[index(29,20)],1)
  assert.ok(warnings.some(w=>/thickness/.test(w)))
  const solver=boardSolver(decode(encode(b)))
  for(let k=0;k<b.layers;k++)assert.equal(solver.fields.az[at(29+inset,20+inset,bottom+k)],0)
})

test('KiCad rotations, custom pad graphics, non-plated holes and literal text',()=>{
  const {board:b,warnings}=kicad(outline+`
    (footprint "header (x)"
      (at 20 20 90)
      (property "Value" "(via (at 1 2))")
      (pad "1" smd rect (at 4 0 90) (size 8 2) (layers F.Cu F.Mask))
      (pad "2" smd custom (at 0 8 90) (size 1 1) (layers B.Cu)
        (options (anchor circle))
        (primitives (gr_poly (pts (xy 0 -2) (xy 8 -2) (xy 8 2) (xy 0 2)) (fill yes))))
      (pad "3" np_thru_hole circle (at -2 3) (size 2 2) (layers "*.Cu"))
      (fp_line (start -12 0) (end -4 0) (stroke (width .6)) (layer F.Cu)))
    (zone (layer F.Cu) (polygon (pts (xy 1 1) (xy 1 20) (xy 20 20))))
    (gr_line (start -200 -200) (end 200 200) (width 2) (layer F.SilkS))`)
  assert.equal(count(b.vias),0)
  assert.equal(b.metal[index(28,23)],1)
  assert.equal(b.metal[index(30,22)],0)
  assert.equal(b.metal[index(28,15)],1)
  assert.equal(b.back[index(32,23)],1)
  assert.equal(b.back[index(32,16)],0)
  assert.ok(warnings.some(s=>/Unfilled/.test(s)))
  assert.ok(warnings.some(s=>/Non-plated/.test(s)))
})

test('Arc through a known point and two different track widths',()=>{
  const {board:b}=kicad(outline+`
    (arc (start 10 20) (mid 20 10) (end 30 20) (layer F.Cu) (width .6))
    (segment (start 4 32) (end 36 32) (layer B.Cu) (width 8))`)
  assert.equal(b.metal[index(28,25)],1)
  assert.equal(b.metal[index(28,15)],0)
  assert.equal(b.metal[index(28,20)],0)
  assert.equal(b.back[index(28,12)],1)
  assert.equal(b.back[index(28,15)],1)
  assert.equal(b.back[index(28,16)],0)
  assert.ok(count(b.back)>count(b.metal))
})

test('A 0.6 mm strip joins two patches on a grid boundary',()=>{
  const {board:b}=kicad(outline+`
    (gr_rect (start 4 16) (end 10 24) (fill yes) (layer F.Cu))
    (gr_rect (start 30 16) (end 36 24) (fill yes) (layer F.Cu))
    (gr_poly (pts (xy 10 19.7) (xy 30 19.7) (xy 30 20.3) (xy 10 20.3))
      (fill yes) (layer F.Cu))`)
  for(let x=20;x<36;x++)assert.equal(b.metal[index(x,20)],1)
  assert.equal(b.metal[index(28,21)],0)
})

test('Gerber X2 and filename mapping share a frame and preserve front-to-back order',async()=>{
  const files=[
    gerber('random.gbr','%TF.FileFunction,Copper,L4,Bot*%%ADD10R,4X4*%D10*X100000Y-100000D03*'),
    gerber('sample.g2','%ADD10O,4X6*%D10*X100000Y100000D03*'),
    gerber('sample.g1','%ADD10P,4X6X30*%D10*X-100000Y-100000D03*'),
    gerber('sample.gtl','%ADD10C,4*%D10*X-100000Y100000D03*')
  ]
  const {board:b}=await importPCB(files.map(f=>new File([f.text],f.name)))
  validate(b)
  for(const [layer,x,y] of [[b.metal,23,25],[b.back,33,15],[b.inner[0],33,25],[b.inner[1],23,15]]){
    assert.equal(layer[index(x,y)],1)
    assert.equal(layer[index(56-x,40-y)],0)
  }
  assert.equal(count(b.vias),0)
  assert.equal(b.ground,false)
  assert.equal(encode(parsePCB([...files].reverse()).board),encode(b))
})

test('Gerber contours, clear polarity, zero-size region aperture and nested holes',()=>{
  const {board:b}=parsePCB([gerber('plane-F_Cu.gbr',`
    %ADD10C,0*%D10*G36*
    X-120000Y-120000D02*X120000D01*Y120000D01*X-120000D01*Y-120000D01*
    X-20000Y-20000D02*X20000D01*Y20000D01*X-20000D01*Y-20000D01*G37*
    %LPC*%%ADD11R,4X4*%D11*X80000Y0D03*`) ])
  assert.equal(count(b.metal),12*12-2*2-2*2)
  assert.equal(b.metal[index(28,20)],0)
  assert.equal(b.metal[index(32,20)],0)
  assert.equal(b.metal[index(24,20)],1)
})

test('Circular interpolation in both directions, registration and aperture hole',()=>{
  const {board:b}=parsePCB([
    gerber('top.gbr','%ADD10C,1*%D10*G75*X100000Y0D02*G03X-100000I-100000J0D01*'),
    gerber('bottom.gbr','%ADD10C,1*%D10*G75*X100000Y0D02*G02X-100000I-100000J0D01*'),
    gerber('inner1.gbr','%ADD10C,12X8*%D10*X0Y0D03*')
  ])
  assert.equal(b.metal[index(28,25)],1)
  assert.equal(b.metal[index(28,15)],0)
  assert.equal(b.back[index(28,15)],1)
  assert.equal(b.inner[0][index(28,20)],0)
  assert.equal(b.inner[0][index(30,20)],1)
})

test('Trailing zero suppression in inch format and physical downscaling',()=>{
  const inch=gerber('x.gbr','%ADD10R,0.2X0.1*%D10*X0Y0D02*X01D01*','%FSTAX24Y24*%%MOIN*%')
  const {summary,warnings}=parsePCB([inch])
  assert.match(summary,/30\.5 × 2\.5 mm/)
  assert.ok(warnings.some(w=>/Unlabelled/.test(w)))
  const result=kicad('(gr_rect (start 0 0) (end 224 160) (fill yes) (layer F.Cu))')
  assert.ok(result.warnings.some(w=>/50\.0%/.test(w)))
  assert.equal(count(result.board.metal),width*height)
})

test('Malformed or unsupported geometry fails before it can be applied',async()=>{
  const x=gerber('one.gtl','%ADD10C,2*%D10*X0Y0D03*')
  for(const files of [[],[x,x],[{...x,name:'x.gto'}],[{...x,text:'file'}],
    [{...x,text:'%MOMM*%%ADD10C,4*%D10*X0Y0D03*'}],
    [gerber('x.gtl','%IPNEG*%')],[gerber('x.gtl','G91*')],
    [gerber('x.gtl','%AMDUMMY*1,1,5,0,0*%%ADD10DUMMY*%D10*X0Y0D03*')],
    [gerber('x.gtl','G36*X0Y0D02*X100Y100D01*')],
    [gerber('x.gtl','%ADD10C,2*%D10*X1000000000Y0D03*')]])assert.throws(()=>parsePCB(files))
  assert.throws(()=>kicad('('.repeat(100)),/complex/)
  assert.throws(()=>kicad('(via (at 4 NaN) (size 2))'))
  assert.throws(()=>kicad('(layers (0 In1.Cu) (1 In2.Cu) (2 In3.Cu) (3 In4.Cu))'),/three/)
  assert.throws(()=>kicad('(gr_text "No copper" (layer F.SilkS))'),/No supported/)
  await assert.rejects(importPCB([{name:'x.gtl',size:8*1024**2+1}]),/8 MiB/)
})
