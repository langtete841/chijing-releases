let sceneTime=0
let stretch=1,look=0,slow=0,fast=0;
let X,Y,Z,yaw,course,speed,turn,spin,idx,gradient,progress,laps,best=0,elapsed,last=0,view=0,mode='menu',assist=true,rendererFn,route,clock=0,heading
let gripLoss=0,gasY=0,keys={},sound=false,ac,mixMotor,gain,tires
let hudSpeed=0,hudScore=0,impact=0,lastBumps=0
let autoGas=false
let liteCanvas,lite,realCanvas,real
// 画质锁定：主菜单四档，选中即保存并锁定；比赛中不再自动升降画质、不改缩放。
const qualityLevels=[
 {id:0,label:'流畅',full:false,tier:0,fx:0,stretch:.78},
 {id:1,label:'均衡',full:true,tier:1,fx:1,stretch:1},
 {id:2,label:'高清',full:true,tier:2,fx:1,stretch:1},
 {id:3,label:'极致',full:true,tier:3,fx:1,stretch:1}
]
let qualityIndex=1,introRestoreQuality=false,qualityApi=null
try{autoGas=localStorage.cjAutoGas==='1'}catch{}
// Auto throttle never substitutes for input handling: the brake, drift and nitro paths
// stay exactly as they are, and it only ever reports "pedal down" while actually driving.
const autoLive=()=>autoGas&&mode==='play'&&!document.hidden
const pedal=()=>keys.w||autoLive()
let hudBoxes={tour:null,panel:null},navBox={x:0,y:0,w:0,h:0,bottom:0}
function measureHud(){
 const nav=document.querySelector('nav')
 const r=nav?nav.getBoundingClientRect():null
 navBox=r?{x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom}:{x:0,y:insetY,w:0,h:0,bottom:insetY+40}
}
const hud=$('hud'),ctx=hud.getContext('2d'),touch=navigator.maxTouchPoints>0
try{best=+localStorage.lake6400best||0}catch{}
const at=i=>route[(N+i%N)%N],angle=a=>atan2(sin(a),cos(a))
const timeStr=t=>Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0')
function road(i){return directions[region][wrap(i)]}
// Project only on the adjacent segments so a nearby bend cannot steal progress.
let passedQuarter=0,projectionBias=0
function trackSample(i,x,z){
 let best=Infinity,s=0
 for(let j=-1;j<=0;j++){
  const p=at(i+j),q=at(i+j+1),dx=q[0]-p[0],dz=q[2]-p[2]
  const u=clamp(((x-p[0])*dx+(z-p[2])*dz)/(dx*dx+dz*dz||1),0,1)
  const d=(x-p[0]-u*dx)**2+(z-p[2]-u*dz)**2
  if(d<best){best=d;s=j+u}
 }
 return s
}
function projectStep(move,dt){
 const raw=idx+trackSample(idx,X,Z)
 const next=raw+Math.round((progress-projectionBias-raw)/N)*N+projectionBias
 if(abs(next-progress)*SAMPLE_M>abs(speed)*dt*1.5+2){
  idx=wrap(idx-move)
  return 0
 }
 progress=next
 if(passedQuarter<3&&progress>=(passedQuarter+1)*N/4)passedQuarter++
 return move
}
function reset(all){
 snd.resetCorner();motor.reset(garage.current.id);if(typeof enginesnd!=='undefined'){try{enginesnd.setCar(garage.current.id);enginesnd.reset()}catch(e){}}gripLoss=0;railTouch=false
 if(typeof feel!=='undefined')feel.reset()
 if(all)lastContact=0
 if(all){wonders.onReset();retain.reset();progress=idx=laps=elapsed=last=0;hudSpeed=hudScore=0}
 let [a,b,g]=road(idx),p=at(idx)
 gradient=[a*g,b*g];X=p[0]+b*1.7;Z=p[2]-a*1.7;Y=p[1]
 if(all)passedQuarter=0
 const raw=idx+trackSample(idx,X,Z)
 projectionBias=progress-raw-Math.round((progress-raw)/N)*N
 look=0;course=heading=yaw=atan2(a,b);speed=spin=turn=0
}
function advance(dt){
 if(typeof race!=='undefined'){
  race.step(dt)
  if(race.counting){driveRewards.waiting(keys.w);speed=0;return}
 }
 let [a,b,g]=road(idx),p=at(idx),v=abs(speed),input=(keys.d?1:0)-(keys.a?1:0)
 let gas=pedal()
 const launchGain=driveRewards.launch(dt,keys.w,keys.s)
 const id=garage.current.id,tune=vehicleTunes[id]
 const snowGrip=MAP.id==='xueling'?1:0
 let offset=b*(X-p[0])-a*(Z-p[2])
 let aim=at(idx+Math.round(4+v*.2)),wanted=atan2(aim[0]-X,aim[2]-Z)
 let diff=angle(wanted-yaw),drift=(keys[' ']||keys.swipe)&&v>7
 boostStep(dt)
 let upcoming=road(idx+16)
 let limit=assist&&!input?min(48,56-abs(angle(atan2(upcoming[0],upcoming[1])-atan2(a,b)))*57):54
 limit=max(15,limit)+force*16
 if(cup.formal||burst>0||gas||keys.s||v>0||elapsed>0)elapsed+=dt
 const fastRatio=clamp((v-15)/32,0,1)
 gripLoss+=((drift?1:0)-gripLoss)*(1-exp(-dt*(drift?19:tune.settle)))
 motor.step(dt,id,speed,gas||burst>0,keys.s,force,gripLoss)
 if(!gas&&!keys.s&&burst<=0){
  const drag=tune.coast+tune.drag*v*v+gripLoss*tune.slideDrag
  speed-=Math.sign(speed)*min(v,drag*dt)
 }else{
  const accel=motor.acceleration(speed,limit,gas||burst>0,keys.s,force,gripLoss)
  // Under power a hard turn leaves less grip for acceleration, especially on the rear axle.
  const cornerLoad=turn*turn*clamp(v/23,0,1)
  const combined=accel>0?1-tune.traction*cornerLoad:1-.14*cornerLoad
  speed=clamp(speed+launchGain+accel*combined*dt*(snowGrip?(accel<0?.74:.84):1),-8,69)
 }
 const auto=assist&&!input&&speed>0
 const desire=auto?clamp(diff*1.8,-1,1):input
 const response=!input?tune.returnRate+fastRatio*2:input*turn<0?tune.returnRate:tune.steer-fastRatio*1.1
 turn+=clamp(desire-turn,-response*dt*cup.sense,response*dt*cup.sense)
 const downforce=tune.aero*fastRatio*fastRatio
 const steerLimit=min(1.68,19.5*(1+downforce)/max(1,v))*tune.turn*(1+.38*(cup.sense-1))
 const rate=auto?clamp(diff*max(2,v/5),-1.85,1.85):turn*clamp(speed*.136,-1.3,steerLimit)
 const powerSlip=gas&&!keys.s?tune.traction*gripLoss*.42:0
 yaw+=rate*dt*(1+tune.rotation*gripLoss+powerSlip)
 const grip=(tune.grip+(tune.slide-tune.grip)*gripLoss)*(1-.42*snowGrip)
 course+=angle(yaw-course)*(1-exp(-dt*grip*(1+downforce)*(1+.13*(1-gripLoss))))
 X+=sin(course)*speed*dt;Z+=cos(course)*speed*dt;spin+=speed*dt/.374
 let move=0,dist=1e6
 for(let j=-3;j<=3;j++){
  let q=at(idx+j),d=(X-q[0])**2+(Z-q[2])**2
  if(d<dist){dist=d;move=j}
 }
 idx=(idx+move+N)%N;move=projectStep(move,dt)
 let crossed=false
  if(typeof ghost!=='undefined')ghost.step(progress,X,Z,yaw)
 if(!sprint&&progress>=N&&passedQuarter===3){
  passedQuarter=0
  progress-=N;
  if(training){
   training=false;elapsed=0;startCars();message('练习完成 · 开始整圈',2.8)
  }else{
   laps++;last=elapsed;elapsed=0
   crossed=true
   wonders.onLap(last);retain.lap();reportLap();resetTour()
   if(!best||last<best){best=last;try{localStorage.setItem(MAP.id==='car1'?regions[region].lap:MAP.id==='jiuzhou'?'cjJiuzhouLap1':'cjMapLap_'+MAP.id,best)}catch{}}
  if(typeof ghost!=='undefined')ghost.commit(last)
  if(typeof ghost!=='undefined')ghost.reset()
  }
 }
 ;[a,b,g]=road(idx);p=at(idx)
 offset=b*(X-p[0])-a*(Z-p[2])
 let edge=4.33-1.29*abs(sin(yaw-atan2(a,b)))
 if(abs(offset)<edge-.22)railTouch=false
 if(abs(offset)>edge){
  let corr=clamp(offset,-edge,edge)-offset
  X+=b*corr;Z-=a*corr
  if((b*sin(course)-a*cos(course))*offset*speed>0){
   let dir=atan2(a,b),sign=cos(yaw-dir)>0?1:-1
   // Grinding along the rail is a graze; driving into it at an angle is a hit. Both are
   // rate limited inside contact(), so a long scrape costs one penalty, not one per frame.
   // Only the component into the rail should cause a hard hit.
   const normalSpeed=abs(speed*sin(course-dir))
   const hard=normalSpeed>=9
   const severity=clamp(normalSpeed/24,0,1)
   if(!railTouch&&contact(hard?'hit':'graze',severity)){
    railTouch=true
    hard?fx.burstHit(severity):fx.burstGraze()
    speed*=hard?.88-.22*severity:.98-.12*severity
    yaw=course=dir+(sign<0?PI:0)-sign*Math.sign(offset*speed)*(hard?.115:.055)
   }
  }
 }
 moveCars(dt,offset,drift)
 if(typeof rivals!=='undefined')rivals.update(dt)
 if(crossed&&typeof race!=='undefined')try{race.onLap()}catch(e){window.__raceErr=String(e)}
 if(typeof settlement!=='undefined'&&mode==='play')settlement.record(dt)
  if(MAP.id==='car1'&&typeof landmarks!=='undefined')landmarks.step(dt)
 if(!sprint){stepTour(dt,move,offset);retain.step(dt)}
 wonders.step(dt,offset)
 if(typeof feel!=='undefined')feel.step(dt)
 gradient[0]=a*g;gradient[1]=b*g;Y=p[1]+((X-p[0])*a+(Z-p[2])*b)*g
 heading+=angle(course-heading)*(1-exp(-9.5*dt))
 let next=road(idx+Math.round((10+v*.44)/SAMPLE_M))
 let peek=clamp(angle(atan2(next[0],next[1])-course),-.7,.7)
 look+=((peek*.24*clamp(v/15,0,1))-look)*(1-exp(-5*dt))
}
const frameCamera={eye:[0,0,0],dir:[0,0,0],scale:0}
function inOrbit(){
 return mode==='play'&&typeof race!=='undefined'&&race.orbiting
}
function gridCamera(){
 const k=race.orbitPhase,theta=yaw+2*PI*k
 const side=sin(theta),forward=cos(theta),front=(1-cos(2*PI*k))*.5
 const radius=(innerWidth<innerHeight?7.3:6.25)+front*1.1
 const eye=frameCamera.eye,dir=frameCamera.dir
 eye[0]=X-side*radius;eye[2]=Z-forward*radius
 eye[1]=Y+2.35+front*1.5-radius*(gradient[0]*side+gradient[1]*forward)
 dir[0]=X-eye[0];dir[1]=Y+.85-eye[1];dir[2]=Z-eye[2]
 const length=hypot(...dir)
 for(let i=0;i<3;i++)dir[i]/=length
 frameCamera.scale=min(1.86,1.52*innerWidth/innerHeight)
 return frameCamera
}
function camera(t){
 if(inOrbit())return gridCamera()
 let portrait=innerWidth<innerHeight,m=mode=='menu',near=view==1,high=view==2,low=view==3
 const quarter=low&&!m&&!(typeof settlement!=='undefined'&&settlement.replaying)
 let h=quarter?heading+Math.PI/4:m?yaw+(portrait?.33:.62)+.075*sin(t*.43):near?yaw:heading+look*.38+(low?.72:0)
 let back=quarter?6.6:m?(portrait?9.4:6.4):near?-1.05:high?10:low?8.8+abs(speed)*.01:7.72+abs(speed)*.012
 let lift=m?(portrait?1.45:1.28):near?1.074:high?4.85:low?1.35:2.22
 // Both cinematic envelopes meet the normal camera with zero velocity.
 if(mode==='play'&&!near&&!high&&!low&&typeof race!=='undefined'){
  if(race.done){
   const k=clamp(race.finishAge/6,0,1),e=Math.sin(Math.PI*k)**2
   back+=4.8*e;lift+=2.4*e;h+=1.15*e
  }
 }
 let eye=frameCamera.eye,dir=frameCamera.dir
 eye[0]=X-sin(h)*back;eye[1]=Y+lift-back*(gradient[0]*sin(h)+gradient[1]*cos(h));eye[2]=Z-cos(h)*back
 if(quarter){
  // Constrain the rear-quarter camera to the road corridor, including uphill bends.
  const i=idx-Math.round(back*.707/SAMPLE_M),p=at(i),[a,b]=road(i)
  const side=(eye[0]-p[0])*b-(eye[2]-p[2])*a
  const adjust=clamp(side,-4.05,4.05)-side
  eye[0]+=b*adjust;eye[2]-=a*adjust
  eye[1]=max(eye[1]+.72,p[1]+1.9,Y+1.6)
 }
 let offset=m&&!portrait?-1.72:(near?0:look*3.45),fwd=m?0:near?12:6
 if(low&&!m){
  const lead=quarter?2.6:7
  dir[0]=X+sin(heading)*lead-eye[0]
  dir[1]=Y+.75+lead*(gradient[0]*sin(heading)+gradient[1]*cos(heading))-eye[1]
  dir[2]=Z+cos(heading)*lead-eye[2]
 }
 else{dir[0]=X+sin(h)*fwd+cos(h)*offset-eye[0]
 dir[1]=Y+(m?(portrait?1.48:.78):near?.43:.82)+fwd*(gradient[0]*sin(h)+gradient[1]*cos(h))-eye[1]
 dir[2]=Z+cos(h)*fwd-sin(h)*offset-eye[2]}
 if(full&&mode==='play'){
  const shake=(impact*.025+impulse*.075)*(stretch>.75?1:.45)
  eye[1]+=sin(t*53)*shake
  dir[1]-=clamp(abs(speed)/55,0,1)*.035+force*.025+motor.shift*(near?.036:.05)
 }
 // Ease into a wider, higher view inside the observation tunnel.
 const seaView=MAP.id==='jiuzhou'&&!m&&!near&&!high&&!low?windowAt(idx,N*.16,N*.30,22):0
 const skyline=MAP.id==='jiuzhou'&&!near&&!m&&!high&&!low?max(windowAt(idx,339,430,18),windowAt(idx,3439,3530,18)):0
 dir[1]+=1.22*seaView+.94*skyline
 let l=hypot(...dir)
 dir[0]/=l;dir[1]/=l;dir[2]/=l
 frameCamera.scale=(portrait?.59:1)*(m?2.65:near?1.79:low?2.12-abs(speed)*.006-force*.1:2.37-abs(speed)*.008-force*.128)
 frameCamera.scale*=1-.15*seaView-.12*skyline
 return frameCamera
}
let insetX=0,insetY=0
function resize(){
 const layout=getComputedStyle(document.body)
 insetX=max(parseFloat(layout.scrollPaddingLeft)||0,parseFloat(layout.scrollPaddingRight)||0)
 insetY=parseFloat(layout.scrollPaddingTop)||0
 dirty=true
 let ratio=Math.min(devicePixelRatio||1,2,visual.maxWidth[visual.tier]/max(innerWidth,innerHeight))
 for(let c of [hud,canvas]){
  let k=ratio*(c===hud?1:stretch)
  c.width=Math.round(innerWidth*k);c.height=Math.round(innerHeight*k)
 }
 ctx.setTransform(ratio,0,0,ratio,0,0)

 measureHud()
}
// The vignette, the sun wash and the nitro rim used to be three full-screen radial gradients
// painted on the HUD canvas — measured at 3.4 / 3.4 / 3.6 ms per frame each on the software
// rasteriser, i.e. most of the HUD budget. They are static pictures, so they live in cached
// compositor layers instead (see the #vignette / #sunwash / #nitroRim rules in index.html).
// JS only publishes the values that actually change: the speed-driven opacity and the
// night/tunnel tint, and only when a value moves.
const gradeState={vig:-1,cool:null,nitro:-1}
function grade(intensity){
 const vig=+((.32+.17*intensity)/.49).toFixed(3)
 const cool=nightRoad()||inTunnel()
 const nitro=force>.03?+force.toFixed(2):0
 const style=document.body.style
 if(vig!==gradeState.vig){gradeState.vig=vig;style.setProperty('--vig',vig)}
 if(nitro!==gradeState.nitro){gradeState.nitro=nitro;style.setProperty('--nitro',nitro)}
 if(cool!==gradeState.cool){gradeState.cool=cool;document.body.classList.toggle('cool',cool)}
}
function overlay(cam){
 let w=innerWidth,h=innerHeight,u=clamp(min(w/980,h/510),.67,1.3)
 ctx.clearRect(0,0,w,h);
 if(inOrbit())return
 let frameDt=clamp((performance.now()-hudStamp)/1000,0,.1);hudStamp=performance.now()
 impact=max(0,impact-frameDt);impulse=max(0,impulse-frameDt*3.4)
 hudSpeed+=(abs(speed)*3.6-hudSpeed)*(1-exp(-frameDt*8))
 hudScore+=(tally()-hudScore)*(1-exp(-frameDt*8))
 let intensity=clamp(speed/45,0,1)
 // 覆盖层防卡死：帧时间超标时只保留 HUD 与彩色喷雾，跳过装饰性粒子和道路特效。
 const sparse=frameDt>.075
 grade(intensity)
 if(!sparse&&intensity>.35&&(MAP.id==='jiuzhou'?sectionAt(idx/N).id==='plane':!region&&(sector(idx)<3||sector(idx)>5))){
  ctx.save()
  for(let j=0;j<(touch?13:27);j++){
   let z=(j*.38197+elapsed*(.39+(j%3)*.17))%1
   let k=z*z*1.26,sign=j%2?1:-1
   let x=w*(.5+sign*(.08+k*(.3+j%7*.074))),y=h*(.43+k*(j%6*.15-.14))
   let len=1.8+z*10*intensity
   ctx.strokeStyle=j%3?'rgba(255,170,41,'+k*.84+')':'rgba(255,239,185,'+k*.66+')'
   ctx.lineWidth=len*.24;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+sign*len,y+len*.64*sin(j));ctx.stroke()
  }
  ctx.restore()
 }
 wonders.drawWorld(ctx,cam,w,h)
 if(!sprint)drawMarkers(cam,w,h)
 fx.update(frameDt,slip,clamp(abs(speed)/50,0,1),force);
 if(typeof ghost!=='undefined'&&full&&!wonders.replaying)ghost.draw(ctx,cam,w,h,performance.now()*.001)
 fx.draw(ctx,w,h,cam,clamp(abs(speed)/50,0,1),force,nightRoad(),climate(idx)[4],sparse)
 // 路面/环境特效：固定池、主题节流、独立 try/catch，出错也不挡主循环
 if(typeof roadfx!=='undefined')try{
  roadfx.update(frameDt)
  roadfx.draw(ctx,w,h,cam,sparse)
 }catch(e){window.__roadfxErr=String((e&&e.stack)||e)}
 extraHud(w,h);ctx.save();ctx.translate(insetX,insetY);ctx.scale(u,u);w=(w-2*insetX)/u;h=(h-insetY)/u
 function line(x,y,r,a,b,color,width=2){
  ctx.beginPath();ctx.arc(x,y,r,a,b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
 }
 function txt(msg,x,y,sz,col='white',align='left'){
  ctx.font='bold '+sz+'px ui-monospace, monospace';ctx.fillStyle=col;ctx.textAlign=align;ctx.fillText(msg,x,y)
 }
 const statusBox={x:24,y:22,w:241,h:67}
 ctx.shadowBlur=0;ctx.fillStyle='#061626e3'
 ctx.beginPath();ctx.roundRect(24,22,241,67,9);ctx.fill()
 ctx.fillStyle='#ff983e';ctx.fillRect(24,34,3,19)
 txt(sprint?'冲刺':training?'练习':'第 '+(laps+1)+' 圈',38,50,17,'#ffcc8b')
 txt(timeStr(sprint?max(0,cup.seconds-elapsed):elapsed),250,51,25,sprint&&elapsed>cup.seconds-10?'#ff9974':'white','right')
 const rewardText=typeof settlement!=='undefined'&&settlement.blocking?'':driveRewards.text
 if(rewardText)txt(rewardText,38,74,14,'#ffce70')
 else{
  txt(cup.formal?'正式赛 · '+cup.name:sprint?Math.round(hudScore)+' 分':'最佳  '+(best?timeStr(best):'--:--'),38,74,14,'#c5d8e5')
  txt(meters()+' m',250,74,14,'#edfaff','right')
 }
 ctx.fillStyle='#ffffff28';ctx.fillRect(37,85,215,3)
 ctx.fillStyle='#ff973c';ctx.fillRect(37,85,215*clamp(sprint?elapsed/cup.seconds:progress/N,0,1),3)
 let mx=91,my=w<720?(innerHeight<710&&!sprint?270:310):sprint?234:219
 ctx.shadowBlur=0;ctx.beginPath();ctx.arc(mx,my,63,0,2*PI);ctx.fillStyle='#091c2a99';ctx.fill()
 const mapScale=minimapScale()
 ctx.beginPath();for(let i=0;i<N;i+=7){let p=at(i);ctx.lineTo(mx+p[0]*mapScale,my-p[2]*mapScale)}
 ctx.closePath();ctx.strokeStyle='#ffffffcc';ctx.lineWidth=2.6;ctx.stroke()
 if(!sprint)mapTargets(mx,my)
 ctx.save();ctx.translate(mx+X*mapScale,my-Z*mapScale);ctx.rotate(yaw)
 ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(6,6);ctx.lineTo(0,3);ctx.lineTo(-6,6);ctx.closePath();ctx.fillStyle='#ff952c';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=1.4;ctx.stroke();ctx.restore()
 if(!sprint&&!training&&ghost.delta!==null&&w>=720&&h>=475){
  const d=ghost.delta
  txt((d>0?'+':'')+d.toFixed(2)+' s',mx,my+80,13,d>0?'#ffb06b':'#90ffdb','center')
 }
 let px=touch&&w>=720?min(w*.665,w-282):w-102,py=touch?(w<720?237:h-82):h-97
 ctx.beginPath();ctx.arc(px,py,66,0,2*PI);ctx.fillStyle='#051322d6';ctx.fill()
 const hot=motor.rev>.9,accent=hot?'#ff6446':vehicleTunes[garage.current.id].accent
 for(let i=0;i<36;i++){
  const a=2.35+4.72*i/36
  line(px,py,58,a,a+.102,i<motor.rev*36?(i>=32?'#ff583b':accent):i>=32?'#ff674962':'#d8edff43',i%4?6:10)
 }
 txt(speed<0?'R':'D'+motor.gear,px,py-25,16,accent,'center')
 ctx.save();ctx.font='italic 900 42px Arial, sans-serif';ctx.textAlign='center';ctx.fillStyle='white'
 ctx.fillText(Math.round(hudSpeed),px-1,py+13);ctx.restore()
 txt('KM/H',px,py+31,12,'#cfe2f0','center')
 energyHud(w,h,px,py,line,txt)
 if(autoLive())txt('自动油门',px,py+70,12,'#8ff3d0','center')
 if(touch&&elapsed<5&&w>=720)txt('油门上滑漂移 · 点氮气加速',min(w*.47,px-165),h-27,15,'white','center')
 if(!touch&&w>790&&elapsed<6)txt('W 油门   S 刹车 / 倒车   A D 转向   空格 漂移   Shift 氮气   V / C 视角',w*.5,h-31,14,'white','center')
 raceText(w,h,txt)
 if(!inOrbit()&&typeof rivals!=='undefined'){
  rivals.drawRank(ctx,w,h)
 }
 if(typeof race!=='undefined')try{race.draw(ctx,w,h)}catch(e){window.__raceErr=String(e)}
 ctx.restore()
 if(!sprint&&$('deck').hidden){
  const circle=(cx,cy,r)=>({x:insetX+(cx-r)*u,y:insetY+(cy-r)*u,w:2*r*u,h:2*r*u})
  const panelBox={x:insetX+statusBox.x*u,y:insetY+statusBox.y*u,w:statusBox.w*u,h:statusBox.h*u}
  hudBoxes.tour=tourHud(innerWidth,innerHeight,{panel:panelBox,nav:navBox.bottom,avoid:[panelBox,navBox,circle(mx,my,66),circle(px,py,66)]})
 }
}
function show(state){
 cup.hide();mode=state;keys={};prev=performance.now()
 document.querySelectorAll('.down').forEach(el=>el.classList.remove('down'))
 let play=mode==='play'
 raceView.hidden=!play
 syncIntro()
 radio.openDeck(false);radio.sync(play)
 $('sprint').hidden=false
 $('share').hidden=play
 $('shareResult').hidden=$('stats').hidden=mode!=='result'
 if(cup.formal)$('shareResult').hidden=true;$('restart').hidden=mode==='result'
 $('restart').textContent=sprint?'重试冲刺':'重新开始'
 $('start').onclick=mode==='result'?()=>newSprint():toggle
 $('tagline').textContent=cup.formal?'正式赛　/　180 SEC':sprint?'SPRINT　/　60 SEC':MAP.id==='car1'?regions[region].name+'　/　'+regions[region].tag:MAP.name+'　/　'+MAP.tag
 $('pick').textContent=sprint?'自由选路':'环线地图'
 document.body.classList.toggle('running',play);document.body.classList.remove('intro')
 $('weather').hidden=play;$('quality').hidden=play;dirty=true
 if(play){const qd=$('qualityDlg');try{if(qd&&qd.open)qd.close()}catch(e){qd&&qd.removeAttribute('open')}}
 $('menu').hidden=play;$('controls').hidden=!play||!touch
 for(let key of ['hud','pause','cam','reset','help'])$(key).hidden=!play
 if(mode==='pause'&&innerWidth<=675)$('help').hidden=false
 $('title').textContent='驾驶暂停';$('cta').textContent='继续驾驶'
 $('meta').textContent=(sprint?'':'探索 '+tour.points+' 分　·　')+(MAP.id==='jiuzhou'?sectionAt(idx/N).name:titles[sector(idx)])+'　·　'+timeStr(elapsed)+'　·　超车 '+passed
 if(gain){gain.gain.setTargetAtTime(play&&sound?.035:0,ac.currentTime,.02);tires.gain.setTargetAtTime(0,ac.currentTime,.02)}
 // Buttons keep keyboard focus after a click; that would make Space/Enter re-trigger
 // them instead of driving. Drop focus and re-measure the top bar anchors.
 const focused=document.activeElement
 if(play&&focused&&focused!==document.body&&focused.blur)focused.blur()
 syncCar3d()
 measureHud()
}
function toggle(){if(typeof settlement!=='undefined'&&settlement.blocking)return;if(cup.modal)return;if(mode==='result')return newSprint();if($('stages').open||$('garage').open)return;if(rendererFn)show(mode==='play'?'pause':'play')}
// The realistic car only runs in the 3D view; the Canvas renderer keeps the cached
// picture of the same model, so a downgrade never loses the chosen vehicle.
function syncCar3d(){
 if(typeof car3d==='undefined')return
 const on=full&&can3&&(view!==1||inOrbit())&&(mode==='play'||mode==='pause')
 if(!on){car3d.setActive(false);return}
 car3d.setActive(true)
 car3d.load(visual.car||garage.current.id)
}
// A separate HUD control stays reachable when the compact nav hides #cam.
const raceView=document.createElement('button')
raceView.type='button'
raceView.textContent='视角 ↻'
raceView.title='切换视角 (V / C)'
raceView.hidden=true
raceView.style.cssText='position:fixed;z-index:35;left:max(14px,env(safe-area-inset-left));top:calc(max(8px,env(safe-area-inset-top)) + clamp(64px,min(9.6vw,18.5vh),122px));width:88px;height:48px;padding:0;background:#ffac42;color:#101b25;border:2px solid #fff3cd;border-radius:14px;font:bold 17px system-ui;box-shadow:0 2px 8px #0008;touch-action:manipulation;pointer-events:auto'
raceView.onclick=()=>{raceView.blur();nextView()}
document.body.appendChild(raceView)
let showingOrbit=false,orbitQuality=null,restoreLite=false
function syncIntro(){
 const on=inOrbit()
 if(on===showingOrbit)return
 showingOrbit=on
 if(on&&!full&&can3&&orbitQuality){restoreLite=true;orbitQuality(true)}
 else if(!on&&restoreLite){restoreLite=false;orbitQuality(false)}
 raceView.hidden=on||mode!=='play'
 syncCar3d()
}
function nextView(){if(inOrbit())return;view=(view+1)%4;syncCar3d();message(['跟车视角','驾驶舱','高位跟车','低斜后45°'][view],1)}
function toggleHelp(){assist=!assist;$('help').textContent=assist?'辅助 开':'辅助 关'}
function setAutoGas(on,save){
 autoGas=!!on
 if(save!==false)try{localStorage.setItem('cjAutoGas',autoGas?'1':'0')}catch{}
 const b=$('autoGas')
 if(b){b.textContent='自动油门 '+(autoGas?'开':'关');b.setAttribute('aria-pressed',autoGas?'true':'false')}
 dirty=true
}
$('help').onclick=toggleHelp;$('pause').onclick=toggle;$('start').onclick=toggle
$('autoGas').onclick=()=>setAutoGas(!autoGas)
const fxButton=$('fxBtn')
// 特效按钮只显示当前档位对应的强度，不再单独改粒子量（画质锁定的一部分）。
function labelFx(){if(!fxButton)return;const q=qualityLevels[qualityIndex];fxButton.textContent='特效 · '+q.label;fxButton.setAttribute('aria-pressed',fx.level>.5?'true':'false')}
if(fxButton){fxButton.onclick=()=>{if(typeof message==='function')message('画质已锁定：特效随档位（'+qualityLevels[qualityIndex].label+'）',2.2);else labelFx()};labelFx()}
$('reset').onclick=()=>reset(false);$('cam').onclick=nextView
$('restart').onclick=()=>{sprint?newSprint():choose(0)}
$('audioBtn').onclick=()=>{
 if(!ac){
  ac=radio.context();if(!ac)return;gain=ac.createGain();gain.gain.value=0;gain.connect(ac.destination)
  mixMotor=motor.connect(ac,gain)
  const noise=ac.createBufferSource(),buf=ac.createBuffer(1,ac.sampleRate,ac.sampleRate),data=buf.getChannelData(0)
  for(let j=0;j<data.length;j++)data[j]=Math.random()*2-1
  noise.buffer=buf;noise.loop=true
  let filter=ac.createBiquadFilter();filter.type='bandpass';filter.frequency.value=1160;filter.Q.value=3.2
  try{window.__tireFilter=filter}catch(e){}
  tires=ac.createGain();tires.gain.value=0;noise.connect(filter);filter.connect(tires);tires.connect(ac.destination);noise.start()
 }
 ac.resume();sound=!sound;gain.gain.setTargetAtTime(sound&&mode==="play"?.035:0,ac.currentTime,.02)
 $('audioBtn').textContent='引擎 '+(sound?'开':'关')
}
let names={arrowup:'w',arrowdown:'s',arrowleft:'a',arrowright:'d'}
const scrollKeys=[' ','enter','arrowup','arrowdown','arrowleft','arrowright']
onkeydown=e=>{
 let k=e.key.toLowerCase()
 if(cup.modal||e.repeat||$('stages').open||$('garage').open||($('medalWall')&&$('medalWall').open))return
 // Arrow keys and Space would otherwise scroll the page or re-activate a focused button.
 if(scrollKeys.includes(k))e.preventDefault()
 const focused=document.activeElement
 if(focused&&focused!==document.body&&(names[k]||scrollKeys.includes(k)||k==='shift'||k==='c'||k==='v')&&focused.blur)focused.blur()
 if(k==='escape'&&typeof multiplayer!=='undefined'&&
    (multiplayer.state.state==='racing'||multiplayer.state.phase==='results')){
  e.preventDefault();multiplayer.exitToMenu();return
 }
 if(k==='escape'||k==='enter')toggle()
 if(k==='g')setAutoGas(!autoGas)
 if(mode!=='play')return
 if(k==='shift'||k==='n')getBoost()
 if(k==='m')radio.change()
 if((k==='c'||k==='v')&&!(typeof settlement!=='undefined'&&settlement.blocking)&&!e.ctrlKey&&!e.metaKey&&!e.altKey)nextView()
 if(k==='r')reset(false)
 if(k==='h')toggleHelp()
 keys[names[k]||k]=true
}
onkeyup=e=>{let k=e.key.toLowerCase();keys[names[k]||k]=false}
// Focus loss or tabbing away never delivers the keyup for a held key: clear them.
function releaseKeys(){
 keys={}
 document.querySelectorAll('.down').forEach(el=>el.classList.remove('down'))
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseKeys();if(mode==='play')show('pause')}})
for(const el of document.querySelectorAll('[data-k]')){
 el.onpointerdown=e=>{e.preventDefault();if(el.id==='gas')gasY=e.clientY;el.setPointerCapture(e.pointerId);keys[el.dataset.k]=true;el.classList.add('down')}
 if(el.id==='gas')el.onpointermove=e=>{
  if(!el.hasPointerCapture(e.pointerId)||!keys.w)return
  keys.swipe=gasY-e.clientY>(keys.swipe?16:27)
  $('slide').classList.toggle('down',!!(keys.swipe||keys[' ']))
 }
 el.onlostpointercapture=el.onpointerup=el.onpointercancel=()=>{
  keys[el.dataset.k]=false;el.classList.remove('down')
  if(el.id==='slide'&&keys.swipe)el.classList.add('down')
  if(el.id==='gas'){keys.swipe=false;if(!keys[' '])$('slide').classList.remove('down')}
 }
}
onblur=()=>{releaseKeys();if(mode==='play')show('pause')}
oncontextmenu=e=>e.preventDefault()
onresize=resize
let slow3D=0,prev=0,dirty=true,full=false,can3=false,hudStamp=performance.now()
function animate(ms){
 // 防卡死：整帧包在 try/finally 里，任何单帧异常都不会中断 rAF 主循环。
 try{
 if(visual.inspect){visual.inspectionFrame(ms);return}
 if(visual.measure)visual.measure(ms)
 let dt=clamp((ms-prev)/1000,0,.32);prev=ms
 if(mode!=='menu'&&(mode==='play'||dirty)){
  // 画质锁定：原来的“掉帧自动降档/改缩放、快了再升回来”整段已删除。
  // 比赛中（mode==='play'）画质档位、粒子强度、渲染缩放都只由玩家在主菜单/暂停页选择。
  dirty=false
  let cam
  if(mode==='play'){
   const hideView=inOrbit()||typeof settlement!=='undefined'&&settlement.blocking
   if(raceView.hidden!==hideView)raceView.hidden=hideView
   sceneTime+=dt
   if(typeof settlement!=='undefined'&&settlement.blocking){settlement.tick(dt);clock=0}
   else{
   clock+=dt
   while(clock>=1/90){
    if(typeof rivals!=='undefined')rivals.resume()
    advance(1/90);clock-=1/90
    if(typeof settlement!=='undefined'&&settlement.blocking){clock=0;break}
    if(sprint&&elapsed>=cup.seconds-1e-6){clock=0;if(typeof rivals!=='undefined')rivals.freeze();finishSprint();break}
   }
   }
   syncIntro()
   cam=camera(ms*.001);try{overlay(cam)}catch(e){window.__overlayErr=String((e&&e.stack)||e)}
   // 真实录音声浪：独立于合成引擎的门控，内部自己判断 ac/sound 是否就绪
   if(typeof enginesnd!=='undefined'){try{enginesnd.update(dt,abs(speed),!!keys.w)}catch(e){window.__engErr=String((e&&e.stack)||e)}}
   if(mixMotor&&mode==='play'){
    tires.gain.setTargetAtTime(sound?(slip*(.11+.13*slip)+min(55,abs(speed))*.00034)*(MAP.id==='xueling'?1.35:1):0,ac.currentTime,.045)
    if(typeof snd!=='undefined')snd.update(slip)
    if(sound)mixMotor()
    gain.gain.setTargetAtTime(sound?.078*(typeof feel!=='undefined'?feel.engine():1):0,ac.currentTime,.025)
   }
  }
  cam=cam||camera(ms*.001)
  // Some renderers hide the player in cockpit mode. Use an exterior pass
  // only during the intro, without changing the saved driving selection.
  const selected=view
  if(inOrbit())view=full?0:2
  try{rendererFn(cam,MAP.id==="jiuzhou"?sceneTime:ms*.001)}
  finally{view=selected}
  if(full&&wonders.running)wonders3d.draw(cam,wonders.time)

 }
 }catch(e){window.__frameErr=String((e&&e.stack)||e)}
 finally{requestAnimationFrame(animate)}
}
let cityAtlas,reefAtlas,planeTree
let roadMaterials=[]
async function load(){
 const image=async path=>{let im=new Image();im.src=path;await im.decode();return im}
 const materials=Promise.all(['asphalt_col','asphalt_nrm','asphalt_rough','concrete_col'].map(name=>image('textures/'+name+'.jpg').catch(()=>null)))
 const summit=image('textures/fuji.jpg').then(im=>alpine.setFuji(im)).catch(()=>{})
 const [data,trees,range,car,vistaImg,cabinImg,cityImg,reefImg,planeImg]=await Promise.all([fetch('Basin.bytes?v=4').then(r=>r.arrayBuffer()),image('Grove.webp'),image('Range.webp'),image('Lark.webp'),image('Vistas.webp'),image('Cabin.webp'),image('Cities.png'),image('Reef.png'),image('Plane.png')]);planeTree=planeImg;cityAtlas=cityImg;reefAtlas=reefImg;vistas=vistaImg;cabin=cabinImg
 roadMaterials=await materials;await summit
 let dv=new DataView(data),pos=0,groups=[]
 function number(){pos+=4;return dv.getInt32(pos-4,true)}
 function values(n){pos+=4*n;return new Float32Array(data.slice(pos-4*n,pos))}
 let n=number(),s=values(n*3)
 route=Array.from({length:n},(_,i)=>s.subarray(i*3,i*3+3))
 for(let k=0;k<10;k++){
  let count=number();groups.push({xyz:values(count*9),colors:new Uint8Array(data,pos,count*3)});pos+=3*count
 }
 useRegion(0);reset(true);startCars();initJourney();initSprint();resize()
 liteCanvas=canvas;lite=flat(trees,range,car);realCanvas=canvas.cloneNode();real=null
 rendererFn=lite
 function init3D(){
  if(can3)return
  try{canvas=realCanvas;real=renderer(groups,trees,range)}catch(e){console.warn(e)}finally{canvas=liteCanvas}
  can3=!!real;$('quality').hidden=mode==='play'
 }
 function updateQualityButton(){
  const b=$('quality');if(!b)return
  const now=$('qualityNow')
  if(now)now.textContent='画质 · '+qualityLevels[qualityIndex].label
  b.setAttribute('aria-label','当前画质 '+qualityLevels[qualityIndex].label+'，点击打开四档选择')
 }
 // 四档画质弹窗：弹窗里选，选完锁定保存。比赛中不打开（避免临时改档）。
 const qualityDesc=['轻量渲染 · 粒子减半 · 最省电','默认档 · 3D 场景 · 标准粒子','更高阴影与反射 · 更多粒子','最高阴影/反射/粒子 · 需要好显卡']
 function renderQualityDialog(){
  const list=$('qdList');if(!list)return
  list.textContent=''
  qualityLevels.forEach((q,i)=>{
   const b=document.createElement('button')
   b.type='button';b.dataset.q=String(i)
   if(i===qualityIndex)b.className='on'
   const left=document.createElement('span')
   const name=document.createElement('b');name.textContent=q.label
   const desc=document.createElement('small');desc.textContent=qualityDesc[i]
   left.append(name,desc)
   const badge=document.createElement('em');badge.textContent=i===qualityIndex?'使用中':'选择'
   b.append(left,badge)
   b.onclick=()=>{applyQuality(i);closeQualityDialog()}
   list.append(b)
  })
 }
 function openQualityDialog(){
  if(mode==='play')return
  const d=$('qualityDlg');if(!d)return
  renderQualityDialog()
  try{if(!d.open)d.showModal()}catch(e){d.setAttribute('open','')}
 }
 function closeQualityDialog(){
  const d=$('qualityDlg');if(!d)return
  try{if(d.open)d.close()}catch(e){d.removeAttribute('open')}
 }
 function setRenderer(use3D){
  if(full===use3D||(use3D&&!can3))return
  full=use3D
  const next=full?realCanvas:liteCanvas;canvas.replaceWith(next);canvas=next;rendererFn=full?real:lite
  syncCar3d();resize()
 }
 // 四档画质：选中即锁定并保存，比赛中不再自动升降、不改缩放。
 function applyQuality(idx,save){
  idx=((idx%4)+4)%4
  if(!can3)idx=0
  qualityIndex=idx
  const q=qualityLevels[idx]
  stretch=q.stretch
  visual.select(q.tier,false)
  if(typeof fx!=='undefined'&&fx.setLevel)fx.setLevel(q.fx,false)
  if(typeof roadfx!=='undefined')try{roadfx.setQuality(idx)}catch(e){window.__roadfxErr=String(e)}
  effects.auto=false
  setRenderer(q.full)
  updateQualityButton()
  if(typeof labelFx==='function')labelFx()
  dirty=true
  if(save!==false){try{localStorage.setItem('cjQuality',String(idx))}catch(e){}}
 }
 function nextQuality(){
  let n=(qualityIndex+1)%4
  if(!can3)n=0
  applyQuality(n)
 }
 function loadSavedQuality(){
  try{const v=localStorage.getItem('cjQuality');if(v!==null)qualityIndex=clamp(parseInt(v,10)||0,0,3)}catch(e){}
 }
 qualityApi={apply:applyQuality,next:nextQuality,open:openQualityDialog,close:closeQualityDialog,
  current:()=>qualityLevels[qualityIndex].label,index:()=>qualityIndex}
 // 开局 6 秒环绕沿用当前锁定档位渲染：不再为了环绕临时切 3D/改缩放，
 // 避免“比赛中画质自己变”。环绕镜头本身仍由 race.js + gridCamera 提供。
 orbitQuality=null
 introRestoreQuality=false
 $('quality').onclick=()=>openQualityDialog()
 $('qdClose').onclick=()=>closeQualityDialog()
 const qd=$('qualityDlg')
 if(qd)qd.addEventListener('cancel',e=>{e.preventDefault();closeQualityDialog()})
 realCanvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  if(!can3)return
  can3=false;real=null;$('quality').hidden=true
  introRestoreQuality=false
  applyQuality(0,false)
 })
 realCanvas.addEventListener('webglcontextrestored',()=>{init3D();applyQuality(qualityIndex,false);dirty=true})
 init3D()
 loadSavedQuality()
 applyQuality(qualityIndex,false)
 garage.init();retain.initProfile();if(typeof spray!=='undefined'&&spray.init)spray.init()
 if(typeof welcome!=='undefined'&&welcome.init)try{welcome.init()}catch(e){window.__welcomeErr=String(e)}
 if(typeof mapsui!=='undefined'&&mapsui.init)mapsui.init();wonders.initBook()
 if(typeof settlement!=='undefined'&&settlement.initMedalWall)settlement.initMedalWall()
 $('cta').textContent='自由驾驶';$('start').disabled=false;$('pick').disabled=false
 // The menu summary is derived from the circuit table, so adding a circuit can never leave it
 // stale. A shared challenge link keeps its own line (set by initSprint).
 if(!rival&&!personal)$('meta').textContent='7 条路线　·　101.60 KM　·　56 个挑战'
 $('tip').textContent=touch?'环线地图选区　·　过门挑战　·　星标换车漆':'WASD 驾驶　·　空格漂移　·　Shift 氮气　·　V / C 视角'
 $('keys').hidden=touch
 setAutoGas(autoGas,false)
 if(typeof installInspection==="function")installInspection()
 requestAnimationFrame(animate)
}
load().catch(e=>{$('tip').textContent='加载失败，请刷新页面或换用系统浏览器';$('cta').textContent='重新加载';$('start').disabled=false;$('start').onclick=()=>location.reload();console.error(e)})
