// Distances are in two-metre route samples. All roads share the same distance clock.
let sections=[0,340,750,1075,1475,1925,2225,2725,N]   // N 由 maps.js 提供
let titles=['碧湖晨光','金桦山道','叠瀑溪谷','云水长桥','雪峰垭口','流光隧道','红枫听雨','长海落日']
const paints=[[1,0.298,0.009],[0.09,0.51,0.96],[0.96,0.94,0.84],[0.81,0.048,0.091],[0.04,0.71,0.59]].map(c=>c.map(v=>+(v*0.82).toFixed(4))) // car paint darkened ~18% (env unchanged)
let vistas,cabin,training=false,passed=0,driftScore=0,notice='',noticeEnd=0,activeSector=0,traffic=[],weather=0,slip=0,flash=0,bumps=0,recap="",recapEnd=0
const wrap=i=>(i%N+N)%N
function sector(i){return zoneAt[wrap(i)]}
function smooth(x){x=clamp(x,0,1);return x*x*(3-2*x)}
const windowAt=(x,a,b,d)=>smooth((x-a)/d)*smooth((b-x)/d)
const air=new Float32Array(5)
function climate(i){
 if(MAP.id==='fuji'||MAP.id==='xueling'){
  air.set([0,MAP.id==='xueling'?.85:0,0,0,weather===1?1:weather===3?.35:0])
  return air
 }
 if(MAP.id==='jiuzhou'){
  const ocean=windowAt(i,N*.16,N*.30,12)
  air.set([0,0,0,ocean,(weather===1?1:weather===3?.47:0)*(1-ocean)])
  return air
 }
 const KS=N/3200
 let fall=windowAt(i,682*KS,1138*KS,68*KS),snow=windowAt(i,1345*KS,1943*KS,122*KS),dusk=windowAt(i,2640*KS,3200*KS,85*KS)
 let tunnel=windowAt(i,1925*KS,2225*KS,8*KS),rain=weather===1?1:weather===3?.47:weather===2?0:windowAt(i,2190*KS,2750*KS,76*KS)
 // The plateau is above the snow line all year: snow is part of that circuit, not weather, and
 // the built-in rain shower falls there as snow instead.
 if(region===3){
  air[0]=0;air[1]=.85*(1-tunnel);air[2]=0;air[3]=tunnel
  air[4]=weather===1?1*(1-tunnel):weather===3?.47*(1-tunnel):0
  return air
 }
 air[0]=region?0:fall;air[1]=region?0:snow*(1-tunnel);air[2]=region?0:dusk
 air[3]=tunnel;air[4]=rain*(1-tunnel)
 return air
}
function startCars(){
 railTouch=false;impulse=lastContact=0
 convoy.active=false;convoy.cool=26;convoy.resultTime=convoy.got=0
 ghost.reset();fx.reset()
 if(typeof roadfx!=='undefined')try{roadfx.reset()}catch(e){window.__roadfxErr=String(e)}
 power=100;force=burst=0;driveRewards.reset()
 passed=driftScore=flash=bumps=0;noticeEnd=slip=recapEnd=0
 resetTour()
 activeSector=sector(idx)
 traffic=[]
 if(typeof rivals!=='undefined')try{rivals.start()}catch(e){window.__rivalsErr=String(e)}
 if(typeof race!=='undefined')try{race.start()}catch(e){window.__raceErr=String(e)}
}
// One place decides what a contact means. `graze` keeps most of the speed and only blinks
// the HUD; `hit` costs speed, shakes the camera and flashes red. A 420 ms lock-out stops a
// continuous rail scrape from counting (and penalising) every single frame.
let railTouch=false,impulse=0,lastContact=0,contactKind=''
function contact(kind,strength){
 if(lastContact>0)return false
 lastContact=.42
 if(convoy.active){
  convoy.active=false;convoy.win=false;convoy.resultTime=2.5;convoy.cool=46
  convoy.result='车队中断 · 碰撞'
 }
 contactKind=kind
 bumps++
 const s=clamp(strength||0,0,1)
 flash=kind==='hit'?min(.42,.18+.34*s):.06+.06*s
 impulse=max(impulse,kind==='hit'?.55+.65*s:.18+.22*s)
 message(kind==='hit'?'正面撞击 · 速度损失':'轻擦 · 稳住方向',kind==='hit'?1.15:.72)
 try{if(typeof snd!=='undefined')kind==='hit'?snd.hit(s):snd.graze()}catch(e){}
 return true
}function rebuildSections(){const k=N/3200
 sections=MAP.id==="jiuzhou"?[...ROUTE_JIUZHOU.map(s=>Math.round(N*s.from)),N]:[0,340*k,750*k,1075*k,1475*k,1925*k,2225*k,2725*k,N].map(v=>Math.round(v))
 // Two challenges per original alpine sector, with the exact authored start positions.
 if(MAP.id==='fuji'||MAP.id==='xueling')sections=[...CUR_ROUTE.flatMap(s=>[Math.round(N*s.from),Math.round(N*(s.from+s.to)/2)]),N]
 sections[sections.length-1]=N}
