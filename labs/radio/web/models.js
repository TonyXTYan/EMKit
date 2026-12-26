// Original display meshes in metres. Nose +x, port +y, up +z. A loft runs
// in the positive direction of its axis, with counterclockwise sections
// when viewed from that axis. Material changes can follow individual panels.
const TAU=2*Math.PI
const {sin,cos,PI}=Math
const sample=(n,fn)=>Array.from({length:n},(_,i)=>fn(TAU*i/n,i))
const reflect=([x,y,z])=>[x,-y,z]
const transverse=side=>side.concat(side.filter(p=>p[0]!==0).reverse().map(([y,z])=>[-y,z]))
const oval=(x,y,z,ry,rz,n=20)=>sample(n,t=>[x,y+ry*cos(t),z+rz*sin(t)])
const plan=(x,y,z,l,w,n=16)=>sample(n,t=>[x+l*cos(t),y+w*sin(t),z])
const rounded=(x,y,z,l,w,r,n=3)=>sample(n*4,(t,i)=>{
  const q=Math.floor(i/n),a=(q+i%n/(n-1))*PI/2
  return [x+(q===0||q===3?1:-1)*(l-r)+r*cos(a),y+(q<2?1:-1)*(w-r)+r*sin(a),z]
})
function geometry() {
  const faces=[]
  function tri(a,b,c,mat) {
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2]
    const u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2]
    if ((y*w-z*v)**2+(z*u-x*w)**2+(x*v-y*u)**2>1e-20)faces.push({a,b,c,mat})
  }
  function quad(a,b,c,d,mat) {tri(a,b,c,mat);tri(a,c,d,mat)}
  function cap(ring,mat,reverse=false) {
    if(!mat)return
    const centre=[0,0,0]
    for (const p of ring) for(let i=0;i<3;i++)centre[i]+=p[i]/ring.length
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length]
      if(reverse)tri(centre,b,a,mat)
      else tri(centre,a,b,mat)
    }
  }
  function loft(rings,colour,first='body',last=first) {
    cap(rings[0],first,true)
    for(let k=0;k<rings.length-1;k++){
      const a=rings[k],b=rings[k+1],n=a.length
      for(let j=0;j<n;j++){
        const l=(j+1)%n
        const mat=typeof colour==='function'?colour(k,j,n):Array.isArray(colour)?colour[k]:colour
        quad(a[j],a[l],b[l],b[j],mat)
      }
    }
    cap(rings.at(-1),last)
  }
  function both(fn) {
    const start=faces.length
    fn()
    const end=faces.length
    for(let i=start;i<end;i++){
      const {a,b,c,mat}=faces[i]
      faces.push({a:reflect(a),b:reflect(c),c:reflect(b),mat})
    }
  }
  function box(x,y,z,dx,dy,dz,mat) {
    const loops=[-1,1].map(d=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(
      ([i,j])=>[x+dx*i/2,y+dy*j/2,z+d*dz/2]))
    loft(loops,mat,mat)
  }
  return {tri,quad,cap,loft,both,box,faces}
}

