// Published column amplitudes and phases, plus the CST peak in degrees.
// https://github.com/SelimSlymn/phased-array-5.8GHz-butler
// s-parameters/butler_weights_762.txt and results/cst/beam_table_5p80.csv
// MIT, Copyright (c) 2026 Selim Süleyman Hüthüt. See Butler-LICENSE.txt.
import {antennaPreset} from './scenes.js'
export const beams=[
  {peak:7,weights:[[1,0],[0.739,-20.8],[0.774,-40],[0.666,-68.4],[0.561,-90.6],[0.56,-107.1],[0.5,-131],[0.611,-155.4]]},
  {peak:21,weights:[[0.972,0],[0.795,-56.2],[0.762,-134.9],[0.781,142.7],[0.894,82.8],[0.915,19.1],[0.886,-35.3],[1,-101.9]]},
  {peak:37,weights:[[1,0],[0.787,-119],[0.794,129.9],[0.772,23.9],[0.891,-96.4],[0.92,151.5],[0.842,45.7],[0.879,-66]]},
  {peak:55,weights:[[0.813,0],[0.893,-167.2],[0.803,48.8],[0.823,-112],[0.75,87.6],[0.928,-65.7],[0.733,127.6],[1,-19.7]]},
  {peak:-56,weights:[[1,0],[0.796,155.2],[0.92,-48],[0.718,115.4],[0.88,-83.1],[0.748,67],[0.994,-132.9],[0.838,26]]},
  {peak:-37,weights:[[0.838,0],[0.853,101.7],[0.826,-150.3],[0.827,-24.6],[0.788,91.1],[0.9,-163.8],[0.78,-50.6],[1,62.8]]},
  {peak:-21,weights:[[0.873,0],[0.793,72.4],[0.978,138.7],[0.844,-158.7],[1,-85.8],[0.941,-18.8],[0.814,43.6],[0.961,111.2]]},
  {peak:-6,weights:[[0.681,0],[0.64,33.7],[0.744,51.9],[0.879,76.6],[0.645,98],[0.752,115.9],[0.801,132.3],[1,145.8]]},
]

// A column is one effective source at its physical centre, scaled by λ.
// This reproduces the published feed excitation in the horizontal array factor.
export function beamAntenna(port){
  if(!Number.isInteger(port)||port<1||port>beams.length)throw Error('Unknown Butler input')
  const a=antennaPreset('empty')
  a.frequency=5.8
  a.tool='move'
  const pitch=25.9*a.frequency/299.792458
  a.sources=beams[port-1].weights.map(([amp,phase],i)=>({x:+((i-3.5)*pitch).toFixed(7),y:0,amp,phase}))
  return a
}
