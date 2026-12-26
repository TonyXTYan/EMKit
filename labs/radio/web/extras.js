import {power} from './antenna.js'
import {echoProfile} from './radar.js'
import {solidNames} from './solids.js'
import {letters} from './scenes.js'
import {DEFAULT, PAGE_FONTS, themeOf} from './kit/style.js'

export function guide(radar,shape=false,solid=false){
  if(solid)return `
    <p>Drag the scene or use the arrow keys to orbit the camera. Moving the camera leaves the echo unchanged. Move the orange radar or change its azimuth and elevation to take a new measurement. Play sweeps the radar around the target.</p>
    <h3>Where does the echo come from?</h3>
    <p>Switch on <strong>Glints</strong>. Surfaces facing the radar light up orange. Increase elevation until you look down onto the wings. The orange dot on the range plot marks the strongest bin.</p>
    <button data-demo="plane">Try the airliner</button>
    <h3>How important is orientation?</h3>
    <p>Set elevation to 0°. Compare the angular plots for a box and a sphere. The flat sides of the box produce distinct peaks. For the sphere, a similar area faces the radar at every angle.</p>
    <div class="buttons inline"><button data-demo="box">Box</button><button data-demo="sphere">Sphere</button></div>
    <h3>Make a solid from a sketch</h3>
    <p>Choose <strong>Sketch</strong>. Clear the grid and draw or tap out a boundary. Select <strong>Build 3D target</strong> and adjust height and top width. A simple closed outline makes a solid. Open or crossing outlines produce walls. A copy can be assigned to any target on the scope at a fixed azimuth and elevation.</p>
    <h3 class="measure">What the numbers mean</h3>
    <p><strong>Relative echo</strong> sums contributions from the entire surface. Each triangle contributes a fraction proportional to its area and orientation. A flat plate viewed square on gives 0 dB. For a surface tilted by θ, the illustrative strength per unit area is 0.15 cos² θ + 0.85 cos³² θ.</p>
    <p><strong>Projected depth</strong> spans the nearest and farthest points. Range offset is measured from the model’s origin. Negative values are nearer the radar. The velocity of light divided by twice the bandwidth gives range resolution. Larger bandwidth separates more detail.</p>
    <p><strong>Angular response</strong> shows the total power at each azimuth divided by its maximum at the selected elevation. The outer circle marks that maximum. The CSV retains the unscaled powers.</p>
    <h3>Model limits</h3>
    <p>This is a geometric illustration of scattering. The radar marker and the moving wavefronts are schematic. The model includes both sides of each triangular facet and adds powers independently. It omits materials, polarisation, shadowing, phase interference and multiple reflections. These results cannot predict an absolute radar cross section.</p>`
  if(shape)return `
    <p>Drag the radar around the rim to change the viewing angle. You can also select a direction on the angular plot or press <strong>Play</strong> to sweep through every direction. The angle runs clockwise from the top of the grid towards the right.</p>
    <h3>Which way does a plate reflect most strongly?</h3>
    <p>Start at 0° with the flat plate facing the radar. Turn through 90° to look along its edge, then another 90° to see the opposite face. Both faces give the same peak return in this model.</p>
    <button data-demo="plate">Turn a flat plate</button>
    <h3>Can one object give two echoes?</h3>
    <p>View the rectangle from 0°. Its near and far sides are 5 m apart. Raise the bandwidth from 10 MHz to 300 MHz and watch one broad peak separate into two.</p>
    <button data-demo="rectangle">Resolve the sides of a rectangle</button>
    <h3>What stays the same as you turn?</h3>
    <p>The circle returns half the reference power from every direction. Compare it with the car, large boat or passenger plane in <strong>Scenes</strong>. Look for the long edges that contribute most at each angle.</p>
    <button data-demo="circle">Inspect a circular outline</button>
    <h3>Draw your own outline</h3>
    <p>With <strong>Draw</strong>, tap to add points or drag to replace the outline with a freehand stroke. Choose <strong>Edit</strong> to move a point or tap an edge to insert one. The arrow keys move the selected point by 1 cm. Hold Shift for 10 cm. Choose <strong>Erase</strong> to remove points. Open <strong>Vertex coordinates</strong> to select, add or delete points using the keyboard and enter their coordinates in metres.</p>
    <p>A closed outline joins the last point to the first. Choose <strong>Build 3D target</strong> to give your drawing height and taper. The grid is in metres. Assign the outline to a radar target to see its echo on the scope’s range profile. The target keeps the chosen viewing angle as it moves. The scope uses its own bandwidth of 1–100 MHz, so fine details may merge.</p>
    <h3 class="measure">What the numbers mean</h3>
    <p><strong>Range offset</strong> measures distance relative to the grid origin. Negative offsets are nearer the radar and positive offsets are farther away. The projected span runs from the nearest point to the farthest.</p>
    <p><strong>Range resolution</strong> is c/(2B), with the speed of light c in m/s and bandwidth B in Hz. This lab covers 1–2,000 MHz. Each patch gives a squared sinc response in range. The graph shows power down to −40 dB.</p>
    <p><strong>Angular response</strong> shows total relative power on a linear scale from 0 to 1. A straight line facing the radar sets the reference of 1, or 0 dB. An outline can spread this power across several ranges.</p>
    <h3>Model limits</h3>
    <p>Each small piece of the outline contributes its share of the total length times cos² θ, where θ is the angle between the viewing direction and the piece’s normal. Powers add independently. Both sides contribute, including edges behind other edges. The model omits material properties, shadowing, interference between patches and multiple scattering.</p>`
  return radar?`
    <p>Choose <strong>Add</strong> and tap the scope to place up to 12 targets. Drag a marker to move it. The scope shows where objects are. The echo profile below shows what the radar receives. Tap the profile to select the nearest target in range.</p>
    <p>Try radial motion, an orbit or the <strong>Path</strong> tool. Drag on the scope to draw a route. The target retraces it at each end. An orbit keeps the range constant, so its Doppler shift is zero even while the target moves.</p>
    <h3>Can one echo hide two objects?</h3>
    <p>A and B are equally far away. One approaches and the other recedes. Find two spots on the range–Doppler map above one peak in the profile.</p>
    <button data-demo="pair">Separate two targets by speed</button>
    <h3>How close is too close?</h3>
    <p>Pause with A and B 15 m apart in range. Raise the bandwidth from 3 MHz to 30 MHz and watch the broad peak split.</p>
    <button data-demo="close">Try two nearby targets</button>
    <h3>Where did the echo go?</h3>
    <p>Link the antenna and move a target around the scope at constant range. The amber outline shows the antenna’s horizontal power pattern. A weak direction reduces the return twice, once on transmission and again on reception. With two or more active custom elements, choose <strong>Aim array</strong> to set their phases for the selected target’s current bearing. The beam stays fixed as the target moves.</p>
    <button data-demo="link">Aim the antenna at A</button>
    <h3>How does a target’s shape matter?</h3>
    <p>Open <strong>Target shapes</strong> from <strong>All labs</strong> to draw an outline and assign it to a target. The outline can spread the echo across several ranges. Its viewing angle stays fixed and all its edges share the target’s closing speed.</p>
    <h3 class="measure">What the numbers mean</h3>
    <p><strong>Range</strong> runs horizontally on the map in metres. Closing speed runs vertically in m/s. Positive values mean motion towards the radar. On the scope, bearing increases clockwise from north.</p>
    <p>The echo travels out and back. For range R and closing speed v, the delay is 2R/c and the Doppler shift is approximately 2v/λ. Here c is the speed of light and λ is the radar wavelength.</p>
    <p>Increasing bandwidth B improves range resolution c/(2B). Increasing dwell time T improves speed resolution λ/(2T). The formulas use Hz and seconds.</p>
    <h3>Model limits</h3>
    <p>Each point target contributes a squared sinc response in range and speed, assuming a rectangular spectrum and observation window. Powers add after range compensation. A single target at full strength and peak sensitivity gives 0 dB.</p>
    <p>The sweep is visual. The model omits clutter, noise, aliasing and motion during a measurement. Linking keeps antenna coordinates fixed in wavelengths at the radar frequency.</p>`:`
    <p>In the wave field, choose <strong>Add</strong> and tap the grid to place up to 16 sources. Drag one to move it and adjust its amplitude or phase in the inspector. Use <strong>Probe</strong> to sample the field. The arrow keys move the selected source or probe.</p>
    <p><strong>Click the azimuth trace below the field</strong> to set all custom source phases so their waves line up in that direction. Switch to the polar plot or drag the 3D pattern to see where else they reinforce one another.</p>
    <h3>Can a fixed array steer a beam?</h3>
    <p>Start with eight elements in phase. Change the steering angle and watch the wavefronts turn while the sources stay still.</p>
    <button data-demo="steer">Steer a wavefront</button>
    <h3>Why are there extra beams?</h3>
    <p>Widely spaced elements can line up in several directions. Reduce the spacing to half a wavelength. Which peaks disappear, and which remain as mirror images?</p>
    <button data-demo="lobes">Explore grating lobes</button>
    <h3>Where does a dipole stop radiating?</h3>
    <p>Rotate a half-wave dipole’s pattern to look along the vertical axis. Its radiation falls to zero in both directions along that axis.</p>
    <button data-demo="dipole">Inspect a dipole</button>
    <h3 class="measure">What the numbers mean</h3>
    <p>The grid measures distance in wavelengths, λ = c/f. Right is +x and up is +y. Azimuth runs clockwise from +y towards +x. Changing frequency rescales the physical layout while preserving the pattern.</p>
    <p>For a custom array, 0 dB is the power all active sources would produce in phase in the horizontal plane. The strongest horizontal direction can fall below this level. A flat pattern has no unique peak direction.</p>
    <p><strong>Directivity</strong> compares peak power per solid angle with the average in all directions, in dBi. A straight array’s beamwidth spans the two half-power points around its steering angle. A dash indicates a missing crossing. The forward-only setting masks the rear half of the straight array’s pattern.</p>
    <h3>Model limits</h3>
    <p>Arrays use ideal vertical short dipoles in free space. The 3D and polar plots show far-field power down to −30 dB. The slowed wave field shows the 1/r radiation term, with teal and blue for opposite signs. Distances below 0.15 λ are capped. The model omits reactive fields, losses and coupling between elements.</p>
    <p>To see how this pattern changes echoes, open Radar and link the antenna.</p>`
}