function airliner(m) {
  const {loft,quad,both,cap}=m
  // Centre line rises through the tail cone and dips towards the radome.
  const body=[
    [-19,.2,.18,1.02],[-18.25,.47,.36,1],[-16.5,.92,.8,.79],
    [-14,1.49,1.37,.49],[-11.8,1.83,1.82,.13],[-10,1.93,1.99,0],
    [-6.4,1.93,1.99,0],[13.5,1.93,1.99,0],[15.0,1.9,1.96,-.015],
    [16,1.8,1.87,-.05],[16.9,1.63,1.67,-.14],[17.62,1.36,1.39,-.245],
    [18.05,1.13,1.085,-.36],[18.48,.88,.8,-.42],
    [18.8,.58,.51,-.47],[18.96,.27,.23,-.5],[19,0,0,-.51]
  ]
  // Include the two boundaries of a narrow contrasting pinstripe.
  const bands=[-90,-75,-60,-45,-30,-18,-15,0,15,30,45,60,75,90]
  const angles=bands.concat(bands.slice(1,-1).reverse().map(a=>180-a)).map(a=>a*PI/180)
  loft(body.map(([x,ry,rz,z])=>angles.map(a=>[x,ry*cos(a),z+rz*sin(a)])),
    (k,j,n)=>{
      const side=Math.min(j,n-j-1)
      if(k===0)return 'engine'
      if(k<4)return side<11-k?'accent':'body'
      if(side<5)return 'accent'
      if(side===5)return 'gold'
      return 'body'
    },'trim',null)

  // Cover the curved nose with separate quadrilateral windshield panes.
  function cockpit(x,degrees){
    const i=body.findIndex(r=>r[0]>=x)
    const p=body[i-1],q=body[i],t=(x-p[0])/(q[0]-p[0]),a=degrees*PI/180
    return [x,cos(a)*(p[1]+t*(q[1]-p[1])+.018),
      p[3]+t*(q[3]-p[3])+sin(a)*(p[2]+t*(q[2]-p[2])+.018)]
  }
  both(()=>{
    for(const [x0,x1,low0,high0,low1,high1] of [
      [15.94,16.48,17,35,18,39],[16.55,17.09,18,39,21,44]
    ]){
      for(let k=0;k<4;k++) {
        const patch=(t,h)=>cockpit(x0+t*(x1-x0),(low0+t*(low1-low0))*(1-h)+(high0+t*(high1-high0))*h)
        for(let j=0;j<3;j++) quad(patch(k/4,j/3),patch(k/4,(j+1)/3),
          patch((k+1)/4,(j+1)/3),patch((k+1)/4,j/3),'glass')
      }
    }
    // Bridge from the side panes to the central windshield mullion.
    for(let k=0;k<10;k++) {
      const p=(s,h)=>cockpit(17.17+(2*s-s*s)*(.96-.82*h),(22+22*h)*(1-s)+88*s)
      for(let j=0;j<4;j++)quad(p(k/10,j/4),p(k/10,(j+1)/4),
        p((k+1)/10,(j+1)/4),p((k+1)/10,j/4),'glass')
    }
    const skin=(x,z)=>[x,1.943*Math.sqrt(1-(z/1.99)**2),z]
    // Paired exits and a row of small elliptical windows.
    for(let i=0;i<30;i++) {
      const x=-9.74+i*.795
      if(Math.abs(x-1.35)<.55)continue
      const rim=sample(8,a=>skin(x+.155*cos(a),.32-.205*sin(a)))
      cap(rim,'glass')
    }
    for(const x of [-10.48,1.35,14.23]){
      for(let i=0;i<5;i++){
        const z=-.52+i*.30
        for(const offset of [-.4,.37])quad(skin(x+offset,z),skin(x+offset,z+.3),skin(x+offset+.03,z+.3),skin(x+offset+.03,z),'engine')
      }
      for(const z of [-.52,.95])quad(skin(x-.4,z),skin(x-.4,z+.03),skin(x+.4,z+.03),skin(x+.4,z),'engine')
      cap(sample(8,a=>skin(x+.11*cos(a),.48-.13*sin(a))),'glass')
    }
  })

  // Swept airfoils. Chordwise thickness peaks forward of mid-chord.
  function foil(stations,n,paint,vertical=false){
    const loops=stations.map(([y,front,back,z,h])=>sample(n,t=>{
      const f=(1-cos(t))/2
      const x=front+f*(back-front)
      const dz=z+h*(-sin(t)*(1.42-f)+.15*sin(t)**2)
      return vertical?[x,-dz,y]:[x,y,dz]
    }))
    loft(loops,paint,null,'accent')
    if(n===20) {
      // Flap hinge lines follow the upper surface, including the dihedral.
      for(let k=1;k<=4;k++) {
        const mark=(i,t)=>loops[i][13].map((x,j)=>x+t*(loops[i][14][j]-x)+(j===2?.009:0))
        quad(mark(k,0),mark(k,.08),mark(k+1,.08),mark(k+1,0),'engine')
      }
    }
  }
  both(()=>{
    foil([[.88,5.8,-5.65,-.8,.71],[2.2,4.4,-5.04,-.79,.57],
      [4.65,2.82,-4.3,-.53,.42],[7.8,1.1,-3.85,-.28,.31],
      [13.85,-1.86,-4.61,.25,.18],[16.6,-3.23,-4.91,.6,.12],
      [17.15,-3.57,-5,.81,.11],[17.48,-3.83,-5.05,1.18,.092],
      [17.84,-4.36,-5.22,2.6,.058],[17.89,-4.45,-5.25,2.8,.04]],
    20,(k,j,n)=>k>=8?'gold':k>=6?'accent':j===0||j===n-1?'engine':
      j===10||j===9?'engine':'body')
    foil([[.37,-12.8,-17.1,.81,.29],[1.4,-13.42,-17.32,1,.23],
      [5.85,-16.75,-18.33,1.53,.12],[6.12,-16.91,-18.38,1.59,.087]],
    14,(k,j)=>k===2?'accent':j===0||j===13?'engine':'body')
    // Flap track fairings taper aft, beneath the wing.
    for(const [y,x,z] of [[5.3,-4.15,-.54],[8.4,-3.9,-.28],[12.6,-4.38,.1]]){
      loft([[x-1,0],[x-.38,.125],[x+.76,.16],[x+1.2,0]].map(
        ([a,r])=>oval(a,y,z-.07,r,r,8)),'engine',null)
    }
    // High bypass turbofan, rolled intake lip, fan face, spinner and jet pipe.
    const y=6,z=-2.21
    const ring=(x,r)=>oval(x,y,z,r,r,20)
    loft([ring(.75,.91),ring(1.05,1.04),ring(1.86,1.23),ring(3.8,1.24),
      ring(4.28,1.2),ring(4.48,1.14),ring(4.54,1.04),ring(4.48,.99),ring(4.04,.95)],
      ['engine','accent','accent','accent','engine','body','engine','trim'],'trim','trim')
    loft([ring(-.12,.49),ring(.32,.64),ring(1.07,.68)],['trim','engine'],'trim',null)
    loft([ring(4.061,.248),ring(4.29,.18),ring(4.42,.045)],'engine',null,'gold')
    for(let i=0;i<18;i++){
      const a=i*TAU/18
      const p=(r,d,x)=>[x,y+r*cos(a+d),z+r*sin(a+d)]
      quad(p(.208,0,4.08),p(.932,.24,4.12),p(.932,.39,4.06),p(.226,.25,4.075),'engine')
    }
    // The pylon extends into both the wing and the nacelle.
    foil([[-1.66,3.27,-1.5,-y,.22],[-.28,1.94,-2.1,-y,.16]],12,'body',true)
  })
  foil([[.95,-9.23,-17.2,0,.465],[2.2,-11.24,-17.38,0,.41],
    [3.1,-12.55,-17.54,0,.32],[5.5,-14.72,-18,0,.228],
    [5.93,-15.13,-18.09,0,.19],[7.28,-16.48,-18.36,0,.122],
    [7.63,-16.75,-18.44,0,.086]],16,(k,j,n)=>k===3?'gold':
      k===5?'body':j===0||j===n-1?'engine':'accent',true)
}

