// Parametric coachwork in metres. +Z is the nose. Each rigid part is batched by finish.
import * as T from './three.module.js'
const {sin,cos,PI,sqrt,abs,exp,max,min}=Math,tau=PI*2
const lerp=(a,b,t)=>a+(b-a)*t,clamp=t=>max(0,min(1,t)),bell=(x,w)=>exp(-((x/w)**2))
const V=p=>new T.Vector3(...p)
export const editions={
 apollo:['Apollo Intensa Emozione','#59238b'],
 gt3:['Porsche 911 GT3 RS','#f3f5fa'],
 chiron:['Bugatti Chiron','#238ee6']
}
export function buildCar(id,finish,show=false){
 const A=id==='apollo',P=id==='gt3',B=id==='chiron'
 const root=new T.Group(),batches=new Map()
 const steps=show?2:1
 function material(name,color,metalness,roughness,extra={}){
  const m=new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide,...extra})
  m.name=name;return m
 }
 const paint=new T.MeshPhysicalMaterial({name:'Enamel',color:finish||editions[id][1],metalness:.52,roughness:.215,clearcoat:1,clearcoatRoughness:.085,side:T.DoubleSide})
 const rubber=material('Rubber',0x141518,0,.71),black=material('Recess',0x060709,.08,.65)
 const carbon=material('Carbon',0x20232a,.47,.32),trim=material('Trim',0x10131b,.44,.2)
 const rim=material('Forged',A?0x675240:P?0x414449:0x888e9b,.86,.23)
 const silver=material('Machined',0xbfc4cc,.88,.19),steel=material('Ceramic',0x59585b,.62,.48)
 const accent=material('Accent',A?0xf2af46:P?0xe1341b:0x50b6ff,.4,.26)
 const glass=material('Glass',0x0a1522,.55,.095)
 const tail=material('BrakeLens',0xb40008,.27,.18,{emissive:0xff0711,emissiveIntensity:1.45})
 const led=material('DRL',0xe7ffff,.15,.16,{emissive:0xb6e5ff,emissiveIntensity:2.2})
 const body=root
 let part=root
 function add(m,points,idx){
  let mats=batches.get(part)
  if(!mats)batches.set(part,mats=new Map())
  if(!mats.has(m))mats.set(m,{pos:[],idx:[]})
  const data=mats.get(m),base=data.pos.length/3
  for(const p of points)data.pos.push(...p)
  for(const i of idx)data.idx.push(base+i)
 }
 function surface(m,n,k,fn){
  const p=[],ix=[]
  for(let j=0;j<=k;j++)for(let i=0;i<=n;i++){
   const a=p.length,b=a+n+1
   if(j<k&&i<n)ix.push(a,a+1,b,b,a+1,b+1)
   p.push(fn(i/n,j/k))
  }
  add(m,p,ix)
 }
 function face(m,...p){
  const ix=[]
  for(let i=2;i<p.length;i++)ix.push(0,i-1,i)
  add(m,p,ix)
 }
 function slab(m,p,delta){
  const q=p.map(v=>v.map((x,i)=>x+delta[i]))
  face(m,...p);face(m,...q)
  p.forEach((v,i)=>{let j=(i+1)%p.length;face(m,v,p[j],q[j],q[i])})
 }
 function tube(m,p,r,n=6){
  const curve=new T.CatmullRomCurve3(p.map(V)),count=p.length===2?1:(p.length-1)*3
  const f=curve.computeFrenetFrames(count,false)
  surface(m,n,count,(a,t)=>{
   const i=Math.round(t*count)
   return curve.getPointAt(t).addScaledVector(f.normals[i],r*cos(a*tau)).addScaledVector(f.binormals[i],r*sin(a*tau)).toArray()
  })
 }
 function oval(m,x,y,z,w,h,l,n=16){
  surface(m,n,n/2,(u,v)=>[x+w*cos(tau*u)*sin(PI*v),y+h*cos(PI*v),z+l*sin(tau*u)*sin(PI*v)])
 }
 function loft(rows,u){
  let i=min(rows.length-2,Math.floor(u)),f=u-i
  const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(i+2,rows.length-1)]
  return b.map((v,j)=>v+.5*f*(c[j]-a[j]+f*(2*a[j]-5*v+4*c[j]-d[j]+f*(3*(v-c[j])+d[j]-a[j]))))
 }
 const sides=[-1,1],front=P?1.22:B?1.35:1.38,rear=P?-1.23:B?-1.36:-1.33
 const nose=P?2.25:B?2.27:2.36,back=P?-2.2:B?-2.32:-2.41
 const half=A?1.066:P?.982:1.024
 function width(z){
  return half-(A?.163:P?.069:.081)*bell(z,.88)-(P?.273:A?.151:.21)*clamp((z-1.61)/(nose-1.61))**2-(P?.15:.083)*clamp((-z-1.73)/(-back-1.73))**2
 }
 function deck(z){
  return (P?.83:B?.79:.719)-(A?.37:P?.31:.329)*clamp((z-.5)/(nose-.5))**1.47+.051*bell(z+1.43,.76)-.037*bell(z-back,.3)
 }
 function ridge(z){
  return .735+.146*bell(z-front,.59)+.181*bell(z-rear,.69)-(A?.36:P?.27:.22)*clamp((z-1.53)/(nose-1.53))**1.45
 }
 function top(z,u){
  const a=clamp((u-(A?.34:.22))/(A?.46:.56)),blend=a*a*(3-2*a)
  return lerp(deck(z),ridge(z),blend)-.15*clamp((u-.78)/.22)**2-.021*u*u
    -(A?.085:.035)*bell(u-.51,.115)*bell(z-1.59,.73)
 }
 function skin(z,y){return width(z)-.041*clamp((.45-y)/.34)**2-.027*bell(y-.47,.135)*bell(z,.91)}
 function arch(z){
  const d=min(abs(z-front),abs(z-rear))
  return d<.396?.376+sqrt(.396**2-d*d):.376-.24*clamp((d-.396)/.033)
 }
 function point(s,z,u,h=0){return [s*u*width(z),top(z,u)+h,z]}
 function bumper(s,u,y,end,d=0){
  const z=end===1?nose:back
  return [s*u,y,z+end*(d+(end===1?.195:.113)*(1-(u/width(z))**2))]
 }
 const cabin=A?[[-1.55,.795,.315],[-.91,1.007,.413],[-.5,1.123,.474],[-.07,1.147,.488],[.38,1.063,.51],[1.23,.601,.738]]:
 P?[[-1.98,.818,.56],[-1.35,1.044,.598],[-.75,1.243,.606],[-.12,1.303,.625],[.48,1.22,.62],[1.23,.743,.72]]:
 [[-1.7,.825,.47],[-1.03,1.066,.56],[-.51,1.19,.581],[.04,1.211,.603],[.56,1.111,.636],[1.34,.661,.756]]
 for(const s of sides){
  // Separate waist, shoulder and rolled lips keep the wheel openings circular.
  for(const [lo,hi,segments] of [[back,rear-.396,17],[rear-.396,rear+.396,34],[rear+.396,front-.396,42],[front-.396,front+.396,34],[front+.396,nose,17]]){
   const sample=u=>lerp(lo,hi,segments===42?u:.5-.5*cos(u*PI))
   surface(paint,segments*steps,19*steps,(u,t)=>point(s,sample(u),t))
   surface(paint,segments*steps,7,(u,t)=>{
    const z=sample(u),y=lerp(arch(z),top(z,1),t)
    const roll=clamp((-z-1.79)/(-back-1.79))
    const tuck=roll*roll*(.026+.065*clamp((.48-y)/.35))
    return [s*(lerp(skin(z,y),width(z),t*t)-tuck*(1-t*t)),y,z]
   })
  }
  for(const z of [front,rear]){
   surface(black,44,2,(a,b)=>[s*(width(z)-.018-.32*b),.367+.39*sin(PI*a),z+.39*cos(PI*a)])
   surface(paint,48,4,(a,b)=>{
    const q=z+(.396+.022*b)*cos(PI*a)
    return [s*(width(q)+.006+.006*sin(PI*b)),.369+(.396+.022*b)*sin(PI*a),q]
   })
  }
  function roof(a,u){
   const [z,h,w]=loft(cabin,a)
   return [s*w*u,h-.059*u*u,z-(a>4?.215*(a-4):a<1?-.105*(1-a):0)*u*u]
  }
  function windowAt(a,b){
   const p=roof(a,1),z=p[2],bottom=top(z,.793)
   return [s*(lerp(abs(p[0]),width(z)*.813,b)+.024*sin(b*PI)),lerp(p[1],bottom,b),z]
  }
  for(const [l,r,m] of [[0,1.69,glass],[1.69,3.78,A?carbon:paint],[3.78,5,glass]])
   surface(m,18*steps,13*steps,(u,t)=>roof(lerp(l,r,u),t))
  for(const [l,r,m] of [[0,1.8,paint],[1.8,1.93,trim],[1.93,4.77,glass],[4.77,5,paint]])
   surface(m,17*steps,8,(u,t)=>windowAt(lerp(l,r,u),t))
  for(const t of [0,1])tube(trim,Array.from({length:15},(_,i)=>windowAt(1.79+i*3/14,t)),.011)
  tube(A?carbon:paint,Array.from({length:16},(_,i)=>roof(i/3,1)),.022)
  tube(trim,[[s*.735,.767,.59],[s*.86,.826,.54],[s*.989,.87,.438]],.018)
  oval(paint,s*1.01,.895,.435,.131,.055,.088)
  oval(trim,s*1.01,.887,.403,.133,.048,.069)
  oval(silver,s*1.012,.893,.357,.11,.035,.016)
  // Side skirts, intake cavities and shut lines.
  const side=(z,y,d=.008)=>[s*(skin(z,y)+d),y,z]
  slab(carbon,[side(-.921,.167,.069),side(-.61,A?.292:.187,.057),side(.922,.145,.046),side(.834,.103,.069),side(-.91,.103,.064)],[-s*.164,0,0])
  tube(black,[side(-.6,.712),side(-.53,.465),side(-.5,.234),side(.41,.196),side(.647,.228),side(.75,.61),side(.705,.745)],.006)
  tube(trim,[side(-.32,.64,.016),side(-.18,.651,.016)],.013)
  if(A){
   face(black,side(-.94,.737,.046),side(.59,.572,.045),side(-.52,.233,.053),side(-.82,.271,.069))
   slab(carbon,[side(-.835,.709,.065),side(.6,.569,.063),side(.385,.526,.06),side(-.66,.52,.066)],[-s*.13,-.024,0])
   tube(paint,[side(-.84,.263,.077),side(-.43,.256,.084),side(.27,.469,.068),side(.61,.573,.051)],.032)
  }else if(B){
   surface(trim,28,9,(u,v)=>side(lerp(.58,-.14-.603*sin(u*PI),v),.21+.56*u,.035))
   tube(silver,Array.from({length:27},(_,i)=>side(.56-1.31*sin(i*PI/26),.504+.299*cos(i*PI/26),.056)),.019)
  }else{
   face(black,side(-.95,.68,.03),side(-.59,.665,.03),side(-.781,.464,.034),side(-.929,.396,.032))
  }
  for(const end of sides){
   const z=end===1?nose:back
   surface(paint,30,10,(u,t)=>{
    const corner=end===-1?(.026+.065*clamp((.48-lerp(.136,top(z,1),t))/.35))*(1-t*t):0
    return bumper(s,u*(width(z)-corner),lerp(.136,top(z,u),t),end,end===-1?.024*sin(PI*t)*(1-u*u):0)
   })
   surface(paint,26,3,(u,t)=>bumper(s,u*width(z),top(z,u),end,-(1-t)*(1-u*u)*(end===1?.195:.113)))
  }
  const frontP=(x,y,d=.024)=>bumper(s,x,y,1,d),backP=(x,y,d=.037)=>bumper(s,x,y,-1,d)
  function tunnel(rows){
   const pts=rows.map(([x,y])=>frontP(x,y,.057))
   face(black,...pts)
   tube(carbon,[...pts,pts[0]],.017)
  }
  tunnel([[.355,.18],[.79,.149],[.828,A?.335:.408],[.52,.338]])
  if(B){
   surface(black,22,6,(a,t)=>frontP(.226*t*cos(a*PI),.146+.35*t*sin(a*PI),.105))
   tube(silver,Array.from({length:21},(_,i)=>frontP(.235*cos(i*PI/20),.14+.36*sin(i*PI/20),.116)),.014)
   for(let i=1;i<=6;i++)tube(carbon,[frontP(.032*i,.152,.113),frontP(.032*i,.15+.323*sqrt(1-(i/7)**2),.113)],.004)
  }else tunnel([[0,.131],[.283,.147],[.402,.301],[0,.274]])
  for(let j=0;j<3;j++)tube(carbon,[frontP(.55,.197+j*.048,.078),frontP(.798,.19+j*.059,.075)],.011)
  const lip=[frontP(0,.114,.119),frontP(.428,.107,.114),frontP(.916,.125,.129),[s*1.01,.122,nose-.398],[s*.55,.113,nose-.36],[0,.113,nose-.275]]
  slab(carbon,lip,[0,.041,0])
  function hood(x,z,h=.01){return point(s,z,x/width(z),h)}
  function band(m,rows,r,h){
   const line=new T.CatmullRomCurve3(rows.map(([x,z])=>new T.Vector3(x,0,z)))
   surface(m,30,4,(a,t)=>{
    const p=line.getPoint(a),d=line.getTangent(a)
    return hood(p.x+d.z*r*(t-.5),p.z-d.x*r*(t-.5),h)
   })
  }
  if(P){
   const lamp=(a,b,d)=>hood(.692+.151*b*cos(tau*a),1.794+.209*b*sin(tau*a),d)
   surface(trim,52,7,(a,b)=>lamp(a,b,.021))
   surface(led,52,2,(a,b)=>lamp(a,.838+.064*b,.035))
   for(const x of [-.05,.05])for(const z of [-.069,.069]){
    oval(silver,...hood(.692+x,1.794+z,.031),.039,.023,.045)
    oval(led,...hood(.692+x,1.794+z,.043),.026,.024,.031)
   }
   for(let i=0;i<6;i++)band(carbon,[[.788,1.01+i*.068],[.925,1.034+i*.068]],.042,.019)
   band(black,[[.197,1.132],[.292,1.38],[.384,1.628]],.185,.014)
  }else if(B){
   band(trim,[[.37,2.038],[.641,1.98],[.823,1.853]],.144,.024)
   for(let i=0;i<4;i++){
    const x=.401+i*.104,z=2.04-.029*i-.008*i*i
    band(led,[[x,z],[x+.074,z-.031]],.052,.04)
   }
  }else{
   const lights=[[.377,2.134],[.632,2.047],[.793,1.896],[.91,1.52]]
   band(carbon,lights,.135,.028);band(led,lights,.029,.046)
   band(led,[[.795,1.891],[.676,1.812],[.592,1.72]],.024,.048)
   band(black,[[.168,1.184],[.273,1.547],[.451,1.949]],.208,.013)
   band(carbon,[[.153,1.241],[.277,1.536],[.457,1.904]],.039,.027)
   for(let j=0;j<3;j++){
    const z=nose-.238-j*.123,y=.172+j*.067
    slab(carbon,[[s*.796,y,z+.169],[s*1.017,y+.048,z+.084],[s*1.039,y+.096,z-.13],[s*.811,y+.023,z-.091]],[0,.017,0])
   }
   tube(accent,lip.slice(0,4),.006)
   for(let j=0;j<5;j++)band(black,[[.821,1.02+j*.059],[.964,1.018+j*.06]],.036,.012)
  }
  band(trim,[[.387,1.003],[.473,1.572],[.432,2.086]],.006,.007)
  // Rear valance, lamps, mesh and carbon diffuser.
  // Wrap both ends of the mesh around the shoulder. Form a curved lower lip
  // and an upturned diffuser rather than ending the body on a flat vertical plane.
  const endWidth=width(back)
  surface(trim,34,9,(u,t)=>{
   const x=u*(endWidth-.014-.071*(1-t)**2)
   return backP(x,lerp(.407+.067*u**4,.701-.052*u**3,t),.037+.012*sin(PI*t))
  })
  surface(black,28,7,(u,t)=>backP((endWidth-.053-.049*(1-t))*u,lerp(.123+.052*u*u,.39+.084*u**4,t),.048))
  surface(paint,42,8,(u,t)=>backP((endWidth-.026)*u,.389+.083*u**3+.039*t,.053+.023*sin(t*PI)))
  surface(carbon,32,6,(u,t)=>backP((endWidth-.045)*u,.128+.066*u**3-.031*sin(t*PI),.093-.52*t))
  surface(carbon,6,1,(u,t)=>{
   const x=endWidth-.045-.057*t
   return backP(x,lerp(.194-.031*sin(u*PI),.175,t),.093-.52*u-.045*t)
  })
  for(let h=0;h<3;h++){
   const q=A?.48:P?.35:.56
   tube(carbon,[[q,.22+.047*h],[q+.126,.224+.047*h],[endWidth-.087,.262+.047*h]].map(([x,y])=>backP(x,y,.071)),.012)
  }
  if(!A)tube(tail,[[.594,.319],[.685,.326],[endWidth-.09,.351]].map(([x,y])=>backP(x,y,.09)),.009)
  if(!A)tube(silver,[[0,.441],[.36,.441],[.69,.466],[endWidth-.05,.507]].map(([x,y])=>backP(x,y,.067)),.004)
  if(show&&!A)for(let j=0;j<(B?4:1);j++)for(let i=0;i<4;i++){
   const x=.461+i*.063,y=.697-j*.018
   if(B||P&&j<1)oval(trim,s*x,y,backP(x,y,.05)[2],.016,.005,.006,8)
  }
  if(show)for(let i=0;i<24;i++)for(let j=0;j<6;j++){
   const x=.02+i*.032+j%2*.016,y=.46+j*.035
   const pts=Array.from({length:6},(_,k)=>backP(x+.016*cos(k*PI/3),y+.018*sin(k*PI/3),.044))
   for(let k=0;k<6;k++){
    const q=pts[(k+1)%6],p=pts[k]
    face(carbon,p,q,[q[0],q[1]+.003,q[2]],[p[0],p[1]+.003,p[2]])
   }
  }
  const blade=(rows,r)=>tube(tail,rows.map(([x,y])=>backP(x,y,.084)),r)
  if(B){
   for(let j=0;j<15;j++){
    const x=.025+j*.054
    tube(tail,[backP(x,.602+.022*x*x,.076),backP(x+.028,.608+.026*x*x,.076)],.006)
   }
  }
  if(A){
   blade([[.165,.567],[.474,.641],[.715,.669],[.923,.715]],.016)
   blade([[.451,.637],[.682,.567],[.827,.455]],.021)
   blade([[.269,.479],[.523,.542],[.769,.464]],.011)
   tube(paint,[backP(.247,.383,.078),backP(.728,.374,.086),backP(.962,.558,.051)],.037)
  }else if(P){
   blade([[0,.661],[.57,.66],[.778,.648],[.84,.603],[.727,.568],[.589,.591]],.018)
   for(let j=0;j<8;j++)band(carbon,[[.07,-1.773-.048*j],[.55,-1.773-.048*j]],.025,.022)
  }else blade([[0,.589],[.576,.589],[.766,.591],[.913,.619]],.021)
  for(let j=0;j<(A?5:3);j++){
   const x=s*(.211+j*(A?.161:.244))
   slab(carbon,[[x,.092,back+.394],[x,.084,back-.151],[x,A?.314:.235,back-.19],[x,.169,back+.402]],[s*.019,0,0])
  }
  if(!P)for(let j=0;j<6;j++)band(carbon,[[.077,-1.481-j*.116],[.55,-1.554-j*.116]],.061,.022)
 }
 // Rolled metal exhaust outlets, hollow with dark inner walls.
 const tips=A?[[-.107,.456],[.107,.456],[0,.639]]:P?[[-.104,.24],[.104,.24]]:[[-.336,.279],[-.119,.279],[.119,.279],[.336,.279]]
 for(const [x,y] of tips){
  const end=(a,r,z)=>[x+r*cos(tau*a),y+r*sin(tau*a),back-z]
  surface(steel,36,1,(u,t)=>end(u,.082,.062+.157*t))
  surface(silver,36,2,(u,t)=>end(u,.082-.009*t,.219+.004*sin(PI*t)))
  surface(black,36,1,(u,t)=>end(u,.073,.137+.082*t))
  surface(black,36,1,(u,t)=>end(u,.073*t,.138))
 }
 if(!B){
  const y=A?1.319:1.285,z=back+.102,w=A?1.087:.984
  for(const s of sides){
   const x=s*(A?.44:.578)
   slab(carbon,[[x,.762,z+.485],[x,y+.02,z-.117],[x,y+.033,z+.051],[x,.78,z+.665]],[s*.027,0,0])
   slab(carbon,[[s*w,y-.139,z-.231],[s*w,y+.133,z-.182],[s*w,y+.08,z+.222],[s*w,y-.036,z+.213]],[s*.022,0,0])
   if(A)face(paint,[s*(w+.024),y-.058,z-.188],[s*(w+.024),y+.076,z-.134],[s*(w+.024),y+.048,z+.193])
  }
  for(let j=0;j<2;j++)surface(carbon,40,16,(u,t)=>{
   const x=u*2-1
   return [x*w,y-j*.094+.04*x*x+.021*sin(t*tau)-.024*cos(t*tau),z+.156*cos(t*tau)+j*.109+.04*x*x]
  })
  if(A){
   slab(carbon,[[-.014,1.129,-.23],[-.014,.754,-2.33],[-.014,1.278,-2.251],[-.014,1.198,-1.35]],[.028,0,0])
   oval(carbon,0,1.145,-.531,.182,.096,.43,28)
   oval(black,0,1.163,-.192,.139,.062,.12)
   tube(accent,[[-1.07,1.376,z-.113],[0,1.337,z-.156],[1.07,1.376,z-.113]],.007)
  }
 }else{
  surface(paint,30,10,(u,t)=>[(u-.5)*1.645,.783+.02*sin(tau*t),back+.065+.119*cos(tau*t)])
 }
 slab(black,[[-.81,.117,back],[.81,.117,back],[.81,.117,nose],[-.81,.117,nose]],[0,.037,0])
 // Steering pivots contain stationary callipers and rotating hubs.
 for(const side of sides)for(const z of [front,rear]){
  const pivot=new T.Group(),rotor=new T.Group()
  pivot.name=z===front?'Steering':'RearAxle';rotor.name='Spin'
  pivot.position.set(side*(half-.119),.354,z);root.add(pivot);pivot.add(rotor)
  const wheel=(x,r,a)=>[side*x,r*cos(a),r*sin(a)]
  const ring=(m,x1,r1,x2,r2)=>surface(m,40*steps,1,(a,t)=>wheel(lerp(x1,x2,t),lerp(r1,r2,t),tau*a))
  part=pivot
  oval(accent,side*.077,.015,-.2,.049,.145,.051)
  part=rotor
  const profile=[[-.151,.265],[-.159,.319],[-.134,.349],[-.11,.354],[.102,.354],[.128,.346],[.151,.318],[.142,.269]]
  surface(rubber,48*steps,18,(a,t)=>wheel(...loft(profile,t*7),a*tau))
  ring(rubber,-.155,.268,.139,.268);ring(rim,.143,.273,.152,.248)
  ring(steel,.046,0,.046,.229);ring(trim,.049,.022,.049,.101)
  ring(silver,.154,.268,.155,.264);ring(trim,.139,.278,.157,.281)
  if(show){
   for(let j=0;j<4;j++)ring(black,-.084+j*.055,.356,-.08+j*.055,.356)
   for(let i=0;i<48;i++)for(let j=0;j<3;j++){
    const a=i*tau/48+j*.045,r=.157+j*.026
    surface(black,7,1,(t,b)=>[side*.05,r*cos(a)+.004*cos(t*tau)*b,r*sin(a)+.004*sin(t*tau)*b])
   }
  }
  const count=A?7:P?10:5
  for(let i=0;i<count;i++){
   const a=i*tau/count
   for(const d of sides){
    const f=a+d*(P?.062:A?.145:.215)
    slab(rim,[wheel(.104,.041,a-.197),wheel(.148,.269,f-.037),wheel(.151,.27,f+.037),wheel(.117,.045,a+.18)],[-side*.032,0,0])
    tube(silver,[wheel(.124,.076,a),wheel(.154,.258,f)],.0035)
   }
  }
  ring(rim,.128,.075,.135,0);ring(accent,.136,.045,.138,.031);ring(black,.14,.031,.14,0)
  for(let i=0;i<5;i++)oval(silver,...wheel(.139,.057,tau*i/5),.008,.007,.007,8)
 }
 for(const [parent,mats] of batches)for(const [mat,{pos,idx}] of mats){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setIndex(idx);geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,mat);mesh.name=mat.name;parent.add(mesh)
 }
 return root
}