export function download(blob,name){
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.href=url;a.download='emkit-'+name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}

export function saveCSV(radar,a,r){
  const rows=[]
  if(radar){
    const echo=echoProfile(r)
    rows.push('range_m,relative_echo_power,delay_us')
    for(let i=0;i<=10000;i++)rows.push([i/10,echo(i/10),2e6*i/10/299792458].join(','))
  }else{
    rows.push('azimuth_degrees,relative_power,relative_power_dB')
    for(let i=-1800;i<=1800;i++){
      const p=power(a,i/10)
      rows.push([i/10,p,p>0?10*Math.log10(p):'-Infinity'].join(','))
    }
  }
  download(new Blob([rows.join('\r\n')],{type:'text/csv'}),radar?'echo.csv':'azimuth.csv')
}

function summary(radar,a,r){
  const count=(n,label)=>n+' '+label+(n===1?'':'s')
  if(radar){
    const setup=[r.frequency+' GHz',r.bandwidth+' MHz',r.dwell+' ms',count(r.targets.length,'target')]
    if(r.targets[r.selected])setup.push('Selected '+letters[r.selected])
    if(r.linked)setup.push('Antenna linked')
    return setup.join('   ·   ')
  }
  const names={custom:'Custom array',array:'Phased array',dipole:'Half-wave dipole',short:'Short dipole'}
  const setup=[names[a.type],a.frequency+' GHz']
  if(a.type==='custom'){
    setup.push(count(a.sources.length,'source'))
    const active=a.sources.filter(s=>s.amp>0).length
    if(active!==a.sources.length)setup.push(active+' active')
  }else if(a.type==='array'){
    setup.push(count(a.elements,'element')+' at '+a.spacing+' λ',a.steering+'°')
    if(a.backed)setup.push('Forward only')
  }
  return setup.join('   ·   ')
}