function message(s,duration=1.8){notice=s;noticeEnd=performance.now()+1000*duration}
function reportLap(){
 const tier=passed<8?'完赛':bumps||driftScore<200?'铜牌':driftScore<500||last>165*MAP.lengthM/6400?'银牌':'金牌'
 // Medal levels reuse the tier rule above; only a better medal overwrites the record.
 const level=tier==='金牌'?3:tier==='银牌'?2:tier==='铜牌'?1:0
 const fresh=level?writeBest('medal',level):false
 const gems=tour.count
 recap=tier+'  '+timeStr(last)+'   超车 '+passed+'   漂移 '+Math.floor(driftScore)+'   星标 '+gems+'/'+coinTotal+'   碰撞 '+bumps+(fresh?'   新奖牌':'')
 recapEnd=performance.now()+5400
 passed=driftScore=bumps=0
}
// Traffic events reuse the existing cars: the pack ahead is re-spaced into a convoy or a
// fast stream, scored with the normal overtake/combo path, and only ever pays out once.
const convoy={active:false,kind:0,time:0,need:0,got:0,cool:26,result:'',resultTime:0,win:false}
function convoyStart(kind){
 // Re-space whichever cars exist; the event must not depend on seven already being close.
 const list=traffic.filter(c=>!c.isRival&&abs(c.gap)>22).sort((a,b)=>a.gap-b.gap).slice(0,7)
 if(list.length<5)return false
 convoy.active=true;convoy.kind=kind;convoy.time=kind===0?22:18;convoy.got=0
 convoy.need=kind===0?5:4;convoy.result='';convoy.resultTime=0;convoy.win=false
 list.forEach((c,i)=>{
  c.lane=kind===0?(i%2?2.58:-2.58):(i%3===1?0:(i%2?2.58:-2.58))
  c.gap=24+i*22;c.sample=wrap(idx+c.gap);c.cool=0
  c.target=kind===0?12+i*.4:24+i*.6
  c.speed=min(c.speed,c.target+2)
  c.blocked=false
 })
 message(kind===0?'慢车队 · 连续超车 '+convoy.need+' 次':'快速车流 · 超车 '+convoy.need+' 次',2.4)
 return true
}
function convoyStep(dt){
 if(convoy.resultTime>0)convoy.resultTime-=dt
 if(!convoy.active){
  convoy.cool-=dt
  if(convoy.cool<=0&&speed>14&&abs(bend(idx+18))<.35){
   let clear=true
   for(const c of traffic)if(abs(c.gap)<7){clear=false;break}
   if(clear&&!retain.busy&&!wonders.running&&convoyStart((idx>>4)%2))convoy.cool=58
   else convoy.cool=6
  }
  return
 }
 convoy.time-=dt
 if(convoy.got>=convoy.need){
  convoy.active=false;convoy.win=true;convoy.resultTime=3.4
  convoy.result='车队完成 · 超车 '+convoy.got+' · 连击 x'+max(1,tour.chain)
  convoy.cool=62
  earn(220+40*convoy.got,'车队 +'+(220+40*convoy.got))
  writeBest('convoy',convoy.got)
  return
 }
 if(convoy.time<=0){
  convoy.active=false;convoy.win=false;convoy.resultTime=3.2
  convoy.result='车队结束 · 超车 '+convoy.got+'/'+convoy.need
  convoy.cool=46
  message('车队结束 · '+convoy.got+'/'+convoy.need,1.8)
 }
}
function moveCars(dt,offset,sliding){
 if(typeof rivals!=='undefined')try{rivals.step(dt,offset)}catch(e){window.__rivalsErr=String(e)}
 if(activeSector!==sector(idx)){activeSector=sector(idx);if(MAP.id!=='jiuzhou')message(titles[activeSector],2.2)}
 flash=max(0,flash-dt)
 lastContact=max(0,lastContact-dt)
 // Race traffic consists only of the named opponents. Convoy events repositioned them.
 let slideAngle=abs(angle(yaw-course)),drifting=sliding&&(abs(turn)>.22||slideAngle>.054)&&speed>10
 slip+=((drifting?min(1,max(abs(turn)*1.8,slideAngle*6)):0)-slip)*(1-exp(-dt*6))
 if(typeof feel==='undefined')snd.corner(dt,drifting,slideAngle,speed,bumps)
 driveRewards.drift(dt,drifting,slip)
 if(drifting)driftScore+=dt*speed*min(1.4,abs(turn)*1.9+slideAngle*2.4)
 if(elapsed===0&&speed===0)return
 for(let npc of traffic){
  let prev=npc.gap,limit=npc.target
  if(npc.isRival&&limit>=0){
   // Use actual bumper clearance, even when two driving lines are merging.
   const playerGap=wrap(idx-npc.sample)*SAMPLE_M
   if(abs(npc.lane-offset)<2.3&&playerGap<24)
    limit=min(limit,max(0,speed+(playerGap-6)*1.6))
   for(const car of traffic)if(car!==npc&&abs(car.lane-npc.lane)<2.3){
    const gap=wrap(car.sample-npc.sample)*SAMPLE_M
    if(gap<24)limit=min(limit,max(0,car.speed+(gap-6)*1.6))
   }
  }else if(!npc.isRival){
   for(const car of traffic)if(car!==npc&&car.lane===npc.lane){
    let gap=wrap(car.sample-npc.sample)
    if(gap<11)limit=min(limit,max(4,car.speed+(gap-7)*1.8))
   }
  }
  npc.speed+=clamp(limit-npc.speed,-10*dt,(npc.isRival?cup.accel:2)*dt)
  if(npc.isRival)npc.prog+=npc.speed*dt
  npc.sample=wrap(npc.sample+npc.speed*dt/SAMPLE_M)
  npc.gap=wrap(npc.sample-idx+N/2)-N/2
  npc.cool-=dt
  if(npc.gap>18&&npc.gap<25)npc.blocked=false
  if(abs(npc.gap)*SAMPLE_M<4.44&&abs(offset-npc.lane)<1.98&&npc.cool<=0){
   npc.blocked=true;npc.cool=2
   if(npc.isRival&&npc.gap<=0){
    // A rear impact must not put a queued AI in front of the player.
    const correction=min(0,-5.5-npc.gap*SAMPLE_M)
    npc.prog+=correction;npc.sample=wrap(npc.sample+correction/SAMPLE_M)
    npc.gap+=correction/SAMPLE_M
   }else{
    npc.sample=wrap(idx+3);npc.gap=3
    if(npc.isRival)npc.prog+=(3-prev)*SAMPLE_M-npc.speed*dt
   }
   // Closing speed and how square the overlap is decide whether this reads as a scrape
   // or a real hit. Speed is only lost when the contact is accepted by contact().
   const closing=clamp((speed-npc.speed)/18,0,1)
   const square=clamp(1-abs(offset-npc.lane)/1.98,0,1)
   const hard=closing*square>.4
   if(contact(hard?'hit':'graze',hard?closing:closing*.55)){
    hard?fx.burstHit(closing):fx.burstGraze()
    speed=max(0,min(speed*(hard?.58:.87),npc.speed+.6))}
  }
  driveRewards.approach(npc,prev,abs(offset-npc.lane))
  if(prev>=-2.4&&npc.gap< -2.4&&npc.gap> -5&&!npc.blocked&&speed>npc.speed){
   fx.overtake(npc.lane>offset?1:-1)
   const handled=driveRewards.pass(npc)
   passed++
   if(convoy.active)convoy.got++
   if(!sprint)cleanPass()
   else if(!handled&&!driveRewards.text)message(cup.formal?'超车 · 氮气 +16':'超车 +150  ·  氮气 +16',1.25)
  }
 }
}
const poseBuffer={pos:[0,0,0],rot:[0,0],grade:[0,0]}
function carPose(npc){
 let i=Math.floor(npc.sample),f=npc.sample-i,p=at(i),q=at(i+1)
 let [a,b,g]=road(i),[d,e,m]=road(i+1);a+=(d-a)*f;b+=(e-b)*f;g+=(m-g)*f
 const pose=poseBuffer
 pose.pos[0]=p[0]+(q[0]-p[0])*f+b*npc.lane
 pose.pos[1]=p[1]+(q[1]-p[1])*f+.021
 pose.pos[2]=p[2]+(q[2]-p[2])*f-a*npc.lane
 pose.rot[0]=a;pose.rot[1]=b;pose.grade[0]=a*g;pose.grade[1]=b*g
 return pose
}
function choose(i){
 sprint=false
 reset(true);idx=sections[i];progress=idx;training=i!==0;reset(false);startCars()
 show('play');message(titles[i])
}
function initJourney(){
 initAtlas()
 $('weather').onclick=()=>{weather=(weather+1)%4;$('weather').textContent=['天气 · 自动','天气 · 雨','天气 · 晴','天气 · 夜航'][weather];dirty=true}
}
function extraHud(w,h){
 let [fall,snow,dusk,tunnel,rain]=climate(idx)
 let sec=performance.now()*.001
 if(weather===2)snow=0
 const pool=full&&window.ChijingFX4?.pool&&effects.particles
 if(pool)rain=snow=0
 if(rain>0||snow>0||fall>0){
  ctx.save();ctx.globalAlpha=.44*max(rain,snow,fall*.29)
  ctx.strokeStyle='#dbf5ff';ctx.lineWidth=1;ctx.beginPath()
  for(let j=0;j<(full&&fx.level?(touch?67:134):(touch?24:48));j++){
   let f=(j*.6551+sec*(.82+(j%7)*.084)*(snow>.6?.38:1))%1
   let x=((j*.2726+f*.05)%1)*w,y=f*h
   ctx.moveTo(x,y);ctx.lineTo(x+1+(x/w-.5)*speed*.35*rain,y+2+rain*(9+speed*.15))
  }
  ctx.stroke();ctx.restore()
 }
 if(!pool&&full&&view!==1&&(slip>.015||rain>.08&&speed>15)){
  let f=min(1,slip+.36*rain*clamp((speed-15)/27,0,1))
  let y0=view===2?.76:w<h?.661:.799
  let spread=min(w*.16,h*(view===2?.113:w<h?.114:.205))
  // Reuse a feathered texture for tyre spray and inward light scatter.
  ctx.save()
  for(let j=0;j<(touch||!fx.level?6:12);j++){
   let age=(sec*1.93+j*.382*22/12)%1,side=j%2?1:-1
   let x=w*.5+spread*(side*(1+age*(.51+.29*sin(j)))-turn*age*.83)
   let y=h*(y0+age*(.17+.069*sin(j*5))),r=spread*(.3+age*.95)
   fx.glow(ctx,6,x,y,r,r*.84,f*(1-age)*.3)
   if(fx.level&&slip>.18){
    ctx.globalCompositeOperation='lighter'
    fx.glow(ctx,force>.1?0:3,x,y-r*.23,r*.88,r*.56,f*(1-age)*.17)
    ctx.globalCompositeOperation='source-over'
   }
  }
  ctx.restore()
 }
 if(view===1)cockpit(w,h)
 if(flash>0){ctx.fillStyle='rgba(255,58,25,'+flash*.19+')';ctx.fillRect(0,0,w,h)}
}
function raceText(w,h,txt){
 let top=w<720?181:114
 const task=retain.busy&&!sprint
 const title=task?retain.hudText():MAP.id==='jiuzhou'?'九州龙行 · '+sectionAt(idx/N).name:(MAP.id==='car1'?regions[region].name:MAP.name)+' · '+titles[sector(idx)]
 ctx.save();ctx.fillStyle='#061626d9';ctx.beginPath();ctx.roundRect(24,top-16,241,40,8);ctx.fill()
 ctx.font='bold 13px system-ui';ctx.fillStyle=task?'#8bf2ff':'#ffcc8b';ctx.textAlign='left';ctx.fillText(title,33,top,222);ctx.restore()
 txt('超车 '+passed+(sprint?'':'/8'),33,top+18,13)
 txt('漂移 '+Math.floor(driftScore),116,top+18,13)
 txt('碰撞 '+bumps,253,top+18,13,bumps?'#ffbf89':'#d8fff2','right')
 const lm=MAP.id==='car1'&&typeof landmarks!=='undefined'?landmarks.hudText():''
 if(!sprint&&lm&&!convoy.active&&convoy.resultTime<=0)txt(lm,33,top+37,12,'#a9e6ff')
 if(convoy.active||convoy.resultTime>0){
  const c=convoy.active?('车队 '+convoy.got+'/'+convoy.need+' · '+max(0,convoy.time).toFixed(0)+' s'):convoy.result
  txt(c,33,top+37,12,convoy.active?'#ffd489':convoy.win?'#8bf3bd':'#ffb08a')
 }
 if(typeof wonders!=='undefined'){
  txt('彩蛋奖牌 '+(wonders.eggMedals||0),253,top+37,12,'#e8b8ff','right')
 }
 if(recapEnd>performance.now()){txt(recap,w*.5,w<720?h*.32:h*.254,w<720?16:19,'#ffde93','center');return}
 let pop=performance.now()<noticeEnd
 if(sprint&&(pop||slip>.12))txt(pop?notice:'漂移  '+Math.floor(driftScore),w*.5,w<720?h*.299:h*.22,w<720?17:22,'#ffdc8b','center')
}

