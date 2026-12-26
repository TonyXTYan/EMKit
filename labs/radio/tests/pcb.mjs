import assert from 'node:assert/strict'
import {projects} from '../web/pcb-projects.js'
import {boardSVG} from '../web/pcb-drawings.js'
import {beamAntenna,beams} from '../web/pcb-beams.js'
import {metrics} from '../web/antenna.js'
import {restore} from '../web/scenes.js'
import {settingsFor,sceneFor} from '../web/settings.js'
assert.equal(new Set(projects.map(p=>p.id)).size,8)
for(const p of projects){
  for(const key of ['repo','design','licenseUrl','data'])assert.ok(p[key].startsWith('https://github.com/'))
  assert.ok(p.design.startsWith(p.repo+'/blob/'))
  assert.ok(['Measured','Simulated'].includes(p.evidence))
  const svg=boardSVG(p.id)
  assert.match(svg,/viewBox="0 0 320 190"/)
  assert.doesNotMatch(svg,/undefined|NaN|<script|<image/)
}
assert.equal(projects.filter(p=>p.design.endsWith('.kicad_pcb')).length,6)
assert.deepEqual(beams.map(b=>b.peak),[7,21,37,55,-56,-37,-21,-6])
const peaks=[7.06,21.68,38.44,60.55,-61.27,-38.69,-21.84,-6.46]
for(const [i,expected] of peaks.entries()){
  const a=beamAntenna(i+1)
  assert.equal(a.frequency,5.8)
  assert.equal(a.sources.length,8)
  assert.ok(Math.abs(metrics(a).peakAzimuth-expected)<.01)
  const scene=restore({version:2,mode:'polar',antenna:a})
  assert.deepEqual(sceneFor(settingsFor(scene).params).antenna.sources,a.sources)
  a.sources[0].amp=0
  assert.notEqual(beamAntenna(i+1).sources[0].amp,0)
}
assert.throws(()=>beamAntenna(0))
console.log('Eight PCB projects and all eight Butler inputs passed')