function shapeSummary(outline){
  const n=outline.points.length
  return [
    outline.closed?'Closed outline':'Open outline',
    n+' '+(n===1?'vertex':'vertices'),
    'Viewing angle '+Number(outline.angle.toFixed(1))+'°',
    'Bandwidth '+outline.bandwidth+' MHz'
  ].join('   ·   ')
}

// This key follows the fixed power palette used by the antenna surface.
function drawLegend(g,t,y,h){
  const length=Math.min(180,h*.58),top=y+(h-length)/2
  const bar=g.createLinearGradient(0,top,0,top+length)
  const colours=['#ff4539','#ff8a2b','#ffdb48','#9cf653','#00e6ed','#008bff','#233bc3']
  colours.forEach((col,i)=>bar.addColorStop(i/6,col))
  g.fillStyle=bar
  g.fillRect(24,top,9,length)
  g.fillStyle=t.ink
  g.font='13px '+PAGE_FONTS.mono
  g.fillText('0 dB',42,top+5)
  g.fillText('−30 dB',42,top+length+5)
}

export function saveImage(canvas,plot,title,mode,a,r,measures,theme=DEFAULT,aspectCanvas){
  const t=themeOf(theme)
  const radar=['scope','doppler'].includes(mode),shape=mode==='shape'
  const solid=mode==='solid'
  const caption=solid?[(solidNames[r.solid.name]??'Custom extrusion'),Number(r.solid.angle.toFixed(1))+'° azimuth',Number(r.solid.elevation.toFixed(1))+'° elevation',r.solid.bandwidth+' MHz','Relative facet model'].join('  ·  '):
    shape?shapeSummary(r.outline):summary(radar,a,r)
  const charts=[{
    image:plot,
    label:(shape||solid)?'Echo power (dB) by range offset (m)':radar?'Echo power (dB) by range (m)':'Relative power (dB) by azimuth'
  }]
  if((shape||solid)&&aspectCanvas?.width&&aspectCanvas.height){
    charts.push({image:aspectCanvas,label:solid?'Angular response / peak':'Angular response (0–1)'})
  }

  // Preserve the aspect ratio of each source. The two shape plots share a
  // row of equal height so the polar scale remains circular on narrow screens.
  const w=Math.min(1800,Math.max(760,canvas.clientWidth||canvas.width))
  const pad=24,gap=28,header=82,h=w*canvas.height/canvas.width
  const plotWidth=w-2*pad-gap*(charts.length-1)
  const ratios=charts.map(({image})=>image.width/image.height)
  const combined=ratios.reduce((sum,x)=>sum+x,0)
  const widths=ratios.map(v=>plotWidth*v/combined)
  if(widths.length===2&&widths[1]<188){
    widths[1]=188
    widths[0]=plotWidth-widths[1]
  }
  const heights=widths.map((value,i)=>value/ratios[i])
  const graphHeight=Math.max(...heights)
  const chartTop=header+h+48,readingsTop=chartTop+graphHeight+20
  const readings=Array.from(measures.children)
  const columns=Math.min(4,readings.length||1)
  const height=readingsTop+Math.ceil(readings.length/columns)*60+16
  const scale=Math.min(2,Math.sqrt(15000000/(w*height)),8000/height)
  const page=document.createElement('canvas')
  page.width=Math.ceil(w*scale)
  page.height=Math.ceil(height*scale)
  const ctx=page.getContext('2d')
  ctx.fillStyle=t.paper
  ctx.fillRect(0,0,page.width,page.height)
  ctx.scale(scale,scale)
  ctx.fillStyle=t.ink
  ctx.font='600 24px '+PAGE_FONTS.serif
  ctx.fillText('EMKit   /   '+title,pad,35,w-2*pad)
  ctx.font='15px '+PAGE_FONTS.sans
  ctx.fillStyle=t.text
  ctx.fillText(caption,pad,62,w-2*pad)
  ctx.drawImage(canvas,0,header,w,h)
  if(mode==='3d')drawLegend(ctx,t,header,h)
  ctx.fillStyle=t.line
  for(const y of [header-1,header+h,readingsTop-1])ctx.fillRect(pad,y,w-2*pad,1)
  ctx.fillStyle=t.ink
  ctx.font='600 16px '+PAGE_FONTS.sans
  let x=pad
  charts.forEach(({image,label},i)=>{
    ctx.fillText(label,x,chartTop-17,widths[i])
    ctx.drawImage(image,x,chartTop+(graphHeight-heights[i])/2,widths[i],heights[i])
    x+=widths[i]+gap
  })
  const columnWidth=(w-2*pad)/columns
  readings.forEach((el,i)=>{
    const x=pad+(i%columns)*columnWidth,y=readingsTop+25+60*Math.floor(i/columns)
    ctx.font='14px '+PAGE_FONTS.sans
    ctx.fillStyle=t.soft
    ctx.fillText(el.firstChild.textContent,x,y,columnWidth-12)
    ctx.font='600 16px '+PAGE_FONTS.mono
    ctx.fillStyle=t.ink
    ctx.fillText(el.lastChild.textContent,x,y+24,columnWidth-12)
  })
  page.toBlob(blob=>download(blob,mode+'.png'),'image/png')
}
