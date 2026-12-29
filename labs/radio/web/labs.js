// EMKit declarations for the Physics Kits page. A mode is a stage tab.
// The lab id is the stable catalogue route, including for shared settings.
export const labs={
  antenna:{
    title:'Antenna sandbox',icon:'antenna',modes:['waves','3d','polar'],
    summary:'Arrange radiating elements and steer a beam.',
    intro:'Arrange sources and change their phases. Tap the azimuth cut to steer a custom array.',
    note:'Positions are in wavelengths. The field model omits coupling between elements.',
    model:['antenna','frequency','elements','spacing','steering','backed','sources']
  },
  radar:{
    title:'Radar sandbox',icon:'radar',modes:['scope','doppler'],
    summary:'Move targets and measure range and closing speed.',
    intro:'Place targets on the scope, draw paths and compare their returns.',
    note:'Speed is positive towards the radar. Powers add independently. Attached targets keep a fixed aspect.',
    model:['radarFrequency','bandwidth','dwell','linked','targets']
  },
  solid:{
    title:'3D radar targets',icon:'cube',modes:['solid'],
    summary:'Measure the radar echo of an airliner, a sports car, a yacht or your own 3D shape.',
    intro:'Drag to orbit. Move the radar to see which surfaces return the most power.',
    note:'Bright facets face the radar. The angular plot is scaled to its peak at this elevation. The model omits shadowing and material effects.',
    model:['solid','solidAngle','elevation','solidBandwidth','height','taper','sketch']
  },
  shape:{
    title:'Target shapes',icon:'shape',modes:['shape'],
    summary:'Draw an outline and measure its echo from different angles.',
    intro:'Draw an outline or pick a target. Drag the orange radar around it to change the echo.',
    note:'Each edge contributes power according to its angle. Depth is measured along the line to the radar. This model omits materials and shadowing.',
    model:['outline','outlineAngle','outlineBandwidth']
  }
}
export const stages={
  waves:{label:'Wave field',hint:'Drag the probe'},
  '3d':{label:'3D',title:'Radiation pattern',hint:'Drag to rotate'},
  polar:{label:'Polar',title:'Azimuth pattern',hint:'Horizontal cut · 5 dB per ring'},
  solid:{label:'3D targets',hint:'Drag to orbit'},
  shape:{label:'Sketch',hint:'Drag the radar around the dial'},
  scope:{label:'Scope',hint:'Drag a target'},
  doppler:{label:'Range–Doppler',title:'Range–Doppler map',hint:'Drag to set range and speed'}
}
const routes=Object.fromEntries(Object.entries(labs).flatMap(([id,lab])=>lab.modes.map(mode=>[mode,id])))
export const routeFor=mode=>routes[mode]
export const titleFor=mode=>stages[mode].title||labs[routeFor(mode)].title
export const radarModes=[...labs.solid.modes,...labs.shape.modes,...labs.radar.modes]

// V23 roles are reviewed explicitly. Neither a visual effect nor a quick
// redraw is sufficient to make a parameter a presentation preference.
export const renderingRoles={
  solid:{pose:'camera',heat:'overlay'},
  '3d':{wire:'overlay'}
}
export const explicitlyKept={
  backed:'Forward hemisphere changes radiated power, directivity and the linked radar pattern.',
  linked:'The array factor changes echo power.',
  elevation:'The sensor direction changes the projected surface and echo.',
  bandwidth:'Bandwidth determines physical range resolution.',
  dwell:'Dwell time determines velocity resolution.',
  taper:'Top width changes the mesh geometry and return.'
}

// Map the existing editor to stable settings names. A nested row edits one
// member of a list, so it belongs to that list's setting, not to a new dial.
const bindings={
  antenna:{kind:'antenna',x:'sources',y:'sources',amp:'sources',phase:'sources',excite:'sources'},
  radar:{frequency:'radarFrequency',range:'targets',bearing:'targets',speed:'targets',
    drift:'targets',strength:'targets','motion-type':'targets'},
  solid:{angle:'solidAngle',bandwidth:'solidBandwidth',model:'solid'},
  shape:{angle:'outlineAngle',bandwidth:'outlineBandwidth',closed:'outline',vx:'outline',vy:'outline'}
}
export function tagModelControls(root,id){
  for(const el of root.querySelectorAll('input,select')){
    const name=el.closest('[data-field]')?.dataset.field||el.id
    const key=bindings[id][name]??name
    if(labs[id].model.includes(key))el.dataset.param=key
  }
}