// Use road curvature to place direction boards on the outside rail.
function bend(i){
 const a=road(i-5),b=road(i+13)
 return a[1]*b[0]-a[0]*b[1]
}

// Cabin coordinates follow the original transparent interior artwork.
function cockpit(w,h){
 const size=min(h*.78,w*.50),accent=vehicleTunes[garage.current.id].accent
 const ocean=MAP.id==='jiuzhou'&&inTunnel()
 ctx.save();ctx.translate(0,h-size);ctx.scale(w/1774,size/887)
 // Project the actual road curvature and following traffic into the mirror apertures.
 for(const side of [-1,1]){
  ctx.save();ctx.translate(side<0?107:1667,488)
  ctx.beginPath();ctx.ellipse(0,0,99,44,0,0,2*PI);ctx.clip()
  const sky=ctx.createLinearGradient(0,-46,0,42)
  sky.addColorStop(0,ocean?'#127eb6':nightRoad()?'#10152f':'#608bae')
  sky.addColorStop(.53,ocean?'#11406e':nightRoad()?'#735272':'#f3c691')
  sky.addColorStop(.54,'#282e38');sky.addColorStop(1,'#101420')
  ctx.fillStyle=sky;ctx.fillRect(-108,-46,216,96)
  const [a,b]=road(idx),origin=at(idx)
  const behind=(d,l)=>{
   const p=at(idx-Math.round(d/SAMPLE_M))
   return [(b*(p[0]-origin[0])-a*(p[2]-origin[2])+l-side*1.4)*97/d-side*23,1+125/d]
  }
  for(let d=75;d>3;d-=4){
   const e=d-3.9
   ctx.beginPath()
   for(const [m,l] of [[d,-5.5],[d,5.5],[e,5.5],[e,-5.5]])ctx.lineTo(...behind(m,l))
   ctx.closePath();ctx.fillStyle='#454957';ctx.fill()
   for(const l of [-5,0,5]){
    if(!l&&((d+Math.floor(progress*SAMPLE_M))%8)<4)continue
    ctx.strokeStyle=l?'#dae6ec':'#fbb970';ctx.lineWidth=max(.6,9/d)
    ctx.beginPath();ctx.moveTo(...behind(d,l));ctx.lineTo(...behind(e,l));ctx.stroke()
   }
  }
  for(const car of traffic){
   const d=-car.gap*SAMPLE_M
   if(d<2||d>68)continue
   const [x,y]=behind(d,car.lane),r=100/d
   ctx.fillStyle='#101623';ctx.fillRect(x-r,y-r,2*r,r)
   ctx.fillStyle='#fffac8';for(const t of [-1,1])ctx.fillRect(x+t*r*.7,y-r*.48,r*.35,r*.19)
  }
  ctx.restore()
 }
 ctx.drawImage(cabin,0,0,1774,887)
 // Turn the rim, gloves and spokes together, then draw the fixed instrument cluster.
 if(abs(turn)>.015){
  ctx.save();ctx.translate(887,760);ctx.rotate(turn*.21)
  ctx.beginPath();ctx.ellipse(0,0,358,350,0,0,PI*2);ctx.clip()
  ctx.drawImage(cabin,-887,-760);ctx.restore()
 }
 ctx.save();ctx.translate(887,594)
 ctx.beginPath();ctx.arc(0,0,101,0,2*PI);ctx.clip()
 ctx.fillStyle='#0a1019';ctx.fillRect(-102,-102,204,204)
 for(let k=0;k<42;k++){
  ctx.beginPath();ctx.lineWidth=k%5?8:13;ctx.strokeStyle=k<motor.rev*42?(k>35?'#ff532e':accent):'#465366'
  ctx.arc(0,0,89,2.72+k*.094,2.79+k*.094);ctx.stroke()
 }
 ctx.textAlign='center';ctx.fillStyle=accent;ctx.font='bold 29px sans-serif';ctx.fillText(speed<0?'R':'D'+motor.gear,0,-35)
 ctx.fillStyle='#fff';ctx.font='italic 900 57px sans-serif';ctx.fillText(Math.round(abs(speed)*3.6),0,16)
 ctx.font='bold 15px sans-serif';ctx.fillText('KM/H',0,35);ctx.restore()
 ctx.fillStyle=accent;ctx.textAlign='center';ctx.font='italic 900 24px sans-serif';ctx.fillText(garage.current.id.toUpperCase(),887,766)
 if(ocean||nightRoad()){
  ctx.save();ctx.globalCompositeOperation='source-atop'
  ctx.fillStyle=ocean?'#086cac42':'#1729534f';ctx.fillRect(0,410,1774,477);ctx.restore()
 }
 ctx.restore()
}
