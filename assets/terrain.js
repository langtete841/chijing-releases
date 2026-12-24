// Build only sections near the player, with stable placement on each visit.
function landscape(part){
 const job=buildLandscape(part)
 let result
 do{result=job.next()}while(!result.done)
 return result.value
}
function* buildLandscape(part){
 const CH=(typeof CHUNKS==='number'?CHUNKS:64)
 if(part>=CH||part<0){
  if(typeof chunkStats==='object'){chunkStats.wrapReq=(chunkStats.wrapReq||0)+1
   if(!chunkStats.wrapWarned){chunkStats.wrapWarned=true;try{console.warn('[chunk] 越界块号回绕',part,'→',((part%CH)+CH)%CH)}catch(e){}}}
  part=((part%CH)+CH)%CH
 }
 let seed=part*4177+180
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const lists=Array.from({length:4},()=>({xyz:[],colors:[]}))
 const stats=lists[0].stats={near:0,far:0,crown:0,middle:0,outer:0,shrub:0,plane:0,city:[]}
 const add=(p,x,y,z)=>[p[0]+x,p[1]+y,p[2]+z]
 const point=(i,w,h=0)=>{let p=at(i),[x,z]=road(i);return add(p,z*w,h,-x*w)}
 function quad(k,p,q,r,s,c,uv){
  if(uv)(lists[k].walls??=[]).push([lists[k].xyz.length/3,uv])
  lists[k].xyz.push(...p,...q,...r,...p,...r,...s);lists[k].colors.push(...c,...c)}
 const amber=[255,151,22],light=[255,246,199],blue=[35,219,255],ink=[24,31,42]
 for(let i=part*50;i<Math.min(N,(part+1)*50);i++){
  if(i%5===0)yield
  let j=i+1,zone=sector(i),snow=region===3||!region&&zone===4,forest=region!==1&&(zone===1||zone===6),bridge=zone==3,tunnel=zone==5
  if(typeof MAP!=='undefined'&&MAP.id==='jiuzhou'){
   const sec=sectionAt(i/N)
   tunnel=sec.id==='sub';bridge=false;snow=false;forest=false
   const first=lists[1].xyz.length
   cities.build(i,point,quad,rand)
   if(first<lists[1].xyz.length)stats.city.push([first,lists[1].xyz.length])
  }
  const band=(k,w,y,v,z,c)=>quad(k,point(i,w,y),point(j,w,y),point(j,v,z),point(i,v,z),c)
  // Slopes are encoded in the spare UVs of opaque terrain (not the road).
  function hill(sign,ground,alpine=false,coast=false){
   const rows=coast?habitat.banks[+(visual.tier>1)]:habitat.rows[visual.tier]
   function vertex(t,x){
    const w=x*sign,k=coast?'bank':'level',h=habitat[k](t,w),[a,b]=road(t)
    const slope=(habitat[k](t,w+.35)-habitat[k](t,w-.35))/.7
    const along=road(t)[2]+(habitat[k](t+1,w)-habitat[k](t-1,w))/(2*SAMPLE_M)
    return {p:point(t,w,h),uv:[(coast?40:20)+slope*b+along*a,along*b-slope*a]}
   }
   let prev
   for(let x of rows){
    if(alpine){
     if(x<16)continue
     x=x===17||x===20&&visual.tier<2||x===28&&visual.tier===0?16:x
    }
    const next=[vertex(i,x),vertex(j,x)]
    if(prev)stats[x<=20?"near":"far"]+=2
    if(prev)quad(1,prev[0].p,prev[1].p,next[1].p,next[0].p,ground,
     [...prev[0].uv,...prev[1].uv,...next[1].uv,...next[0].uv])
    prev=next
   }
   
  }
  const upright=(w,z,h,r,c)=>{
   quad(1,point(i,w-r,z),point(i,w+r,z),point(i,w+r,h),point(i,w-r,h),c)
   const [a,b]=road(i),base=point(i,w,z),tip=point(i,w,h)
   quad(1,add(base,-a*r,0,-b*r),add(tip,-a*r,0,-b*r),add(tip,a*r,0,b*r),add(base,a*r,0,b*r),c)
  }
  const tree=(w,y,h,id,extra=false)=>{
   const b=extra?i*1.61:rand()*3.14,v=extra?.52+.40*sin(i*13):rand()
   const a=Math.abs(w),tier=visual.tier,alpine=MAP.id==='fuji'||MAP.id==='xueling'
   const bank=MAP.id==='car1'&&w<0&&!forest
   let slope=0
   if(MAP.id==='jiuzhou')y=-.09
   else if(alpine&&a<16)y=0
   else{
    const rows=bank?habitat.banks[+(tier>1)]:habitat.rows[tier]
    let lo=alpine?16:6.4,hi=lo
    for(const x of rows){
     if(x<=lo||alpine&&x===[28,20,17,17][tier])continue
     hi=x
     if(x>=a)break
     lo=x
    }
    if(hi<=lo||a>hi)return
    const sample=x=>habitat[bank?'bank':'level'](i,x*Math.sign(w))
    const start=sample(lo)
    slope=(sample(hi)-start)/(hi-lo);y=start+slope*(a-lo)
   }
   const alt=at(i)[1]+y,line=habitat.snow[MAP.id]
   if(a<6.8||bank&&alt<.1||h>3&&(alt>line||Math.abs(slope)>1.2))return
   const cluster=.5+.26*sin(i*.089+w*.49)+.24*cos(i*.151-w*.23)
   const density=habitat.density[MAP.id][tier]+.31*(cluster-.5)-.3*Math.abs(slope)
   if(!bank&&v>density+(h<3?.1:0))return
   const p=point(i,w,y-.11),close=a<=14&&h>4,stem=close&&tier>=2
   const color=[id,Math.round(178+v*74),0]
   const layers=stem?3:2
   for(let k=0;k<layers;k++){
    const angle=b+k*PI/layers,r=h*(id===2?.285:.355)*(k===2?.84:1)
    const x=cos(angle)*r,z=sin(angle)*r,lean=k===2?.28:0
    const foot=k===2?h*.2:0,top=k===2?h*.94:h
    const u=.5*(id%2)+.018,t=.5*(1-(id>>1))+.009
    quad(2,add(p,x+lean*z,foot,z-lean*x),add(p,-x+lean*z,foot,-z-lean*x),
     add(p,-x-lean*z,top,-z+lean*x),add(p,x-lean*z,top,z+lean*x),color,
     k===2?[u,t,u+.464,t,u+.464,t+.479,u,t+.479]:null)
   }
   if(stem){
    const r=Math.min(.21,h*.013),bark=[74,55,40]
    function edge(k,hgt,width){return add(p,width*cos(b+k*PI/2),hgt,width*sin(b+k*PI/2))}
    for(let k=0;k<4;k++)quad(1,edge(k,0,r*1.6),edge(k+1,0,r*1.6),edge(k+1,h*.48,r*.41),edge(k,h*.48,r*.41),bark)
    for(let k=0;k<3;k++){
     const a=b+2.1*k,x=cos(a)*h*.136,z=sin(a)*h*.136,t=h*(.21+k*.068)
     quad(1,add(p,0,t,0),add(p,x,t+h*.095,z),add(p,x,t+h*.095+.042,z),add(p,0,t+r,0),bark)
    }
   }
   stats[stem?'crown':h<4?'shrub':a<21?'middle':'outer']++
  }
  if(MAP.id==='fuji'||MAP.id==='xueling'){
   const fuji=MAP.id==='fuji',sec=sectionAt(i/N).id,viaduct=sec==='cl',lake=sec==='ic'
   const floor=fuji?[107,133,88]:[225,234,240],edge=fuji?[180,177,162]:[197,213,225]
   band(0,-5.6,0,5.6,0,fuji?[71,76,80]:[78,91,106])
   if(i%4<2)band(0,-.09,.026,.09,.026,[241,195,98])
   for(const sign of [-1,1]){
    band(0,sign*4.85,.025,sign*4.98,.025,[243,241,225])
    band(1,sign*5.6,0,sign*6.5,0,edge)
    if(viaduct){
     band(1,sign*6.5,0,sign*6.5,-1.5,[106,126,145])
     if(i%12===0){upright(sign*5.95,0,1.18,.075,[120,145,165]);upright(sign*5.95,-22,0,.65,[145,159,175])}
     for(const y of [.47,.97])band(1,sign*5.95,y,sign*5.95,y+.08,[196,213,225])
     continue
    }
    // Continuous banks support every tree foot; the left remains open to the mountains.
    band(1,sign*6.5,0,sign*16,0,floor);stats.near+=2
    if(lake&&sign<0){
     band(1,-16,0,-21,-1.1,[206,222,232]);band(1,-21,-1.1,-180,-1.1,[158,203,222])
     if(i%6===0)band(0,-24,-1.075,-92,-1.075,[203,231,238])
    }else hill(sign,floor,true)
    if(i%4===0)upright(sign*6.1,0,.95,.06,[89,103,111])
    for(const y of [.44,.87])band(1,sign*6.1,y,sign*6.1,y+.065,[177,188,184])
    // Use the existing alpha-cut tree atlas rather than opaque polygon canopies.
    const dense=sec==='sk'||sec==='fr',spacing=dense?3:7
    if(i%(sign<0?(dense?5:11):spacing)===0&&!(lake&&sign<0)){
     const w=sign*(sign<0?12.5:10+rand()*4),h=(fuji?7:9)+rand()*4
     tree(w,0,h,fuji?(sec==='on'?3:sec==='go'?2:1):2)
    }
    if(!(lake&&sign<0)&&i%3!==1&&sin(i*.38+sign)>.04){
     const w=7.4+rand()*1.8
     tree(sign*w,-.08,.85+rand()*1.35,2)
     tree(sign*(w+.85),-.08,1.1+rand()*1.7,2)
    }
    if(sign>0&&i%5===0){const w=21+rand()*15,h=10+rand()*6;tree(w,0,h,fuji?(sec==='on'?3:sec==='go'?2:1):2)}
   }
   if(typeof alpine!=='undefined')alpine.build(i,point,quad,rand)
   continue
  }
  {
   // Landmarks: a lit gate, a lookout deck on the outside and a tall beacon column,
   // built from the same quads as the rest of the roadside furniture (no textures).
   const lm=MAP.id==="car1"&&typeof landmarks!=="undefined"?landmarks.beacon(i):null
   if(lm){
    // Each landmark gets its own silhouette so the three regions do not look alike.
    const glow=region===1?[255,198,124]:region===2?[126,238,255]:region===3?[228,246,255]:[255,170,92]
    const deck=(h)=>{
     quad(1,point(i,6.7,0),point(i,11.4,0),point(i+1,11.4,0),point(i+1,6.7,0),[96,90,78])
     quad(1,point(i,11.4,0),point(i,11.4,h),point(i+1,11.4,h),point(i+1,11.4,0),[70,66,58])
     for(let k=0;k<3;k++)quad(0,point(i,6.9+k*1.35,.03),point(i,7.45+k*1.35,.03),point(i+1,7.45+k*1.35,.03),point(i+1,6.9+k*1.35,.03),glow)
    }
    if(lm.id==="coast-lighthouse"){
     // tapered tower with striped bands, standing well outside the road
     for(let s=0;s<6;s++){
      const y0=s*1.85,y1=y0+1.85,r0=.95-s*.11,r1=.95-(s+1)*.11
      quad(0,point(i,14+r0,y0),point(i,14+r0,y0),point(i,14+r1,y1),point(i,14+r1,y1),glow)
      upright(14,y0,y1,r0,s%2?[226,69,54]:[246,242,232])
     }
     upright(14,11.1,13.2,.5,[38,44,52])
     upright(14,13.2,13.9,.72,glow)
    }else if(lm.id==="coast-bridge"){
     // two pylons and a cross beam, echoing the bridge beyond
     for(const s of [-1,1]){
      upright(s*7.6,0,9.4,.3,[52,58,66])
      upright(s*7.6,8.8,9.5,.36,glow)
      for(let k=0;k<3;k++)upright(s*7.6,.6+k*2.9,.72+k*2.9,.09,glow)
     }
     quad(1,point(i,-7.9,9.2),point(i,7.9,9.2),point(i,7.9,10.2),point(i,-7.9,10.2),[40,46,54])
    }else if(lm.id==="city-skyway"){
     // neon arch: eight segments sweeping over the road
     for(let k=0;k<8;k++){
      const a0=PI*k/8,a1=PI*(k+1)/8,span=7.2
      const y0=sin(a0)*6.4,y1=sin(a1)*6.4
      quad(0,point(i,cos(a0)*span,y0),point(i,cos(a1)*span,y1),point(i+1,cos(a1)*span,y1),point(i+1,cos(a0)*span,y0),glow)
     }
     for(const s of [-1,1])upright(s*7.2,0,6.4,.24,[30,36,46])
    }else if(lm.id==="frost-icefield"){
     // A colonnade of ice monoliths either side of the road, capped with lit crowns.
     for(const s of [-1,1])for(let k=0;k<4;k++){
      const w=s*(6.8+k*2.3),h=4.6+((k*7+i)%5)*1.25
      upright(w,0,h,.34,glow)
      upright(w,h,h+.24,.44,[238,248,255])
     }
     quad(1,point(i,-13.4,4.2),point(i,13.4,4.2),point(i+1,13.4,4.2),point(i+1,-13.4,4.2),[212,229,242])
    }else if(lm.id==="frost-peak"){
     // Summit cairn: a tapered stack of snow bands plus a beacon mast and sign.
     for(let k=0;k<5;k++)upright(13,k*1.34,k*1.34+1.4,1.6-k*.26,k%2?[216,232,244]:glow)
     upright(13,6.7,10.6,.3,[234,245,252])
     upright(13,10.6,10.9,.16,[255,255,255])
     quad(1,point(i,-2.9,5.1),point(i,2.9,5.1),point(i+1,2.9,5.1),point(i+1,-2.9,5.1),[22,32,42])
     quad(0,point(i,-2.3,5.32),point(i,2.3,5.32),point(i+1,2.3,5.32),point(i+1,-2.3,5.32),glow)
    }else if(lm.id==="city-tunnel"){
     // tunnel mouth: thick ring plus a light band
     for(let k=0;k<10;k++){
      const a0=PI*k/10,a1=PI*(k+1)/10
      quad(1,point(i,cos(a0)*6.6,sin(a0)*6.0+.2),point(i,cos(a1)*6.6,sin(a1)*6.0+.2),point(i+1,cos(a1)*6.6,sin(a1)*6.0+.2),point(i+1,cos(a0)*6.6,sin(a0)*6.0+.2),[44,50,60])
      quad(0,point(i,cos(a0)*6.0,sin(a0)*5.5+.2),point(i,cos(a1)*6.0,sin(a1)*5.5+.2),point(i+1,cos(a1)*6.0,sin(a1)*5.5+.2),point(i+1,cos(a0)*6.0,sin(a0)*5.5+.2),glow)
     }
    }else{
     // lookout gate: posts, beam, sign and a deck to stand on
     for(const s of [-1,1]){
      upright(s*6.34,0,4.6,.11,[34,40,48])
      upright(s*6.34,4.46,4.72,.15,glow)
     }
     quad(1,point(i,-6.7,4.72),point(i,6.7,4.72),point(i+1,6.7,4.72),point(i+1,-6.7,4.72),[22,28,36])
     quad(1,point(i,-2.9,3.2),point(i,2.9,3.2),point(i,2.9,4.3),point(i,-2.9,4.3),[14,20,28])
     quad(0,point(i,-2.2,3.5),point(i,2.2,3.5),point(i,2.2,4.0),point(i,-2.2,4.0),glow)
     deck(1.1)
     upright(12.6,0,12.2,.28,glow)
    }
   }
  }
  if(region===1&&!tunnel&&i%190===38){
   // Striped lighthouse and illuminated lantern on a rocky outcrop.
   upright(-16,-at(i)[1],1,5,[85,69,72])
   for(let j=0;j<5;j++)upright(-16,j*3,3+j*3,2-j*.15,j%2?[226,69,54]:light)
   upright(-16,15,15.6,2.1,ink);upright(-16,15.6,17.6,1.18,light)
   upright(-16,17.6,18.3,1.75,[223,56,38]);upright(-16,18.3,20,.09,ink)
  }
  if(region===2&&!tunnel&&i%17===6){
   const first=lists[1].xyz.length,ht=10+(i*31%33),w=(i%2?-1:1)*(21+2.6*sin(i*1.78))
   const lightColor=i%3?[52,228,252]:[247,192,255]
   const side=w>0?1:-1,front=w-side*5
   const facade=(x1,x2,y1,y2,col)=>{
    const u=-1-100*(i%73),pane=span=>y1<1?[u,y1,u-span,y1,u-span,y2,u,y2]:null
    const wall=(a,b,c,d,l)=>quad(1,a,b,c,d,col,pane(l))
    wall(point(i-2,x1,y1),point(i-2,x2,y1),point(i-2,x2,y2),point(i-2,x1,y2),10)
    wall(point(i-2,x1,y1),point(i+3,x1,y1),point(i+3,x1,y2),point(i-2,x1,y2),10)
    wall(point(i+3,x1,y1),point(i+3,x2,y1),point(i+3,x2,y2),point(i+3,x1,y2),10)
    wall(point(i-2,x2,y1),point(i+3,x2,y1),point(i+3,x2,y2),point(i-2,x2,y2),10)
    quad(1,point(i-2,x1,y2),point(i+3,x1,y2),point(i+3,x2,y2),point(i-2,x2,y2),ink)
   }
   facade(front,w+side*5,-at(i)[1],ht,[41,48,85])
   facade(front,front+side*10,ht,ht+.34,lightColor)
   if(i%4===1){
    upright(w,ht,ht+4,.064,ink);upright(w,ht+4,ht+4.42,.15,[254,75,241])
   }
   for(let f=3;f<ht-1;f+=6){
    const near=front-side*.06
    quad(1,point(i-2,near,f),point(i+3,near,f),point(i+3,near,f+.25),point(i-2,near,f+.25),lightColor)
    if(visual.tier>0&&f>4)upright(front,f,f+.29,.13,lightColor)
   }
   if(visual.tier>0)facade(front-side*.72,front+side*.27,3.12,3.38,[124,134,143])
   stats.city.push([first,lists[1].xyz.length])
  }
  band(0,-5.6,0,5.6,0,tunnel?[45,50,60]:[73,75,82])
  if(i%4<2)band(0,-.087,.022,.087,.022,amber)
  for(let sign of [-1,1]){
   band(0,sign*4.83,.021,sign*4.98,.021,[238,232,211])
   band(1,sign*5.6,0,sign*6.4,0,snow?[203,219,232]:[129,119,98])
   const r=sign*5.72
   if(MAP.id!=="jiuzhou"&&!region&&!snow&&!bridge&&!tunnel)for(let l=0;l<5;l++){
    const p=point(i,sign*(5.4-rand()**3*2.6),.031),size=.04+rand()*.12
    quad(0,p,add(p,size,0,-size),add(p,1.32*size,0,0),add(p,.5*size,0,size*.42),rand()<.6?[221,86,15]:[253,169,39])
   }
   if(!tunnel&&i%7===0&&sign*bend(i)<-.21){
    const panel=(x,y)=>point(i,r+x*sign,y)
    if(visual.tier>0)upright(r,0,1.43,.065,[55,69,78])
    quad(1,panel(-.56,1.04),panel(.56,1.04),panel(.56,1.9),panel(-.56,1.9),[16,22,28])
    for(const h of [-1,1]){
     const [a,b]=road(i),face=(x,y)=>add(panel(x,y),-.024*a,0,-.024*b)
     quad(1,face(-.42,1.47),face(-.02,1.47),face(.38,1.47+h*.364),face(-.02,1.47+h*.364),[255,181,7])
    }
   }
   if(!tunnel&&i%12===0){
    const t=r*1.071
    upright(t,0,1.62,.055,[43,52,56])
    upright(t,1.26,1.61,.073,[252,223,157])
   }
   if(region===3&&!tunnel&&i%6===0){
    upright(r*1.014,1.02,1.25,.053,[42,238,249])
   }
   if(MAP.id==='jiuzhou'){
    const cold=sectionAt(i/N).id==='sh'
    if(tunnel){
     band(1,r,0,r,1.14,[18,44,68])
     band(1,r,1.14,sign*6.25,1.14,[47,98,128])
     for(const y of [.24,1.02])band(1,r*.998,y,r*.998,y+.05,[603,218,255])
    }else{
     const avenue=sectionAt(i/N).id==='plane'
     if(avenue){
      band(1,r,0,r,.16,[148,118,85])
      band(1,r,.16,sign*7.4,.16,[166,135,100])
      if(i%2===0)upright(r,.16,.67,.044,ink)
      band(1,r,.55,r,.595,ink)
     }else{
     if(i%2===0)upright(r,0,1,.065,ink)
     for(const y of [.42,.92])band(1,r,y,r,y+.075,ink)
     band(1,r,.995,r,1.032,cold?[560,172,245]:[744,139,43])
     }
     if(avenue){
      band(1,sign*6.4,0,sign*40,-.2,[114,98,55])
      if(i%6===2)tree(sign*(15+rand()*3),-.4,13+rand()*6,i%2?3:1)
      if(i%3===0)tree(sign*(10.8+rand()*2),-.4,3.5+rand()*3,2)
      if(i%2===0){
       stats.plane++
       const center=sign*(7.55+rand()*.65),height=18+rand()*4
       const [a,b]=road(i),base=point(i,center,0)
       const pos=(x,y,z)=>add(base,b*x+a*z,y,-a*x+b*z)
       const bark=[113,83,54],lime=[212,202,172]
       function limb(lo,hi,color,count){
        const ring=([x,y,z,r],k)=>pos(x+r*cos(k*2*PI/count),y,z+r*sin(k*2*PI/count))
        for(let k=0;k<count;k++)quad(1,ring(lo,k),ring(lo,k+1),ring(hi,k+1),ring(hi,k),color)
       }
       const radius=.35+rand()*.16,tilt=rand()*.7-.35
       const foot=[0,1.26,0,radius],fork=[tilt,4+rand()*1.4,.1,radius*.82]
       limb([0,.02,0,radius*1.26],foot,lime,9)
       limb(foot,fork,bark,9)
       for(let k=0;k<4;k++){
        const angle=k*1.57+rand()*.6
        const elbow=[tilt+cos(angle)*1.55-sign*.68,7+rand()*2,sin(angle)*1.6,.18]
        limb(fork,elbow,bark,6)
        limb(elbow,[cos(angle)*3-sign*3,13+rand()*3,sin(angle)*3,.045],bark,6)
       }
       for(const angle of [rand()*.5,1.25+rand()*.4]){
        const w=8.5+rand()*2
        const corner=(k,t)=>pos(k*w*cos(angle)-sign*(1.2+t*3),6+t*(height-6),k*w*sin(angle))
        quad(2,corner(-1,0),corner(1,0),corner(1,1),corner(-1,1),[4,180+rand()*65,0])
       }
      }
     }else if(sign>0){
      band(1,6.4,0,60,0,[86,89,95])
      if(i%5===0)tree(10,0,5+rand()*3,2)
     }
    }
    continue
   }
   if(tunnel){
    band(1,r,0,r,4,[44,51,68]);band(1,r,4,sign*3.7,6.25,[32,40,56]);band(1,sign*3.7,6.25,0,6.25,[46,50,61])
    for(let h of [.62,3.45])band(1,r*.997,h,r*.997,h+.075,h<1?blue:amber)
    if(i%4<2)band(1,sign*2.65,6.18,sign*2.93,6.18,light)
    if(i%6===0){
     upright(r*.99,0,4,.07,[65,84,99])
     const glow=sign>0?[254,67,210]:[52,224,255]
     band(1,r*.987,2.18,r*.987,3.94,glow)
     band(1,r*.987,3.94,sign*3.65,6.17,glow)
    }
    continue
   }
   if(i%2===0){upright(r,0,1,.082,snow?[150,167,183]:bridge?[66,78,89]:[90,65,47]);upright(r,.88,1,.09,snow?[214,236,250]:amber)}
   for(let y of [.43,.84])band(1,r,y,r,y+.098,snow?[186,203,216]:bridge?[168,182,192]:[96,68,43])
   if(region===2)band(1,r,.88,r,.955,sign===1?[249,87,249]:blue)
   if(bridge){
    band(1,sign*6.38,0,sign*6.38,-1.05,ink)
    let u=(i-1075)%64,v=(u+1)%64
    let cable=m=>2.1+12*(m/32-1)**2
    let a=point(i,r,cable(u)),b=point(j,r,cable(v))
    quad(1,a,b,add(b,0,.158,0),add(a,0,.158,0),[199,83,35])
    if(i%2===1)upright(r,.92,cable(u),.038,[115,122,132])
    if(u===0){
     upright(r,0,16,.57,[159,63,32])
     quad(1,point(i,r,13.5),point(i,0,13.5),point(i,0,14.55),point(i,r,14.55),[203,85,43])
     band(1,r,0,r,16,[170,62,30])
     upright(r,14.87,15.45,.58,amber)
    }
   }else if(sign<0&&!forest){
    hill(-1,snow?[168,182,196]:[105,98,75],false,true)
    if(!region&&i%3===0)tree(-7.64,-at(i)[1]*.22,1.7+rand()*2,snow?2:i%4)
   }else{
    let ground=region===2?[54,58,86]:region===1?[151,95,71]:snow?[218,225,235]:forest?[96,78,43]:[90,102,53]
    hill(sign,ground)
    if(region===2&&zone!==1&&zone!==4)continue
    if(i%2===0||forest)tree(sign*(9+3*rand()),0,(forest?10:5)+rand()*7,snow?2:zone===6?1:zone===1?0:i%4)
    if(i%2===0)tree(sign*(15+4*rand()),1.45,8+rand()*11,snow?2:Math.floor(rand()*4))
    if(visual.tier>0&&region!==2&&sin(.133*i+sign)+sin(i*1.92)>.46)tree(sign*(22+4*sin(i*2.63)),0,12+3*cos(i*1.3),snow?2:zone===1?0:i%4,true)
    if(region!==1)tree(sign*(6.87+rand()),-.12,.8+rand()*1.9,snow?2:zone==6?1:i%4)
   }
  }
 }
 if(MAP.id==='jiuzhou')yield* reefLife(part,lists[1],point,rand)
 return lists
}