export function makeModel(name) {
  const mesh=geometry()
  if(name==='plane')airliner(mesh)
  else if(name==='car')sportsCar(mesh)
  else if(name==='boat')motorYacht(mesh)
  else throw Error('Unknown target model')
  return mesh.faces
}

function sportsCar(m) {
  const {quad,tri,loft,box,both,cap}=m
  // Sculpted belt line. Wheel centres sit below the flared shoulders.
  const sill=[
    [-2.30,.64,-.015,.015],[-2.26,.82,.06,.08],[-2.12,.91,.128,.126],
    [-1.82,.936,.159,.146],[-1.44,.949,.175,.147],[-1.13,.927,.14,.146],
    [-.91,.9,.098,.142],[-.40,.865,.056,.132],[.58,.87,.061,.112],
    [.97,.904,.085,.094],[1.36,.941,.121,.043],[1.67,.923,.095,.004],
    [1.95,.885,.02,-.04],[2.12,.83,-.04,-.116],[2.23,.712,-.129,-.173],
    [2.3,.455,-.192,-.216]
  ]
  const body=sill.map(([x,w,z,c])=>{
    const bottom=Math.abs(x)>2.2?-.462:-.538
    return transverse([[0,bottom],[.87*w,bottom],[.975*w,bottom+.036],
      [.98*w,bottom+.09],[.94*w,-.315],[.992*w,z-.13],[w,z-.06],
      [.96*w,z],[.819*w,z+.012],[.69*w,c+.021],[.32*w,c+.011],[0,c]])
        .map(([y,h])=>[x,y,h])
  })
  loft(body,(k,j,n)=>{
    const i=Math.min(j,n-j-1)
    if(i<2)return 'trim'
    if(i===2)return 'accent'
    if(i===3&&k>=5&&k<9)return 'accent'
    if(i>=7&&i<=8&&k===12)return 'glass'
    return 'body'
  },'trim','trim')
  // Compact glasshouse. These changing sections define a continuous
  // raked rear screen, curved roof, windscreen and two side windows.
  const cabin=[
    [-1.87,.65,.115,.63,.113],[-1.58,.746,.116,.596,.233],
    [-1.09,.774,.105,.57,.451],[-.79,.781,.084,.565,.57],
    [-.68,.78,.076,.566,.595],[-.43,.772,.06,.56,.625],
    [-.34,.767,.056,.559,.627],[.017,.76,.052,.544,.613],
    [.183,.757,.055,.533,.578],[.257,.754,.056,.534,.542],
    [.59,.742,.058,.546,.367],[.928,.726,.064,.578,.165],
    [1.095,.685,.061,.58,.061]
  ]
  loft(cabin.map(([x,w,b,p,z])=>transverse([[0,b-.06],[w,b-.023],[w,b+.027],
    [p+.042,z-.054],[p,z-.009],[p*.78,z+.01],[0,z+.024]]).map(([y,h])=>[x,y,h])),
  (k,j,n)=>{
    const i=Math.min(j,n-j-1)
    if(i===0)return 'body'
    if(i===1)return 'trim'
    if(i===2) return k>=2 && k<11 && k!==5?'glass':k===5?'trim':'body'
    if(i===3)return k>=3 && k<=8?'body':'trim'
    return k<3||k>=9?'glass':'body'
  },null,null)

  both(()=>{
    // Wheel barrel, rim, inset brake disc and split spokes. The tyres
    // share a ground plane at z = −0.65 m.
    for(const x of [-1.45,1.405]) {
      const z=-.292
      const wheel=(y,r)=>sample(20,t=>[x+r*cos(t),y,z-r*sin(t)])
      loft([wheel(.66,.301),wheel(.69,.358),wheel(.933,.358),wheel(.967,.328),
        wheel(.97,.272),wheel(.974,.248),wheel(.951,.232)],
        ['trim','trim','trim','trim','engine','trim'],'trim','glass')
      loft([wheel(.954,.192),wheel(.96,.192)],'engine',null,'engine')
      box(x-.155,.968,z,.073,.008,.166,'gold')
      for(let i=0;i<6;i++){
        const a=TAU*i/6
        const pt=(r,angle,y=.978)=>[x+r*cos(a+angle),y,z-r*sin(a+angle)]
        quad(pt(.049,-.30),pt(.235,.015),pt(.235,.154),pt(.049,.38),'body')
        quad(pt(.112,.032),pt(.235,-.164),pt(.235,-.079),pt(.13,.09),'engine')
      }
      loft([wheel(.978,.068),wheel(.984,.049)],'trim',null,'engine')
      cap(wheel(.986,.034),'accent')
      // Wheel arch lip.
      for(let i=0;i<12;i++){
        const a=(i/12*1.29-.145)*PI,b=((i+1)/12*1.29-.145)*PI
        const p=(t,r,y=.953)=>[x+r*cos(t),y,z+r*sin(t)]
        quad(p(a,.368),p(b,.368),p(b,.393),p(a,.393),'body')
        quad(p(a,.393),p(b,.393),p(b,.393,.84),p(a,.393,.84),'body')
      }
    }
    // Door intake, sill detail, pull handle and rear-view mirror.
    quad([-1.022,.931,.007],[-.54,.891,-.062],[-.922,.899,-.33],[-1.025,.922,-.315],'glass')
    tri([-.922,.904,-.33],[-.54,.893,-.062],[-.57,.886,-.154],'accent')
    box(-.457,.875,-.035,.163,.02,.024,'engine')
    box(-.035,.885,-.465,1.66,.025,.025,'gold')
    loft([oval(.68,.75,.191,.015,.018,8),oval(.74,.939,.175,.055,.04,8),
      oval(.798,.965,.193,.104,.056,8),oval(.87,.94,.194,.045,.035,8)],'accent','glass','accent')
    box(.692,.86,.164,.045,.24,.046,'trim')

    // Thin angled lamps pick up the two changes of plane on the bonnet.
    for(const k of [12,13]) {
      const p=(i,j,h)=>body[i][j].map((v,axis)=>axis===2?v+h:v)
      for(const j of [7,8])quad(p(k,j,.012),p(k,j+1,.012),p(k+1,j+1,.012),p(k+1,j,.012),'glass')
      const u=(i,t)=>p(i,7,.019).map((a,j)=>a+t*(body[i][8][j]-body[i][7][j]))
      quad(u(k,.1),u(k,.32),u(k+1,.32),u(k+1,.1),'gold')
      quad(u(k,.47),u(k,.85),u(k+1,.85),u(k+1,.47),'body')
    }
    box(2.245,.561,-.35,.114,.285,.114,'glass')
    for (let i=0;i<3;i++)box(2.304,.55,-.393+.04*i,.012,.223,.009,'engine')
    box(-2.281,.672,-.063,.036,.287,.088,'glass')
    box(-2.304,.655,-.058,.026,.3,.032,'gold')
    // Rolled exhaust and inset pipe.
    loft([oval(-2.355,.539,-.371,.075,.06,12),oval(-2.24,.539,-.371,.077,.068,12)],
      'engine','engine',null)
    cap(oval(-2.357,.539,-.371,.061,.047,12),'trim',true)
    box(-2.148,.575,.173,.058,.044,.106,'trim')
  })
  // Dark central intake and the rear lip spoiler.
  box(2.302,0,-.344,.016,.816,.149,'glass')
  for(let j=-6;j<=6;j++)box(2.314,j*.06,-.344,.016,.011,.132,'trim')
  box(-2.302,0,-.153,.013,1.12,.058,'accent')
  loft([[-.874,.166],[-.69,.208],[.69,.208],[.874,.166]].map(([y,z])=>
    sample(8,t=>[-2.16+.103*cos(t),y,z-.021*sin(t)])),'accent','accent')
}

