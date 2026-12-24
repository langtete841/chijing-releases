// 秘境奇遇 · 调度与状态机（第一阶段：机制先行，画面为可跑的简化版）
//
// 五个奇遇共用一套：条件 → 1 Hz 掷骰 → 启动 → 进行 → 结算 → 冷却 → 首次奖励落盘。
// 设计约束：
//  * 每帧只做常数次判断，不 new 对象、不建数组（状态对象在模块加载时一次建好）。
//  * 触发概率、冷却、保底只在这里决定；绘制只读状态。
//  * 存档独立键 cjWonders1；开发调试写影子对象，正式记录不受影响。
//  * 「另一个自己」只认真实历史轨迹；没有轨迹时该奇遇保持未解锁、永不触发。
const wonders=(()=>{
 const KEY='cjWonders1',SELF_KEY='cjSelfLaps1'
 const DEV=/([?&])dev=1\b/.test(location.search)||(()=>{try{return localStorage.cjDev==='1'}catch(e){return false}})()
 // 注册表：region 为触发环线（-1 任意），site 为允许触发的采样窗口（null 全线）。
 const DEFS=[
  {id:'aurora',name:'极光爆发',clue:'雪山之巅，夜空偶尔会醒来。',region:3,site:[2200,2700],
   rarity:'稀有',duration:30,minReady:2,base:.38,reward:'彩蛋奖牌 +1 · 极光青车漆',
   hint:'夜航 · 霜原雪岭 · 保持高速（每局60秒内必遇）'},
  {id:'phantom',name:'午夜幽灵车',clue:'午夜的后视镜里，有时会多出一束蓝光。',region:2,site:null,
   rarity:'稀有',duration:34,minReady:3,base:.32,reward:'彩蛋奖牌 +1 · 称号「午夜追逐者」',
   hint:'夜 · 霓虹山城 · 连续驾驶'},
  {id:'whale',name:'深海巨鲸',clue:'落日沉入海平线前，听听海的声音。',region:1,site:[0,320],
   rarity:'少见',duration:22,minReady:2,base:.42,reward:'彩蛋奖牌 +1 · 深海蓝车漆',
   hint:'落日海岸 · 临海观景段 · 非雨夜'},
  {id:'ufo',name:'神秘飞行物',clue:'有些星星，不遵循原本的轨迹。',region:3,site:[600,1400],
   rarity:'极稀有',duration:22,minReady:2,base:.30,reward:'彩蛋奖牌 +1 · 称号「星际探索者」',
   hint:'任意赛道夜航或每局60秒保底触发'},
  {id:'self',name:'另一个自己',clue:'这条路上，有一个人比你更熟悉你自己。',region:-1,site:null,
   rarity:'特殊',duration:60,minReady:2,base:1,reward:'彩蛋奖牌 +1 · 称号「超越自我」',
   hint:'在同一条环线上跑出过完整一圈'}
 ]
 const IDS=DEFS.map(d=>d.id)
 // 运行时状态（全部预建，帧内只改字段）
 const st={tick:0,cooldown:0,last:'',ready:{},fail:{},active:null,t:0,drive:0,sessionSeen:0,
  ghostGap:0,ghostSpeed:0,chaseSpeed:0,lateral:0,velocity:0,passed:false,success:false,
  dissolve:0,dissGap:0,dissLat:0,dissWin:false,praise:0,after:0,tint:0,tintOn:-1,wtX:-1,wtY:-1,
  debug:false,bonus:false,whaleBreach:false,ufoStage:0,guaranteed:false}
 for(const id of IDS){st.ready[id]=0;st.fail[id]=0}
 let save={v:2,found:{},titles:[],pity:{},total:0,eggMedals:0}
 try{
  const raw=JSON.parse(localStorage.getItem(KEY)||'null')
  if(raw&&typeof raw==='object'&&raw.found)save=Object.assign(save,raw)
 }catch(e){}
 if(!save.pity||typeof save.pity!=='object')save.pity={}
 if(typeof save.found!=='object'||Array.isArray(save.found))save.found={}
 if(!Array.isArray(save.titles))save.titles=[]
 if(typeof save.eggMedals!=='number'||!isFinite(save.eggMedals)||save.eggMedals<0)save.eggMedals=save.total|0
 for(const id of IDS)if(typeof save.found[id]!=='object')delete save.found[id]
 for(const id of IDS)if(typeof save.pity[id]!=='number')save.pity[id]=0
 let devLog={found:{},total:0,eggMedals:0}
 function persist(){
  if(DEV||st.debug)return false
  try{localStorage.setItem(KEY,JSON.stringify(save));return true}catch(e){return false}
 }
 // ————————————— 轨迹存档（另一个自己）：每 6 采样 = 12 m 一行，整圈约 530 行 —————————————
 // 一行 5 个字段：进度、横向(cm)、速度(km/h)、相对路向的朝向(1/100 rad)、漂移标记。
 const SELF_STRIDE=6,SELF_MAX=2
 let laps={}
 try{const raw=JSON.parse(localStorage.getItem(SELF_KEY)||'null');if(raw&&typeof raw==='object')laps=raw}catch(e){laps={}}
 for(const k of Object.keys(laps)){
  if(!Array.isArray(laps[k])){delete laps[k];continue}
  laps[k]=laps[k].filter(l=>Array.isArray(l?.rows)&&l.rows.length%5===0&&l.rows.length>=600&&l.rows.length<=4096&&l.rows.every(Number.isFinite)).slice(-SELF_MAX)
 }
 const rec={rows:new Int16Array(4096),n:0,next:0,live:false}
 const replay={lap:null,progress:0}
 function lapList(id){return laps[String(id)]||(laps[String(id)]=[])}
 function hasHistory(id){const l=laps[String(id)];return !!(l&&l.length)}
 function pickHistory(id){
  const l=laps[String(id)]
  if(!l||!l.length)return null
  const lap=l[l.length-1]
  return lap&&lap.rows&&lap.rows.length>=120?lap:null
 }
 function recordReset(){rec.n=0;rec.next=0;rec.live=false}
 function recordStep(offset){
  if(mode!=='play'||sprint||training)return
  if(!rec.live){rec.n=0;rec.next=progress;rec.live=true}
  if(progress<rec.next)return
  rec.next=progress+SELF_STRIDE
  if(rec.n>=rec.rows.length/5)return
  const o=rec.n*5,[ra,rb]=road(idx)
  rec.rows[o]=progress|0
  rec.rows[o+1]=Math.round(offset*100)
  rec.rows[o+2]=Math.round(abs(speed)*3.6)
  rec.rows[o+3]=Math.round(angle(yaw-atan2(ra,rb))*100)
  rec.rows[o+4]=slip>.22?1:0
  rec.n++
 }
 function commitLap(lapTime){
  if(rec.n<120||rec.rows[0]>10||rec.rows[(rec.n-1)*5]<N-12)return false
  const rows=[]
  for(let i=0;i<rec.n*5;i++)rows.push(rec.rows[i])
  const l=lapList(region)
  l.push({t:Math.round((lapTime||0)*100)/100,car:garage.current.id,paint:garage.paint.id,rows})
  while(l.length>SELF_MAX)l.shift()
  if(!DEV)try{localStorage.setItem(SELF_KEY,JSON.stringify(laps))}catch(e){}
  return true
 }
 // ————————————— 条件 —————————————
 function nightNow(){return typeof nightRoad==='function'?nightRoad():false}
 function inSite(def){
  if(!def.site)return true
  return idx>=def.site[0]&&idx<=def.site[1]
 }
 function cond(id){
  switch(id){
   case 'aurora':return region===3&&nightNow()&&inSite(DEFS[0])&&abs(speed)>26
   case 'phantom':return region===2&&st.drive>60&&abs(speed)>18
   case 'whale':return region===1&&inSite(DEFS[2])&&weather!==1&&abs(speed)>10
   case 'ufo':return (region===3||region===0)&&nightNow()&&inSite(DEFS[3])&&abs(speed)>14
   case 'self':return hasHistory(region)&&st.drive>20&&abs(speed)>10
  }
  return false
 }
 function chance(id,def){
  // 条件维持越久、连续未触发越多，概率越高；长期未见有保底加成。
  const ready=st.ready[id],fail=st.fail[id],pity=save.pity[id]||0
  const p=def.base*(1+min(2,ready/40))*(1+min(3,fail*.25))*(1+min(2,pity*.2))
  return min(.85,p)
 }
 // ————————————— 启动 / 结算 —————————————
 function awardEggMedal(id,def,isDebug){
  if(isDebug){
   devLog.eggMedals=(devLog.eggMedals||0)+1
   return devLog.eggMedals
  }
  const r=save.found[id]||(save.found[id]={at:Date.now(),car:garage.current.id,
   paint:garage.paint.id,region:region,count:0,reward:false,extra:0,medals:0})
  r.count=(r.count||0)+1
  r.medals=(r.medals||0)+1
  save.total=(save.total||0)+1
  save.eggMedals=(save.eggMedals||0)+1
  save.pity[id]=0
  persist()
  return save.eggMedals
 }
 function start(id,debug){
  const def=DEFS.find(d=>d.id===id)
  if(!def)return false
  if(id==='self'){
   const lap=pickHistory(region)
   if(!lap)return false
   replay.image=garage.historySprite(lap.car,lap.paint)
   if(!replay.image)return false
   replay.lap=lap;replay.progress=progress+60;replay.prev=progress
  }
  st.active=id;st.t=0;st.debug=DEV||!!debug;st.success=false;st.bonus=false;st.passed=false
  st.ghostGap=id==='self'?60:-25;st.ghostSpeed=0;st.chaseSpeed=0;st.lateral=0
  st.whaleBreach=false;st.ufoStage=0;st.last=id;st.eggAwarded=true
  for(const k of IDS)st.ready[k]=0
  const medalCount=awardEggMedal(id,def,st.debug)
  sndW.play(id)
  if(typeof fx!=='undefined'&&fx.sparkle)fx.sparkle()
  if(typeof message==='function'){
   const prefix={aurora:'夜空醒了 · 极光爆发',phantom:'后视镜里有蓝光 · 幽灵车出现',
    whale:'海面有异常波纹 · 深海巨鲸',ufo:'天上有东西在移动 · 神秘飞行物',
    self:'前方是你上次的轨迹'}[id]||def.name
   message(prefix+' · 🏅 彩蛋奖牌 +1（共 '+medalCount+' 枚）',3.2)
  }
  return true
 }
 function resolve(win,extra){
  const id=st.active
  if(!id)return
  const def=DEFS.find(d=>d.id===id)
  // 残余表现：幽灵车分解、另一个自己的金色淡出与那句文案、飞行物升空后的光束残影。
  if(id==='phantom'||id==='self'){
   st.dissolve=1.1;st.dissGap=st.ghostGap;st.dissLat=st.lateral;st.dissWin=!!win
  }
  if(id==='self'&&win)st.praise=3
  if(id==='ufo')st.after=1.8
  st.active=null
  st.cooldown=35+Math.round(Math.random()*25)
  win?sndW.ok():sndW.fail()
  if(!win){st.fail[id]=min(6,st.fail[id]+1);return}
  st.fail[id]=0
  if(st.debug){
   if(!devLog.found[id])devLog.found[id]={at:Date.now(),count:0}
   devLog.found[id].count++;devLog.total++
   if(typeof message==='function')message('[DEV] '+def.name+' 完成 · 未写入正式存档',2.4)
   return
  }
  const r=save.found[id]||(save.found[id]={at:Date.now(),car:garage.current.id,
   paint:garage.paint.id,region:region,count:1,reward:false,extra:0,medals:1})
  const first=!r.reward
  if(extra)r.extra=(r.extra||0)+1
  if(first){
   r.at=Date.now();r.car=garage.current.id;r.paint=garage.paint.id;r.region=region
   grant(id,def);r.reward=true
  }
  persist()
 }
 function grant(id,def){
  const titles={phantom:'午夜追逐者',ufo:'星际探索者',self:'超越自我'}
  if(titles[id]&&save.titles.indexOf(titles[id])<0)save.titles.push(titles[id])
  if(typeof fx!=='undefined'&&fx.sparkle)fx.sparkle()
  if(typeof message==='function')message('首次发现彩蛋 · 🏅 已记入彩蛋奖牌（共 '+save.eggMedals+' 枚）',3.2)
 }
 // ————————————— 每帧 —————————————
 function step(dt,offset){
  if(mode!=='play')return
  st.drive+=dt
  recordStep(offset)
  if(st.cooldown>0)st.cooldown=max(0,st.cooldown-dt)
  if(st.active){advanceActive(dt,offset);return}
  st.tick+=dt
  if(st.tick<1)return
  st.tick=0
  tick()
 }
 function pickGuaranteed(){
  // Safe ambient pool that renders cleanly on every map/region/mode without requiring history or night.
  const pool=[]
  if(hasHistory(region))pool.push('self')
  if(region===1)pool.push('whale','ufo','aurora')
  else if(region===3)pool.push('aurora','ufo')
  else pool.push('ufo','aurora')
  const pick=pool[Math.floor((st.drive+region+((typeof idx==='number'?idx:0)&7)))%pool.length]
  return DEFS.find(d=>d.id===pick)||DEFS[3]
 }
 function tick(){
  // Guarantee at least one easter egg within 60 seconds in every race/mode/map.
  const needGuarantee=!st.sessionSeen&&!st.guaranteed&&st.drive>=35
  let best=null,bestP=0
  for(const def of DEFS){
   const ok=cond(def.id)
   st.ready[def.id]=ok?st.ready[def.id]+1:0
   save.pity[def.id]=ok?min(999,(save.pity[def.id]||0)+1):(save.pity[def.id]||0)
   if(!ok||st.ready[def.id]<def.minReady)continue
   if(def.id===st.last&&st.sessionSeen>0&&Math.random()<.4)continue  // 同一次驾驶尽量不连着来
   const p=chance(def.id,def)
   if(p>bestP){best=def;bestP=p}
  }
  if(needGuarantee){
   const target=best||pickGuaranteed()
   if(start(target.id)){st.sessionSeen++;st.guaranteed=true}
   return
  }
  if(!best||tour.active||convoy.active)return
  // 与耐玩度层互斥：事件或目标链在跑时不再起彩蛋，避免两套提示同时弹。
  if(typeof retain!=='undefined'&&retain.busy)return
  const newcomer=!st.sessionSeen&&st.drive<600
  if(st.cooldown>0&&!(newcomer&&st.drive>18))return
  if(!(newcomer&&st.drive>25)&&Math.random()>bestP)return
  if(start(best.id))st.sessionSeen++
 }
 function advanceActive(dt,offset){
  const id=st.active,def=DEFS.find(d=>d.id===id)
  st.t+=dt
  const v=abs(speed)
  if(id==='aurora'){
   if(st.t>=def.duration)resolve(true)
  }else if(id==='whale'){
   if(!st.whaleBreach&&st.t>=7){st.whaleBreach=true;if(typeof fx!=='undefined'&&fx.sparkle)fx.sparkle()}
   if(st.t>=def.duration)resolve(true)
  }else if(id==='phantom'){
   // 0–8 s 从侧后方接近 → 8–11 s 并排 → 11 s 起以固定速度拉开，靠氮气/走线追回来。
   // 追尾视角看不到"正侧面"：并排阶段让它在右前方 6 m 左右，画面上才是"贴着你跑"。
   if(st.t<8)st.ghostGap=-25+st.t*3.5
   else if(st.t<11)st.ghostGap=3.2+sin((st.t-8)*1.6)*.7
   else{
    if(!st.chaseSpeed){
     // 追逐难度按近期水平的粗估（超车数）微调，不读存档、不改玩家车。
     st.chaseSpeed=clamp(v*(1.03+min(.10,(passed||0)*.008))+3,22,64)
    }
    st.ghostGap+=(st.chaseSpeed-v)*dt/2
    if(st.ghostGap<-.5)st.passed=true
   }
   st.ghostSpeed=v
   if(st.passed)resolve(true)
   else if(st.t>=def.duration)resolve(false)
  }else if(id==='ufo'){
   // 飞行器跟随玩家一段时间；保持速度跟随可进入第二阶段（记录高速跟随次数）。
   st.ufoStage=st.t<8?0:1
   if(st.t>8&&v>26)st.bonus=true
   if(st.t>=def.duration)resolve(true,st.bonus)
  }else if(id==='self'){
   replayStep(dt)
   if(st.passed)resolve(true)
   else if(st.t>=def.duration)resolve(false)
  }
 }
 function replayStep(dt){
  const lap=replay.lap
  if(!lap)return
  const rows=lap.rows,count=rows.length/5
  const x=replay.progress%N
  let lo=0,hi=count
  while(lo+1<hi){const mid=(lo+hi)>>1;if(rows[mid*5]<=x)lo=mid;else hi=mid}
  const i=lo*5,j=hi===count?0:hi*5
  const f=clamp((x-rows[i])/max(1,(j?rows[j]:N)-rows[i]),0,1)
  st.ghostSpeed=(rows[i+2]+(rows[j+2]-rows[i+2])*f)/3.6
  st.lateral=(rows[i+1]+(rows[j+1]-rows[i+1])*f)/100
  const move=progress-replay.prev
  replay.prev=progress
  replay.progress+=st.ghostSpeed*dt/2
  st.ghostGap+=st.ghostSpeed*dt/2-(move<-N/2?move+N:move)
  if(st.ghostGap<0)st.passed=true
 }
 // ————————————— 环境色（合成层，逐帧只改两个值）—————————————
 function gradeTint(a){
  const id=st.active
  let want=0
  if(id==='aurora')want=.9*a
  else if(id==='ufo')want=.7*a
  const el=gradeTint.el||(gradeTint.el=document.getElementById('wonderTint'))
  if(!el)return
  if(abs(want-st.tint)>.02){st.tint=want;el.style.opacity=want.toFixed(3)}
  const on=id==='aurora'?1:id==='ufo'?2:0
  if(on!==st.tintOn){
   st.tintOn=on
   document.body.classList.toggle('wt-aurora',on===1)
   document.body.classList.toggle('wt-ufo',on===2)
  }
  if(on===2){
   // 冷色光晕跟着飞行物在天空里移动
   const x=50+sin(st.t*.22)*26,y=17+sin(st.t*.33)*3
   if(abs(x-st.wtX)>.3){st.wtX=x;el.style.setProperty('--wt-x',x.toFixed(1)+'%')}
   if(abs(y-st.wtY)>.3){st.wtY=y;el.style.setProperty('--wt-y',y.toFixed(1)+'%')}
  }
 }
 // ————————————— 绘制（世界层，两个渲染器共用同一套投影选择）—————————————
 const _p={x:0,y:0,s:0,ok:false}
 function project(sample,lane,height,cam,w,h){
  const d=cam.dir,n=hypot(d[0],d[2]),rightX=d[2]/n,rightZ=-d[0]/n
  const focal=h*.5*cam.scale*(1-.025*clamp(abs(speed)/55,0,1)-.025*force)
  const si=Math.floor(sample),f=sample-si,q=at(si),next=at(si+1),r=road(si)
  const u=q[0]+(next[0]-q[0])*f+lane*r[1]-cam.eye[0]
  const v=q[1]+(next[1]-q[1])*f+height-cam.eye[1]
  const z=q[2]+(next[2]-q[2])*f-lane*r[0]-cam.eye[2]
  const depth=u*d[0]+v*d[1]+z*d[2]
  if(depth<2.5){_p.ok=false;return _p}
  const s=focal/depth
  _p.x=w*.5+s*(u*rightX+z*rightZ)
  _p.y=h*.5-s*(v*n-d[1]*(u*d[0]+z*d[2])/n)
  _p.s=s;_p.ok=true
  return _p
 }
 const _c={x:0,y:0,s:0,ok:false}
 function place(gap,lane,height,cam,w,h){
  if(!isFinite(gap)){_p.ok=false;_c.ok=false;return full?{x:0,y:0,s:0,ok:false}:{x:0,y:0,s:0,ok:false}}
  if(full&&typeof rendererFn==='function')return project(idx+gap,lane,height,cam,w,h)
  // 轻量与 drawMarkers 的 lite 分支同一套近似
  const zoom=(view===2?.88:1)*min(h,w*.83)*(1-.081*force)
  const back=view===2?10:view===1?0:7.6
  const [a,b]=road(idx),p=at(idx),dx=X-p[0],dz=Z-p[2]
  const bias=clamp(angle(heading+look*.6-atan2(a,b)),-.6,.6)*.64
  const i=Math.floor(gap),f=gap-i,q=at(idx+i),next=at(idx+i+1)
  const z=gap*2-dx*a-dz*b+back
  if(z<3){_c.ok=false;return _c}
  const s=zoom/z
  _c.x=w*.5+s*((q[0]+f*(next[0]-q[0])-X)*b-(q[2]+f*(next[2]-q[2])-Z)*a-bias*(z-back)+lane)
  _c.y=h*(w>h?.421:.479)+s*((view===2?4.3:view===1?1.13:2.5)-height-q[1]-f*(next[1]-q[1])+p[1])
  _c.s=s;_c.ok=true
  return _c
 }
 function envelope(def){
  const t=st.t,d=def.duration
  return clamp(min(min(1,t/2.2),min(1,(d-t)/max(1,d*.22))),0,1)
 }
 function drawWorld(ctx,cam,w,h){
  if(!st.active){
   gradeTint(0)
   drawResidual(ctx,cam,w,h)
   return
  }
  const def=DEFS.find(d=>d.id===st.active),a=envelope(def)
  gradeTint(a)
  if(st.dissolve>0)drawResidual(ctx,cam,w,h)
  if(a<=0)return
  const id=st.active
  // 3D 渲染器下天/海/光由 wonders3d 的 GL 通道画；轻量渲染器（或 GL 初始化失败）用下面的画布版本。
  const sky3d=full&&typeof wonders3d!=='undefined'&&wonders3d.prepare()
  if(id==='aurora')drawAurora(ctx,w,h,a)
  else if(id==='whale'){if(!sky3d)drawWhale(ctx,w,h,a)}
  else if(id==='ufo'){if(!sky3d)drawUfo(ctx,w,h,a)}
  else if(id==='phantom'){if(typeof drawPhantom==='function')drawPhantom(ctx,cam,w,h,a);else drawUfo(ctx,w,h,a)}
  else if(id==='self')drawSelf(ctx,cam,w,h,a)
 }
 function drawAurora(ctx,w,h,a){
  const t=st.t
  ctx.save()
  // 星空：确定性伪随机，不开数组；触屏设备数量减半
  const stars=(typeof touch!=='undefined'&&touch)?45:90
  for(let i=0;i<stars;i++){
   const sx=((i*97)%1000)/1000*w,sy=((i*61)%430)/1000*h
   const tw=.35+.65*abs(sin(t*1.3+i))
   ctx.fillStyle='rgba(226,244,255,'+(.30*a*tw).toFixed(3)+')'
   ctx.fillRect(sx,sy,1.3,1.3)
  }
  // 流星：两颗，错开周期
  for(let k=0;k<2;k++){
   const q=((t*.5+k*.47)%1)
   if(q>.22)continue
   const mx=w*(.2+k*.42)+q*w*.5,my=h*(.10+k*.05)+q*h*.16
   const len=40+q*120
   ctx.strokeStyle='rgba(220,240,255,'+((1-q/.22)*.55*a).toFixed(3)+')'
   ctx.lineWidth=1.6
   ctx.beginPath();ctx.moveTo(mx,my);ctx.lineTo(mx-len*.7,my-len*.42);ctx.stroke()
  }
  // Continuous, feathered curtains on a small cached surface.
  const sheet=drawAurora.sheet ||= document.createElement('canvas')
  if(!sheet.width || sheet.width!==320){sheet.width=320;sheet.height=100}
  const g=sheet.getContext('2d')
  const tick=Math.floor(t*20)
  if(drawAurora.sheetTick!==tick){
   drawAurora.sheetTick=tick
   g.clearRect(0,0,320,100)
   for(const [k,color] of ['96,255,177','58,222,252','170,125,255'].entries()){
    for(let i=0;i<320;i++){
     const u=i/160-1,phase=u*5+t*.38+k*.87
     const y=54+k*9+13*sin(phase)+5*sin(phase*2.3-t*.6)
     const grad=g.createLinearGradient(0,y-56,0,y+13)
     grad.addColorStop(0,'rgba('+color+',0)')
     grad.addColorStop(.74,'rgba('+color+',.64)')
     grad.addColorStop(.82,'rgba('+color+',1)')
     grad.addColorStop(1,'rgba('+color+',0)')
     g.fillStyle=grad
     g.globalAlpha=(1-u*u)**2*(.34+.08*sin(phase*4)+.045*sin(i*.69+t))
     g.fillRect(i,0,1,100)
    }
   }
  }
  ctx.globalAlpha=a
  ctx.drawImage(sheet,0,0,w,h*.43)
  ctx.restore()
 }
 function drawWhale(ctx,w,h,a){
  const t=st.t
  // 与 3D 同一条弧线：1.6 s 起 12.4 s 完成一次跃出；中段转体（侧身时剪影变窄）
  const A0=clamp((t-1.6)/12.4,0,1)
  const lift=A0<=0?0:sin(A0*PI)
  const roll=sin(A0*PI*1.7)*.95
  const squash=abs(cos(roll))*.75+.25
  const water=h*.445,x=w*(.267+.046*A0),y=water+h*(.074-lift*.119)
  const S=Math.min(w*.085,h*.147)
  const HB=-S*.34*squash      // 弓背隆起
  ctx.save()
  ctx.save()
  ctx.beginPath();ctx.rect(0,0,w,water);ctx.clip()
  ctx.translate(x,y);ctx.rotate(-.38*cos(A0*PI));ctx.translate(-x,-y)
  ctx.globalAlpha=a*clamp(lift*5,0,1)
  const skin=ctx.createLinearGradient(0,y+HB,0,y+S*.27)
  for(const [v,c] of [[0,'#bb9181'],[.08,'#475165'],[.48,'#132036'],[.78,'#253748'],[1,'#94a9ab']])skin.addColorStop(v,c)
  ctx.fillStyle=skin
  // 身体：弓背 + 吻端 + 腹线（二次曲线拼出鲸的轮廓）
  ctx.beginPath()
  ctx.moveTo(x-S*1.30,y)
  ctx.quadraticCurveTo(x-S*1.10,y+HB*.55,x-S*.60,y+HB)
  ctx.quadraticCurveTo(x-S*.05,y+HB*1.18,x+S*.55,y+HB*.72)
  ctx.quadraticCurveTo(x+S*1.32,y+HB*.62,x+S*1.28,y-HB*.06)
  ctx.quadraticCurveTo(x+S*1.24,y+S*.21,x+S*.40,y+S*.26)
  ctx.quadraticCurveTo(x-S*.55,y+S*.30,x-S*1.30,y)
  ctx.closePath();ctx.fill()
  ctx.strokeStyle='rgba(192,214,220,.42)'
  ctx.lineWidth=S*.01
  for(let j=0;j<5;j++){
   ctx.beginPath();ctx.moveTo(x+S*.18,y+S*(.105+j*.03))
   ctx.quadraticCurveTo(x+S*.85,y+S*(.14+j*.018),x+S*1.14,y+S*.05);ctx.stroke()
  }
  ctx.fillStyle='#19283b'
  // 胸鳍：从体侧向外下方伸出
  ctx.beginPath()
  ctx.moveTo(x+S*.38,y+S*.06)
  ctx.quadraticCurveTo(x+S*.92,y+S*.30,x+S*.78,y+S*.56)
  ctx.quadraticCurveTo(x+S*.40,y+S*.34,x+S*.16,y+S*.16)
  ctx.closePath();ctx.fill()
  // 水平尾鳍：左右两片摊开（俯视角度，靠压缩表现水平）
  ctx.beginPath()
  ctx.moveTo(x-S*1.26,y)
  ctx.quadraticCurveTo(x-S*1.62,y+HB*.30,x-S*1.78,y+HB*.06)
  ctx.quadraticCurveTo(x-S*1.52,y+S*.02,x-S*1.26,y+S*.02)
  ctx.closePath();ctx.fill()
  ctx.beginPath()
  ctx.moveTo(x-S*1.26,y+S*.02)
  ctx.quadraticCurveTo(x-S*1.58,y+S*.20,x-S*1.60,y+S*.30)
  ctx.quadraticCurveTo(x-S*1.40,y+S*.16,x-S*1.26,y+S*.06)
  ctx.closePath();ctx.fill()
  ctx.restore()
  // 落水：扩散水纹 + 水雾
  const rip=clamp((A0-.55)/.45,0,1)
  if(rip>0){
   ctx.strokeStyle='rgba(180,214,232,'+(.42*(1-rip)*a).toFixed(3)+')'
   ctx.lineWidth=2
   for(let k=0;k<3;k++){
    const rr=S*(.55+rip*(.76+k*.19))
    ctx.beginPath();ctx.ellipse(x,water,rr,rr*.056,0,0,PI*2);ctx.stroke()
   }
   ctx.fillStyle='rgba(226,240,248,'+(.16*(1-rip)*a).toFixed(3)+')'
   ctx.beginPath();ctx.ellipse(x,water,S*(.5+rip*.9),S*(.14+rip*.26),0,0,PI*2);ctx.fill()
  }
  ctx.restore()
 }
 function drawUfo(ctx,w,h,a){
  const t=st.t
  const x=w*(.5+sin(t*.22)*.26),y=h*(.17+sin(t*.33)*.03)
  const r=clamp(min(w,h)*(.012+.006*sin(t*2.1)),4,22)
  ctx.save()
  ctx.fillStyle='rgba(186,242,255,'+(.9*a).toFixed(3)+')'
  ctx.beginPath();ctx.arc(x,y,r,0,PI*2);ctx.fill()
  ctx.strokeStyle='rgba(120,200,255,'+(.5*a).toFixed(3)+')'
  ctx.lineWidth=2
  ctx.beginPath();ctx.arc(x,y,r*3.2,0,PI*2);ctx.stroke()
  // 第二阶段：向下的光束
  if(st.bonus&&st.ufoStage){
   const g=ctx.createLinearGradient(x,y,x,h*.52)
   g.addColorStop(0,'rgba(150,230,255,'+(.30*a).toFixed(3)+')')
   g.addColorStop(1,'rgba(90,170,255,0)')
   ctx.fillStyle=g
   ctx.beginPath()
   ctx.moveTo(x-r*1.4,y);ctx.lineTo(x+r*1.4,y)
   ctx.lineTo(x+r*7,h*.52);ctx.lineTo(x-r*7,h*.52)
   ctx.closePath();ctx.fill()
  }
  ctx.restore()
 }
 function drawSelf(ctx,cam,w,h,a){
  const p=place(st.ghostGap,st.lateral,0,cam,w,h)
  if(!p.ok||p.s<.6)return
  const s=p.s,sprite=replay.image
  ctx.save()
  ctx.globalAlpha=.82*a
  if(sprite)ctx.drawImage(sprite,p.x-s*1.2,p.y-s*1.24,s*2.4,s*1.35)
  else{ctx.fillStyle='#ffd98a';ctx.fillRect(p.x-s,p.y-s*.5,s*2,s)}
  ctx.restore()
 }
 // ————————————— 音效（复用引擎的 AudioContext；引擎音效关掉就静音）—————————————
 const sndW=(()=>{
  const ctx=()=>{try{return (typeof ac!=='undefined'&&ac&&sound)?ac:null}catch(e){return null}}
  function env(g,t0,a,d,peak){
   const c=ctx();if(!c)return
   g.gain.setValueAtTime(.0001,c.currentTime+t0)
   g.gain.exponentialRampToValueAtTime(max(.0002,peak),c.currentTime+t0+a)
   g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+t0+a+d)
  }
  function tone(freq,dur,type,peak,glide,delay){
   const c=ctx();if(!c)return false
   const o=c.createOscillator(),g=c.createGain()
   o.type=type||'sine';o.frequency.setValueAtTime(freq,c.currentTime+(delay||0))
   if(glide)o.frequency.exponentialRampToValueAtTime(max(20,glide),c.currentTime+(delay||0)+dur)
   env(g,delay||0,.02,dur,peak||.08)
   o.connect(g);g.connect(c.destination)
   o.start(c.currentTime+(delay||0));o.stop(c.currentTime+(delay||0)+dur+.05)
   return true
  }
  function noise(dur,gain,type,freq){
   const c=ctx();if(!c)return false
   const n=max(1,Math.floor(c.sampleRate*dur)),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0)
   for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)
   const s=c.createBufferSource();s.buffer=b
   const f=c.createBiquadFilter();f.type=type||'bandpass';f.frequency.value=freq||1200;f.Q.value=1.4
   const g=c.createGain();g.gain.value=gain||.05
   s.connect(f);f.connect(g);g.connect(c.destination);s.start()
   return true
  }
  function play(id){
   if(!ctx())return false
   if(id==='aurora'){tone(220,3.4,'sine',.05,0,0);tone(330,3.2,'sine',.04,0,.3);tone(495,2.8,'triangle',.025,0,.6)}
   else if(id==='whale'){tone(64,3.6,'sine',.10,34,0);noise(.5,.035,'lowpass',420)}
   else if(id==='phantom'){noise(.45,.05,'bandpass',900);tone(120,.5,'sawtooth',.05,240,.05)}
   else if(id==='ufo'){noise(.3,.045,'bandpass',2600);tone(1180,.12,'square',.035,0,.05);tone(1560,.12,'square',.03,0,.22)}
   else if(id==='self'){tone(880,.7,'triangle',.06,0,0);tone(1320,.9,'sine',.04,0,.06)}
   return true
  }
  function ok(){return tone(660,.14,'triangle',.06,0,0)&&tone(990,.22,'triangle',.05,0,.12)}
  function fail(){return tone(420,.28,'sine',.05,240,0)}
  return {play,ok,fail,get ready(){return !!ctx()}}
 })()
 // ————————————— 图鉴 —————————————
 function fmtDate(ms){
  const d=new Date(ms||0)
  const p=n=>String(n).padStart(2,'0')
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())
 }
 function regionName(id){return (typeof regions!=='undefined'&&regions[id])?regions[id].name:'—'}
 function paintName(id){
  try{const c=garage.colors.find(x=>x.id===id);return c?c.name:id}catch(e){return id||'—'}
 }
 function carName(id){
  try{const v=garage.vehicles.find(x=>x.id===id);return v?v.name:id}catch(e){return id||'—'}
 }
 function openBook(){
  const dlg=$('wondersBook'),grid=$('wbGrid')
  if(!dlg||!grid)return false
  grid.textContent=''
  let found=0
  for(const d of DEFS){
   const rec=save.found[d.id],on=!!rec
   if(on)found++
   const card=document.createElement('div')
   card.className='wb-card'+(on?' on':'')
   const art=document.createElement('div')
   art.className='wb-art'
   art.textContent=on?d.name.slice(0,1):'?'
   const body=document.createElement('div')
   body.className='wb-body'
   const name=document.createElement('div')
   name.className='wb-name'
   const title=document.createElement('span')
   title.textContent=on?d.name:'？？？'
   const rar=document.createElement('em')
   rar.textContent=on?d.rarity:'未发现'
   name.append(title,rar)
   const clue=document.createElement('div')
   clue.className='wb-clue'
   clue.textContent='「'+d.clue+'」'
   const meta=document.createElement('div')
   meta.className='wb-meta'
   if(on){
    const extra=rec.extra?(' · 高速跟随 '+rec.extra+' 次'):''
    meta.textContent='首次 '+fmtDate(rec.at)+' · '+regionName(rec.region)+' · '+carName(rec.car)
     +' · '+paintName(rec.paint)+' · 遇见 '+rec.count+' 次'+(rec.reward?' · 已解锁'+d.reward:'')+extra
   }else{
    meta.textContent='线索：'+(d.hint||'四处走走')
   }
   body.append(name,clue,meta)
   card.append(art,body)
   grid.append(card)
  }
  const titles=save.titles.length?save.titles.join('、'):'暂无'
  $('wbFoot').textContent='彩蛋奖牌 '+(save.eggMedals||0)+' 枚 · 已发现 '+found+'/'+DEFS.length+' · 累计遇见 '+save.total+' 次 · 称号：'+titles
   +'　｜　每局 60 秒内必触发一次彩蛋，每次触发获得 1 枚彩蛋奖牌。'
  if(typeof mode!=='undefined'&&mode==='play'){try{show('pause')}catch(e){}}
  if(dlg.showModal&&!dlg.open)dlg.showModal()
  return true
 }
 function initBook(){
  const btn=$('wondersBookBtn')
  if(!btn)return false
  btn.disabled=false
  btn.onclick=()=>{openBook()}
  const close=$('wbClose')
  if(close)close.onclick=()=>{const d=$('wondersBook');if(d&&d.open)d.close();dirty=true}
  return true
 }
 // ————————————— 开发调试入口（仅 dev）—————————————
 // 面板只在 ?dev=1 或 localStorage.cjDev===\'1\' 时创建；正式包里根本不会有这个 DOM。
 let devPanel=null
 function buildDevPanel(){
  if(!DEV||devPanel||!document.body)return
  const box=document.createElement('div')
  box.id='wondersDev'
  box.style.cssText='position:fixed;left:8px;bottom:8px;z-index:40;display:flex;gap:4px;flex-wrap:wrap;align-items:center;max-width:min(560px,92vw);padding:6px 8px;border-radius:10px;background:#04121ce0;border:1px solid #6ee7ff55;font:600 11px system-ui;color:#bfe9ff'
  for(const d of DEFS){
   const b=document.createElement('button')
   b.type='button';b.textContent=d.name
   b.title='调试触发：'+d.name+'（不写入正式存档）'
   b.style.cssText='height:24px;padding:0 8px;border-radius:6px;border:1px solid #ffffff33;background:#0c2233;color:#dff6ff;font:600 11px system-ui;cursor:pointer'
   b.onclick=()=>{start(d.id,true)}
   box.append(b)
  }
  const tip=document.createElement('span')
  tip.style.cssText='opacity:.7'
  tip.textContent='DEV · 调试触发不计入档案'
  box.append(tip)
  document.body.append(box)
  devPanel=box
 }
 if(DEV)buildDevPanel()
 // ————————————— 残余表现 —————————————
 let residualClock=0
 function drawResidual(ctx,cam,w,h){
  // 用真实时间衰减，别跟着帧率跑偏
  const now=performance.now()*.001
  const dt=residualClock?min(.1,now-residualClock):1/60
  residualClock=now
  if(st.dissolve>0){
   st.dissolve=max(0,st.dissolve-dt)
   const p=place(st.dissGap,st.dissLat,0,cam,w,h)
   if(p.ok&&p.s>.5){
    const s=p.s,t=1-st.dissolve/1.1
    for(let i=0;i<14;i++){
     const ang=i*.45+t*3.2,rad=s*(.2+t*2.4)
     const x=p.x+cos(ang)*rad,y=p.y-s*.35+sin(ang)*rad*.6-t*t*s*1.2
     const sz=max(1,s*(.06+.05*(1-t)))
     ctx.globalAlpha=(1-t)*.85
     ctx.fillStyle=st.dissWin?(st.praise>0?'#ffd98a':'#8fe0ff'):'#9fb6c6'
     ctx.fillRect(x,y,sz,sz)
    }
    ctx.globalAlpha=1
   }
  }
  if(st.praise>0){
   st.praise=max(0,st.praise-dt)
   const fade=min(1,st.praise/.9)
   ctx.save()
   ctx.globalAlpha=.92*fade
   ctx.textAlign='center'
   ctx.font='bold '+clamp(min(w,h)*.030,16,30)+'px system-ui,"PingFang SC","Microsoft YaHei",sans-serif'
   ctx.fillStyle='rgba(6,18,26,.55)'
   ctx.fillText('你超越了昨天的自己。',w*.5,h*.60+1.5)
   ctx.fillStyle='#ffe9b8'
   ctx.fillText('你超越了昨天的自己。',w*.5,h*.60)
   ctx.restore()
  }
  if(st.after>0){
   st.after=max(0,st.after-dt)
   const t=1-st.after/1.8
   const x=w*(.5+sin(st.t*.22)*.26),y=h*(.17+sin(st.t*.33)*.03)
   ctx.save()
   ctx.globalAlpha=(1-t)*.5
   ctx.strokeStyle='#bfe9ff';ctx.lineWidth=2
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-h*.16*(0.3+t));ctx.stroke()
   ctx.globalAlpha=(1-t)*.22
   ctx.fillStyle='#9fd8ff'
   ctx.beginPath();ctx.ellipse(x,y,6+t*26,2+t*10,0,0,PI*2);ctx.fill()
   ctx.restore()
  }
 }
 // ————————————— 对外 —————————————
 return {
  DEFS,step,drawWorld,
  onLap(t){const ok=commitLap(t);recordReset();return ok},
  onReset(){recordReset();gradeTint(0);st.dissolve=st.praise=st.after=0;st.drive=0;st.sessionSeen=0;st.guaranteed=false;st.cooldown=0;st.tick=0;for(const k of IDS)st.ready[k]=0;if(st.active){st.active=null}},
  setMode(m){},
  get replaying(){return st.active==="self"},get running(){return !!st.active},get time(){return st.t},
  get eggMedals(){return (DEV||st.debug)?(devLog.eggMedals||0):(save.eggMedals||0)},
  get active(){return st.active?{id:st.active,t:st.t,debug:st.debug,success:st.success,
   bonus:st.bonus,stage:st.ufoStage,gap:st.ghostGap,lateral:st.lateral,
   ghostSpeed:st.ghostSpeed,replay:+replay.progress.toFixed(1)}:null},
  get cooldown(){return st.cooldown},
  get dev(){return DEV},
  openBook,initBook,get bookOpen(){const d=$('wondersBook');return !!(d&&d.open)},
  get sound(){return sndW.ready},
  get devPanel(){return !!devPanel},
  get gap(){return st.ghostGap},
  list(){return DEFS.map(d=>({id:d.id,name:d.name,clue:d.clue,rarity:d.rarity,reward:d.reward,
   region:d.region,found:!!save.found[d.id],record:save.found[d.id]||null,
   count:(save.found[d.id]||{}).count||0,medals:(save.found[d.id]||{}).medals||(save.found[d.id]||{}).count||0,available:d.id==='self'?hasHistory(region):true}))},
  found(id){return !!save.found[id]},
  entry(id){return save.found[id]||null},
  titles(){return save.titles.slice()},
  hasHistory(id){return hasHistory(id===undefined?region:id)},
  ...(DEV?{debugTrigger(id){return start(id,true)},
  debugPass(){if(!st.active)return false;st.ghostGap=-1;return true},
  debugPlace(gap){const cam=camera(1);const p=place(gap,2.2,0,cam,innerWidth,innerHeight)
   return {ok:p.ok,x:Math.round(p.x),y:Math.round(p.y),s:+p.s.toFixed(2),full:full,idx:idx,gap:gap,
    eye:cam.eye.map(v=>+v.toFixed(1)),dir:cam.dir.map(v=>+v.toFixed(2)),scale:+cam.scale.toFixed(2)}},
  // 残余表现（分解粒子 / 那句文案 / 升空残影）的剩余秒数，给测试读
  get residual(){return {dissolve:+st.dissolve.toFixed(2),praise:+st.praise.toFixed(2),after:+st.after.toFixed(2),tint:+st.tint.toFixed(2)}},
  debugState(){return {active:st.active,t:Math.round(st.t*10)/10,gap:Math.round(st.ghostGap*10)/10,
   cooldown:Math.round(st.cooldown),drive:Math.round(st.drive*10)/10,sessionSeen:st.sessionSeen,guaranteed:st.guaranteed,
   log:JSON.parse(JSON.stringify(devLog)),
   ready:Object.assign({},st.ready),cond:IDS.map(i=>[i,cond(i)]),
   history:IDS.map(i=>[i,hasHistory(i)]),save:JSON.parse(JSON.stringify(save))}},
  debugReset(){devLog={found:{},total:0,eggMedals:0};st.active=null;st.cooldown=0;st.sessionSeen=0;st.drive=0;st.guaranteed=false;st.tick=0
   for(const k of IDS){st.ready[k]=0;st.fail[k]=0}
   laps={}},
  debugFakeLap(){   // 仅内存：造一圈假历史给测试用，不落盘
   const rows=[]
   for(let s=0;s<N;s+=SELF_STRIDE)rows.push(s,0,Math.round(20*3.6),0,0)
   laps[String(region)]=[{t:120,car:garage.current.id,paint:garage.paint.id,rows}]
   return true
  },
  }:{}),
  get stats(){return {total:save.total,eggMedals:save.eggMedals||0,titles:save.titles.slice(),found:Object.keys(save.found),
   pity:Object.assign({},save.pity)}}
 }
})()