// Decorative only. The physical route and its derivative are read-only.
const habitat={
 density:{car1:[.68,.8,.96,1.04],fuji:[.84,.92,1,1.09],xueling:[.87,.95,1.04,1.11],jiuzhou:[.84,.94,1,1.08]},
 banks:[[6.4,13],[6.4,7.1,8.5,10.5,12,13]],
 snow:{car1:56,xueling:87,fuji:58,jiuzhou:118},
 rows:[[6.4,12,28,50],[6.4,9,13,20,31,50],[6.4,8,10,13,17,22,29,40,57],[6.4,7.5,8.8,10,12,14,17,20,24,29,36,46,62]],
 // Continuous ridges in world coordinates. Width controls the falloff at the shoulder.
 height(x,z,w){
  const a=Math.abs(w),alpine=MAP.id==='fuji'||MAP.id==='xueling'
  if(region===2)return .11*Math.min(11,a-6.4)
  if(alpine&&w<0)return smooth((a-16)/25)*2.2*(.7+.28*sin(x*.076+z*.049))
  const foot=alpine?16:6.4,s=Math.max(0,a-foot)
  const rise=.27+.19*sin(.071*x-.039*z)+.14*cos(.026*x+.12*z)
  const ridge=.68+.28*cos(.108*x+.063*z)+.22*sin(.062*x-.14*z)
  return s*(.11+rise*.55)+smooth(s/31)*ridge*(alpine?15:12)+
   smooth(s/11)*(.59*sin(.58*x+.39*z)+.26*cos(.49*z-.64*x))+
   smooth((s-15)/27)*9*sin(.042*x-.017*z)
 },
 level(i,w){
  const p=at(i),r=road(i)
  return this.height(p[0]+r[1]*w,p[2]-r[0]*w,w)
 },
 bank(i,w){
  const a=(Math.abs(w)-6.4)/6.6,p=at(i)
  return -(p[1]+2)*a+.28*sin(a*PI)*sin(.71*p[2]+.43*p[0])
 }
}