function motorYacht(m) {
  const {loft,box,quad,both,cap}=m
  // Frames from the rounded stern to the sharply raked bow. The bilge
  // transitions from a broad planing surface aft to a deep V forward.
  const stations=[
    [-16.36,2.97,.1],[-16.08,3.67,.1],[-15.23,4.26,.11],
    [-13.75,4.55,.12],[-10,4.66,.16],[-3,4.74,.21],[2.3,4.71,.3],
    [6.37,4.49,.42],[10.48,3.83,.7],[13.65,2.92,.98],
    [16.19,1.45,1.21],[17.8,.065,1.4]
  ]
  const hull=stations.map(([x,w,z])=>{
    const k=Math.max(0,(x-6)/12)
    const depth=-3.23+.5*k+.24*Math.max(0,-x-10)/6
    return transverse([[0,depth],[.45*w,depth+.28+.63*k],[.76*w,-2.53+k],
      [.88*w,-2.12+.73*k],[.915*w,-1.83+.59*k],[.921*w,-1.73+.59*k],
      [.96*w,-.91+.9*z],[.986*w,-.33+z],[w,z-.23],[w,z],[.91*w,z],[0,z]])
      .map(([y,h])=>[x-Math.max(0,z-h)*k*k*.53,y,h])
  })
  loft(hull,(k,j,n)=>{
    const i=Math.min(j,n-j-1)
    if(i<3)return 'trim'
    if(i===4)return 'gold'
    if(i===8||i===9)return 'body'
    if(i===10)return 'engine'
    if(i===6&&k>=4&&k<=7)return 'glass'
    return 'accent'
  },'body','accent')

  function slab(x,y,z,l,w,h,r,mat) {
    loft([rounded(x,y,z,l/2,w/2,r),rounded(x,y,z+h,l/2,w/2,r)],mat,mat)
  }
  // Bathing platform and aft steps.
  slab(-16.51,0,-1.64,2.66,6.3,.46,.6,'body')
  slab(-16.78,0,-1.18,1.95,5.97,.11,.45,'engine')
  for(let i=0;i<5;i++)box(-16.56+i*.275,0,-.974+i*.253,.64,4.25,.25,'body')

  // Wrapped salon windows and a second, recessed wheelhouse deck.
  loft([
    rounded(-2.22,0,.094,9.53,3.82,1.42,4),
    rounded(-2.22,0,.9,9.48,3.79,1.48,4),
    rounded(-2.28,0,1.06,9.38,3.74,1.54,4),
    rounded(-2.73,0,2.69,8.63,3.5,1.78,4),
    rounded(-2.9,0,2.89,8.78,3.61,1.78,4)
  ],['body','trim','glass','body'],null,'body')
  slab(-3.9,0,2.83,20.8,8.1,.31,1.69,'body')
  slab(-3.97,0,3.14,20,7.56,.07,1.5,'engine')
  loft([
    rounded(-1.14,0,3.21,6.24,3.14,1.15,4),
    rounded(-1.17,0,3.76,6.19,3.05,1.23,4),
    rounded(-1.44,0,4.96,5.54,2.84,1.29,4),
    rounded(-1.62,0,5.12,5.67,2.91,1.31,4)
  ],['body','glass','trim'],null,'body')
  slab(-2.69,0,5.09,14.24,6.39,.27,1.54,'body')
  slab(-2.43,0,5.36,9.18,4.65,.06,.84,'glass')
  // Swept radar mast, rotating bar and VHF aerials.
  loft([rounded(-3.22,0,5.43,1.39,.81,.32),
    rounded(-4.14,0,6.92,.68,.46,.26),rounded(-4.39,0,7.4,.37,.31,.21)],
    ['body','trim'],null,'body')
  box(-4.38,0,7.49,.34,3.9,.17,'body')
  box(-4.38,0,7.58,.27,1.65,.07,'accent')
  loft([plan(-4.41,0,7.5,.076,.076,6),plan(-4.86,0,8.95,.024,.024,6)],'engine',null,'engine')

  // A lightweight frame around the deck. Each rail spans consecutive
  // stations so the visible handrail follows the same flare as the hull.
  function tube(a,b,r,mat='engine') {
    const d=b.map((x,i)=>x-a[i]),len=Math.hypot(...d)
    const [x,y,z]=d.map(v=>v/len),xy=Math.hypot(x,y)
    const u=xy>1e-6?[y/xy,-x/xy,0]:[1,0,0]
    const v=[y*u[2]-z*u[1],z*u[0]-x*u[2],x*u[1]-y*u[0]]
    const loop=p=>sample(5,t=>p.map((s,k)=>s+r*(cos(t)*u[k]+sin(t)*v[k])))
    loft([loop(a),loop(b)],mat,null)
  }

  both(()=>{
    // Railings, window mullions and the aft flybridge pillars.
    const rail=stations.map(([x,w,z])=>[x,w*.978,z+.71])
    for(let i=0;i<rail.length;i++) {
      const [x,y,z]=rail[i]
      tube([x,y,z-.72],rail[i],.037)
      if(i)tube(rail[i-1],rail[i],.056,'body')
    }
    for(const x of [-8.96,-6.27,-3.65,-1.03,1.63,4.27])
      tube([x,3.755,.96],[x-.6,3.52,2.71],.093,'body')
    for(const x of [-4.43,-1.12,2.3])
      tube([x,3.056,3.74],[x-.53,2.85,5.03],.083,'body')
    tube([-10.31,3.61,.32],[-8.43,3.72,3.06],.231,'body')
    tube([-7.19,2.96,3.12],[-5.92,2.94,5.23],.193,'body')
    // Side lights and strip along the centre of the glazing.
    for(const i of [4,5,6,7]) {
      const p=(i,j)=>hull[i][j].map((v,k)=>k===1?v+.016:v)
      const at=(i,t)=>p(i,6).map((v,k)=>v+t*(p(i,7)[k]-v))
      quad(at(i,.18),at(i,.31),at(i+1,.31),at(i+1,.18),'accent')
    }
    for(const x of [-13.23,-12.31,-11.39]){
      const y=4.52+.03*(x+13.75)
      cap(sample(10,t=>[x+.252*cos(t),y,-.503-.145*sin(t)]),'glass')
    }
    // Radomes on short pedestals.
    const x=-5.84,y=1.83
    loft([plan(x,y,5.37,.38,.38,12),plan(x,y,5.78,.32,.32,12),
      plan(x,y,5.94,.59,.59,12),plan(x,y,6.35,.56,.56,12),
      plan(x,y,6.59,.39,.39,12),plan(x,y,6.69,.15,.15,12)],
      ['trim','engine','body','body','body'],null,'body')
    // Aft loungers and a raised sun pad on the bow.
    slab(-12.16,1.68,3.21,2.75,1.37,.33,.32,'body')
    slab(-11.84,1.68,3.54,1.97,1.21,.1,.26,'accent')
    slab(9.76,1.08,.92,3.39,1.96,.2,.29,'body')
    slab(9.83,1.08,1.12,2.96,1.71,.085,.22,'accent')
    box(8.43,1.075,1.27,.47,1.64,.19,'body')
    tube([-14.71,3.22,.1],[-14.71,3.22,.83],.115,'engine')
    box(-14.71,3.22,.89,.67,.18,.16,'trim')
  })
  slab(9.7,0,.31,4.23,4.53,.61,.74,'body')
  slab(-13.48,0,.08,2.63,5.27,.36,.65,'body')
  slab(-13.48,0,.44,2.4,5,.13,.6,'accent')
  box(-15.99,0,-.25,.37,5.9,.095,'gold')
}
