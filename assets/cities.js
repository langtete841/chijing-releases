// Each atlas row has its own skyline. Blend on approach to the next reach.
const cities=(()=>{
 function view(i){
  if(MAP.id!=='jiuzhou')return [-1,-1,0]
  const f=i/N
  for(const [end,a,b] of [[.24,0,1],[.52,1,2],[.72,2,3],[.835,3,4],[.92,4,2],[1,2,0]])
   if(f<end)return [a,b,smooth((f-end+.012)/.012)]
  return [0,0,0]
 }
 const glassWall=[53,67,83],warm=[757,146,44],ice=[607,195,238],red=[184,46,26],roof=[35,66,68],stone=[133,117,99]
 function build(i,point,quad,rand){
  const id=sectionAt(i/N).id
  const anchor=point(i,0),[a,b]=road(i)
  let axis=0,angle=0,shift=0
  const p=(x,y,z)=>{
   if(angle){
    const t=x-axis
    x=axis+t*cos(angle)-z*sin(angle)
    z=shift+z*cos(angle)+t*sin(angle)
   }
   return [anchor[0]+b*x+a*z,anchor[1]+y,anchor[2]-a*x+b*z]
  }
  const face=(c,...v)=>quad(1,...v.map(u=>p(...u)),c)
  function tier(x,y,z,w,d,h,c,top=w,depth=d,lift=0){
   const ring=(w,d,h)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[x+u*w,h,z+v*d])
   const lo=ring(w,d,y),hi=ring(top,depth,y+h)
   for(let k=0;k<4;k++){
    let j=(k+1)%4
    if(c===glassWall){
     // Negative U distinguishes local facade coordinates from positive swim phases.
     const width=k%2?d:w,origin=-1-100*((i+3*k)%73)
     quad(1,...[lo[k],lo[j],hi[j],hi[k]].map(u=>p(...u)),c,[origin,y,origin-width*2,y,origin-width*2,y+h,origin,y+h])
    }else if(!lift)face(c,lo[k],lo[j],hi[j],hi[k])
    else{
     const mid=lo[k].map((v,n)=>(v+lo[j][n])/2)
     mid[1]-=lift
     face(c,lo[k],mid,mid,hi[k]);face(c,mid,lo[j],hi[j],hi[k])
    }
   }
   face(c,...hi)
  }
  function hall(x,z,levels,base){
   tier(x,-3,z,8,7,base+3,stone,7.5,6.5)
   for(let k=0;k<levels;k++){
    const y=base+4.6*k,w=6.7-k*.85
    tier(x,y,z,w,w*.8,3.1,k?red:[214,194,154])
    tier(x,y+.78,z,w+.03,w*.8+.03,1.65,warm)
    for(const s of [-1,1])for(let j=-3;j<=3;j++){
     tier(x+w*j/3,y,z+s*w*.8,.14,.16,3.2,red)
     tier(x+s*w,y,z+w*.8*j/3,.15,.14,3.2,red)
    }
    // Shadowed timber brackets, projecting balconies and ridge caps.
    tier(x,y+2.68,z,w+.55,w*.8+.55,.37,[72,43,34],w+1,w*.8+.85)
    tier(x,y+.1,z,w+.86,w*.8+.67,.19,[105,52,38])
    for(const sign of [-1,1]){
     tier(x+sign*(w+.7),y+.86,z,.066,w*.8+.6,.089,red)
     for(let m=-2;m<=2;m++)tier(x+sign*(w+.7),y+.3,z+m*w*.4,.075,.078,.65,red)
    }
    tier(x,y+3.26,z,w+1.58,w+1,.18,warm,w+1.46,w+.9,.45)
    tier(x,y+3.44,z,w+1.46,w+.9,k===levels-1?3.5:1.22,roof,k===levels-1?.24:w-1,k===levels-1?.24:w-1,.48)
   }
   tier(x,base+levels*4.6+2,z,.31,.31,1.65,warm,.05,.05)
  }
  if(id==='sub'){
   const glass=(j,k)=>point(j,6.35*cos(k*PI/20),1.1+5.78*sin(k*PI/20))
   for(let k=0;k<20;k++)quad(3,glass(i,k),glass(i+1,k),glass(i+1,k+1),glass(i,k+1),[72,180,220])
   if(i%4===0){
    const arc=(k,r,z)=>p(r*cos(k*PI/20),1.1+r*.91*sin(k*PI/20),z)
    for(let k=0;k<20;k++){
     const band=(r,z,d,c)=>quad(1,arc(k,r,z),arc(k+1,r,z),arc(k+1,r,z+d),arc(k,r,z+d),c)
     band(6.24,0,.34,[24,62,87]);band(6.22,.09,.082,ice)
     quad(1,arc(k,6.24,0),arc(k+1,6.24,0),arc(k+1,6.43,0),arc(k,6.43,0),[72,121,151])
    }
   }
   return
  }
  if(i%6===0){
   const side=i%12?1:-1,x=side*6.23,old=['nj','sx','ny'].includes(id)
   tier(x,0,0,.072,.072,old?3.9:6.2,[48,54,64],.048,.048)
   tier(x-side*.52,old?3.81:6.1,0,.6,.072,.1,old?red:stone)
   if(old){
    tier(x-side*.89,3,0,.21,.21,.65,[762,61,17],.28,.28)
    tier(x-side*.89,2.8,0,.048,.048,.2,warm)
   }else tier(x-side*.89,6,0,.34,.1,.09,id==='sh'?ice:warm)
  }
  if(i===425||i===3525){
   const canton=id==='gz',x=-45
   const metal=[143,162,183],pearl=[1190,56,108],silver=[1170,191,229]
   // Illuminated architecture uses a separate material range.
   const tube=(a,b,r,c)=>{
    const [u,y,w]=a,[v,h,z]=b
    face(c,[u-r,y,w],[u+r,y,w],[v+r,h,z],[v-r,h,z])
    face(c,[u,y,w-r],[u,y,w+r],[v,h,z+r],[v,h,z-r])
   }
   const cylinder=(cx,cz,y,h,r,r2,c,n=16)=>{
    const at=(j,k)=>[cx+(k?r2:r)*cos(2*PI*j/n),y+k*h,cz+(k?r2:r)*sin(2*PI*j/n)]
    for(let j=0;j<n;j++)face(c,at(j,0),at(j+1,0),at(j+1,1),at(j,1))
   }
   cylinder(x,0,-5,5.6,13,11,stone)
   if(canton){
    // A ruled hyperboloid between two elliptical rings, twisted by 139 degrees.
    const loom=(j,t,r=1)=>{
     const a=j*PI/10,b=a+2.43
     return [x+r*((1-t)*10*cos(a)+t*7.2*cos(b)),t*47,r*((1-t)*8*sin(a)+t*6*sin(b))]
    }
    const palette=[[1120,108,255],[1060,186,253],[1040,239,207],[1236,211,63],[1273,103,35],[1273,36,124],[1180,49,252]]
    for(let k=0;k<28;k++){
     const t=k/28,u=(k+1)/28,hue=palette[k>>2]
     for(let j=0;j<20;j++){
      const a=loom(j,t),b=loom(j,u)
      face([34,46,70],loom(j,t,.91),loom(j+1,t,.91),loom(j+1,u,.91),loom(j,u,.91))
      tube(a,b,.105,hue)
      face(hue,a,loom(j+1,t),loom(j+1,t+.003),loom(j,t+.003))
      if(k%2===0)tube(a,loom(j+1,(k+2)/28),.052,silver)
     }
    }
    cylinder(x,0,46.8,1,7.3,6.6,silver)
    cylinder(x,0,47.8,1.2,6.6,4.9,[60,70,105])
    cylinder(x,0,49,8,1,.47,[1200,131,231])
    cylinder(x,0,57,6,.46,.08,silver)
   }else{
    for(let j=0;j<3;j++){
     const u=cos(j*2*PI/3),v=sin(j*2*PI/3)
     cylinder(x+2.35*u,2.35*v,0,44,1.04,.85,silver,10)
     tube([x+13*u,0,13*v],[x+2*u,15,2*v],1.24,metal)
     tube([x+13*u,0,13*v],[x+2*u,15,2*v],.33,pearl)
    }
    function globe(cx,y,cz,r,rows,n){
     const q=(j,k)=>{const a=PI*(k/rows-.5),b=2*PI*j/n;return [cx+r*cos(a)*cos(b),y+r*sin(a),cz+r*cos(a)*sin(b)]}
     for(let k=0;k<rows;k++)for(let j=0;j<n;j++){
      const band=k===rows/2||k===rows/2-2
      face(band?(j%3?silver:[83,63,99]):(j+k)%3?pearl:[1217,32,87],q(j,k),q(j+1,k),q(j+1,k+1),q(j,k+1))
     }
    }
    for(let j=0;j<5;j++)globe(x,24+j*3.15,0,2.6,6,12)
    globe(x,15,0,8.3,16,24);globe(x,44,0,6.5,16,24)
    cylinder(x,0,49,7,1.3,.8,silver)
    globe(x,55,0,2.25,8,12)
    cylinder(x,0,57,8,.59,.08,pearl)
   }
  }
  if(id==='plane')return
  if(id==='gz'||id==='sh'){
   // Set back a second row, leaving the river side open around the landmark.
   if(i%19===7){
    const sh=id==='sh',x=26+rand()*13,w=6+rand()*4,d=8+rand()*6
    const floors=(sh?9:5)+Math.floor(rand()*(sh?14:8)),cap=sh?ice:warm
    const detail=visual.tier,style=(i*17)%5
    const stoneTrim=style===1?[169,157,140]:style===3?[94,117,124]:sh?[120,138,157]:[162,129,103]
    axis=x;angle=.12*sin(i*2.73);shift=9*cos(i*3.7)
    tier(x,-4,0,w+2,d+2,8,stoneTrim)
    tier(x,1,0,w+2.1,d+2.1,2.5,glassWall)
    tier(x,3.6,0,w+3,d+3,.5,stoneTrim)
    for(let j=-2;j<=2;j++)tier(x-w-2.15,0,j*d*.47,.32,.35,3.66,stoneTrim)
    if(detail>0){
     const front=x-w-2.34
     tier(front,2.84,0,1.76,3.8,.25,stoneTrim)
     tier(front-.18,.05,0,.32,2.77,2.74,glassWall)
     tier(front-1.7,2.83,0,.08,3.72,.135,cap)
     if(detail>=2){
      for(const side of [-1,1])tier(front-1.16,0,side*3.36,.13,.13,2.84,stoneTrim)
      tier(front-1.27,.03,0,1.38,3.81,.12,stoneTrim)
      if(detail===3)for(const s of [-1,1])tier(front-.55,.15,s*.17,.045,.05,1.65,cap)
     }
    }
    let y=4
    for(let group=0;group<3;group++){
     const h=3.25*(Math.floor(floors/3)+(group<floors%3?1:0)),r=1-group*(sh?.105:.055)
     tier(x,y,0,w*r,d*r,h,glassWall)
     for(const sign of [-1,1])tier(x-w*r,y,sign*d*r,.24,.26,h,stoneTrim)
     y+=h
     tier(x,y-.35,0,w*r+.32,d*r+.32,.36,stoneTrim)
     tier(x,y,0,w*r+.24,d*r+.24,.14,cap)
    }
    tier(x,y,0,w*.47,d*.52,2.7,stoneTrim,w*.42,d*.46)
    if(style%2&&detail>0)tier(x,y+2.7,0,w*.3,d*.36,2+style,stoneTrim,w*.18,d*.26)
    if(sh)tier(x,y+2,0,.28,.28,8,ice,.035,.035)
    if(i%2)tier(x+29,-3,12,w+3,d+1,y+12,glassWall)
    angle=0;shift=0
    if(detail>0){
     tier(8.45,-.18,-10,.105,.105,5.62,[58,69,79],.061,.061)
     tier(7.8,5.43,-10,.79,.13,.12,[69,82,94])
     tier(7.3,5.34,-10,.33,.16,.09,warm)
    }
   }
   // Cable stayed river crossings.
   if(i%320===100)for(const side of [-1,1]){
    const x=side*6.8
    tier(x,0,0,.57,.8,29,[191,194,199],.26,.42)
    for(let j=1;j<=8;j++)for(const dir of [-1,1]){
     const tip=p(x,17+j*1.4,0),foot=point(i+dir*j,x,.85)
     quad(1,tip,foot,[foot[0],foot[1]+.1,foot[2]],[tip[0],tip[1]+.1,tip[2]],j%3?stone:ice)
    }
   }
  }else if(id==='sx'){
   if(i===6496||i===6720)hall(-27,0,3,7)
   if(i%9===0){
    const height=4+rand()*6
    for(let k=0;k<5;k++){
     const w=11-k*.87+rand()*.7
     tier(26,height*k/5,0,w,20,height/5+.1,[143+rand()*42,96+rand()*29,65],w-.45,19)
    }
   }
  }else{
   if(i%17===0)hall(22,0,i%51?1:2,1)
   if(i%170===0)hall(-42,0,5,3)
  }
 }
 return {build,view}
})()

// Animals share the scenery buffer. Fin flex and swimming phase are per vertex.
function* reefLife(part,list,point,rand){
 const motion={start:list.xyz.length/3,data:[]}
 list.motion=motion
 for(let i=part*50;i<(part+1)*50;i++){
  if(sectionAt(i/N).id!=='sub'||i%5)continue
  yield
  const [a,b]=road(i),side=i%10?1:-1
  const siren=[1465,1755,2115,2535].includes(i),ray=!siren&&i%35===0,school=!siren&&!ray&&i%15!==0&&i%40!==0
  const groupPhase=rand()*6,level=3.3+rand()*1.8
  for(let j=0;j<(school?14:1);j++){
   const overhead=!school&&!siren&&(ray||i%40===0||i%30===0)
   const center=point(i,side*(overhead?2:school?8.1+rand()*2.4:10.8),overhead?8.5+rand()*.55:level+(rand()-.5)*1.8)
   if(siren)center.splice(0,3,...point(i,side*8.2,3.68))
   const sz=siren?3.6:ray?2.65:school?.44+rand()*.34:3.05+rand()*.55,phase=1+groupPhase+rand()*.52,off=j*.63
   const angle=(siren?.45:overhead?1.42:school?.79:.32)*side,dx=b*cos(angle)-a*sin(angle),dz=-a*cos(angle)-b*sin(angle)
   const species=(Math.floor(i/5)+Math.floor(j/6))%4
   const body=school?[[255,138,37],[35,155,238],[241,214,53],[166,213,236]][species]:[21,58,94],belly=[163,214,232]
   const v=(x,y,z,flex=0)=>[center[0]+b*(x*cos(angle)+z*sin(angle))*sz+a*((z*cos(angle)-x*sin(angle))*sz+off),center[1]+y*sz,center[2]-a*(x*cos(angle)+z*sin(angle))*sz+b*((z*cos(angle)-x*sin(angle))*sz+off),flex*sz]
   function tri(c,...pts){
    for(const q of pts){list.xyz.push(q[0],q[1],q[2]);motion.data.push(phase,q[3],dx,dz,ray?1:school?2:siren?3:0)}
    list.colors.push(...c)
   }
   if(siren){
    const jade=[29,196,186],gold=[255,202,92],hair=[60,23,54],skin=[243,179,139]
    const rings=[[.6,.008,0],[.57,.062,0],[.50,.07,0],[.456,.043,0],[.426,.035,.005],[.394,.123,.013],[.30,.096,.034],[.21,.065,.057],[.136,.103,.095],[.04,.085,.164],[-.056,.059,.25],[-.113,.036,.39],[-.125,.028,.5]]
    function ring(k,j){
     const [y,r,z]=rings[k],t=j*PI/6
     return v(r*cos(t),y,z+r*sin(t)*(k>4?.68:1),max(0,k-7)*.026)
    }
    const strip=(c,a,b,d,e)=>{tri(c,a,b,d);tri(c,d,b,e)}
    for(let k=0;k<12;k++)for(let j=0;j<12;j++){
     const shade=k<4?(j<6||k===0?hair:skin):k===7?gold:k<7?[28,91,143]:(j+k)%3?jade:[90,230,213]
     strip(shade,ring(k,j),ring(k,j+1),ring(k+1,j),ring(k+1,j+1))
    }
    for(const sign of [-1,1]){
     for(let j=0;j<5;j++){
      const u=j/5,t=(j+1)/5
      const fin=q=>v(sign*.22*q,-.17+.09*q,.68+.13*q,.22)
      const root=q=>v(sign*.024*q,-.125,.49,.13)
      strip(j===4?gold:jade,root(u),root(t),fin(u),fin(t))
     }
     const joint=(x,y,z,r)=>[v(x*sign,y+r,z),v(x*sign,y-r,z)]
     const elbow=joint(.2,sign>0?.34:.45,.03,.023)
     strip([37,135,167],...joint(.092,.376,0,.037),...elbow)
     strip(skin,...elbow,...joint(.31,sign>0?.26:.54,-.025,.014))
     for(let j=0;j<4;j++){
      const strand=(k,w)=>v(sign*(.05+j*.013+w+.026*sin(k+j)),.57-k*.044,.015+k*.046,k*.009)
      for(let k=0;k<7;k++)strip(j===3?[128,51,67]:hair,strand(k,0),strand(k,.03),strand(k+1,0),strand(k+1,.027))
     }
     tri(gold,v(0,.55,-.07),v(.073*sign,.566,0),v(.06*sign,.61,0))
     tri(hair,v(sign*.018,.514,-.067),v(sign*.048,.519,-.055),v(sign*.029,.506,-.066))
    }
   }else if(ray){
    // A swept diamond disc, flexible outer wings and a tapering whip tail.
    for(const side of [-1,1]){
     function fin(k,r){
      const u=k/9,q=r/6
      const z=-.62+.59*u+q*(1.27-.73*u-.51*u*u)
      return v(side*u,.14*sin(PI*q)*(1-u)-.14*u*u,z,.43*u*u)
     }
     for(let k=0;k<9;k++)for(let r=0;r<6;r++){
      const shade=k>7?[39,89,114]:[124+r*9,189+r*5,217]
      tri(shade,fin(k,r),fin(k+1,r),fin(k,r+1))
      tri(shade,fin(k,r+1),fin(k+1,r),fin(k+1,r+1))
     }
     for(let k=0;k<7;k++){
      const tail=(j,x)=>v(x*(7-j)*.006,0,.51+j*.235,j*.028)
      tri(body,tail(k,side),tail(k,0),tail(k+1,side))
      tri(body,tail(k+1,side),tail(k,0),tail(k+1,0))
     }
    }
   }else{
    const h=school?[.32,.44,.52,.19][species]:.16,segments=school?6:14
    const rings=school?[[-.94,.1],[-.54,.84],[-.05,1],[.43,.72],[.74,.2]]:
      [[-1,.08],[-.87,.45],[-.68,.79],[-.36,1],[.04,.91],[.32,.64],[.55,.32],[.78,.19]]
    function skin(k,j){
     const [z,r]=rings[k],u=2*PI*j/segments
     return v(.16*r*cos(u),h*r*sin(u),z,max(0,z)**2*.19)
    }
    for(let k=0;k<rings.length-1;k++)for(let l=0;l<segments;l++){
     const light=sin(2*PI*(l+.5)/segments)
     const shade=light<-.38?belly:school&&(species===0&&(k===1||k===3)||species===2&&k===1)?(species===2?[23,35,46]:[255,249,223]):light>.38?body:body.map(x=>x*.8+35)
     tri(shade,skin(k,l),skin(k+1,l),skin(k,l+1))
     tri(shade,skin(k,l+1),skin(k+1,l),skin(k+1,l+1))
    }
    for(const s of [-1,1]){
     const eye=(y,z)=>v(s*(school?.136:.113),y,z)
     const z=school?-.56:-.746,r=school?.067:.026
     tri([8,20,29],eye(-r,z),eye(r,z-r),eye(r,z+r))
     tri([234,252,255],eye(0,z),eye(r*.65,z),eye(0,z-r*.55))
     if(!school){
      tri(body,v(s*.093,-.035,.26,.01),v(s*.23,-.11,.51,.04),v(0,-.045,.46,.03))
      tri([26,64,92],v(s*.117,-.04,-.71),v(s*.087,-.042,-.83),v(s*.12,-.055,-.68))
     }
     tri(body,v(s*.12,0,-.32),v(s*.46,-.08,.18,.04),v(0,0,.24))
     if(!school)for(let l=0;l<4;l++){
      const g=-.43+l*.042
      tri([12,42,65],v(s*.163,.064,g),v(s*.164,-.057,g+.026),v(s*.164,0,g+.027))
     }
    }
    if(!school)tri(body,v(0,.04,.49,.045),v(0,.14,.62,.077),v(0,.02,.68,.09))
    tri(body,v(0,h,-.29),v(0,h+.24,-.04),v(0,.08,.21))
    if(school&&species===2)tri(body,v(0,-.28,-.21),v(0,-.75,.26,.06),v(0,-.13,.24))
    tri(school&&species===1?[252,230,41]:body,v(0,0,.68,.09),v(0,.34,1.14,.21),v(0,0,.92,.14))
    if(school&&species===2)tri(body,v(0,-.28,-.21),v(0,-.75,.26,.06),v(0,-.13,.24))
    tri(school&&species===1?[252,230,41]:body,v(0,0,.68,.09),v(0,-.24,1.06,.2),v(0,0,.92,.14))
   }
  }
 }
}
