// 路面/环境特效层（v20261223-qualityfx）
// 设计红线：
//  · 所有粒子都在启动时一次性建好固定池，运行期只改字段，不新建对象、不 new 数组。
//  · 主题（地图/赛段）判断节流 0.6 s，不在每帧做字符串比较。
//  · 所有绘制都在 HUD 画布的“世界带”里裁剪，不压 HUD、不压玩家车。
//  · 对外入口全部 try/catch 包裹由调用方处理，单帧异常不会中断主循环。
//  · 音效全部 WebAudio 实时合成，不加载任何外部音频文件。
const roadfx=(()=>{
 const mobile=navigator.maxTouchPoints>0
 const SPRAY=['#ff3fa4','#29b8ff','#9b59ff','#ff8c24']
 const rnd=(a,b)=>a+Math.random()*(b-a)

 // ---------- 固定池 ----------
 // 彩色喷雾用四张柔边光斑贴图（一次生成，之后只 drawImage），避免实心圆看起来像气球
 const spraySprite=SPRAY.map(c=>{
  const el=document.createElement('canvas');el.width=el.height=128
  const g=el.getContext('2d'),r=g.createRadialGradient(64,64,2,64,64,64)
  r.addColorStop(0,c+'f2');r.addColorStop(.32,c+'ad');r.addColorStop(.68,c+'42');r.addColorStop(1,c+'00')
  g.fillStyle=r;g.fillRect(0,0,128,128)
  return el
 })
 const ground=Array.from({length:mobile?70:128},()=>({on:false,kind:0,d:0,lat:0,h:0,size:1,rot:0,vr:0,vy:0,drift:0,age:0,max:1,settle:0,sway:0}))
 const puffs=Array.from({length:mobile?56:104},()=>({on:false,d:0,lat:0,h:0,vy:0,vlat:0,size:1,life:0,max:1,col:0,kind:0,rot:0}))
 const marks=Array.from({length:mobile?48:88},()=>({on:false,d:0,lat:0,w:0,age:0,max:1,side:0}))
 const flows=Array.from({length:36},()=>({on:false,d:0,lane:0,off:0,size:1,age:0,max:1}))
 let gh=0,ph=0,mh=0
 let qScale=1,qTier=1
 let theme='leaves',themeT=0,themeMap=''
 let prevOrbit=false,wasSliding=0,slipPeak=0,lastRacePhase=''
 let distAcc=0,lastSign=0
 let sfxCount=0,sfxLast=0,sfxCalls=0
 const stats={sign:0,start:0,checkpoint:0,finish:0,grip:0,burst:0}

 // ---------- 画质 ----------
 function setQuality(idx){
  const t=Math.max(0,Math.min(3,idx|0))
  qTier=t
  qScale=[.5,.8,1,1.15][t]            // 流畅减半，其余递增
  // 立即裁掉超出新上限的粒子，避免降档后仍按高画质渲染
  const gMax=Math.round(ground.length*Math.min(1,qScale))
  const pMax=Math.round(puffs.length*Math.min(1,qScale))
  for(let i=gMax;i<ground.length;i++)ground[i].on=false
  for(let i=pMax;i<puffs.length;i++)puffs[i].on=false
 }

 // ---------- 主题（节流） ----------
 function pickTheme(){
  if(MAP.id==='fuji')return 'sakura'
  if(MAP.id==='xueling')return 'snow'
  if(MAP.id==='jiuzhou'){
   const kind=sectionAt(idx/N).kind      // 赛段用 kind 判定：tunnel / river / oldtown / city …
   if(kind==='tunnel')return 'none'      // 海底观景隧道：不飘落任何地面物品
   if(kind==='river'||kind==='oldtown')return 'water'
   return 'leaves'
  }
  if(region===3)return 'snow'
  if(region===1)return 'mist'
  return 'leaves'
 }
 function themeColor(kind){
  switch(kind){
   case 0:return region===1?'#f0a24b':'#e0631f'   // 秋叶
   case 1:return '#eaf6ff'                        // 雪
   case 2:return '#ffc0d8'                        // 樱花
   case 3:return '#bfe9ff'                        // 水雾
   default:return '#cfd9e2'
  }
 }

 // ---------- 音效（WebAudio 实时合成） ----------
 let ac=null,noiseBuf=null,master=null,audioBroken=false
 function audio(){
  if(audioBroken)return null
  if(ac)return ac
  try{
   ac=(typeof radio!=='undefined'&&radio.context)?radio.context():(new (window.AudioContext||window.webkitAudioContext)())
   if(!ac)return null
   if(ac.state==='suspended')ac.resume().catch(()=>{})
   master=ac.createGain();master.gain.value=.5;master.connect(ac.destination)
   const n=Math.max(1,Math.round(ac.sampleRate*.7))
   noiseBuf=ac.createBuffer(1,n,ac.sampleRate)
   const d=noiseBuf.getChannelData(0)
   for(let i=0;i<n;i++)d[i]=Math.random()*2-1
  }catch(e){audioBroken=true;return null}
  return ac
 }
 function noise(c,t0,dur,gain,type,f0,f1,q){
  const src=c.createBufferSource();src.buffer=noiseBuf
  const f=c.createBiquadFilter();f.type=type||'bandpass';f.Q.value=q||1.1
  const g=c.createGain()
  src.connect(f);f.connect(g);g.connect(master)
  f.frequency.setValueAtTime(f0,t0)
  if(f1&&f1!==f0)f.frequency.exponentialRampToValueAtTime(Math.max(40,f1),t0+dur)
  g.gain.setValueAtTime(.0001,t0)
  g.gain.exponentialRampToValueAtTime(Math.max(.0002,gain),t0+Math.min(.05,dur*.25))
  g.gain.exponentialRampToValueAtTime(.0001,t0+dur)
  src.start(t0);src.stop(t0+dur+.02)
 }
 function tone(c,t0,dur,freq,gain,type,slide){
  const o=c.createOscillator(),g=c.createGain()
  o.type=type||'triangle';o.frequency.setValueAtTime(freq,t0)
  if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(40,freq*(slide||1)),t0+dur)
  o.connect(g);g.connect(master)
  g.gain.setValueAtTime(.0001,t0)
  g.gain.exponentialRampToValueAtTime(Math.max(.0002,gain),t0+.02)
  g.gain.exponentialRampToValueAtTime(.0001,t0+dur)
  o.start(t0);o.stop(t0+dur+.02)
 }
 // kind: start | sign | checkpoint | finish | grip
 function sfx(kind){
  sfxCalls++
  if(kind==='checkpoint'||kind==='finish'||kind==='grip')stats[kind]++
  if(document.hidden||audioBroken)return false
  const c=audio();if(!c)return false
  const now=performance.now()
  if(kind==='sign'&&now-sfxLast<260)return false      // 路标音效节流，避免刷屏
  if(kind==='grip'&&now-sfxLast<180)return false
  sfxLast=now;sfxCount++
  try{
   const t=c.currentTime+.01
   if(kind==='finish'){
    noise(c,t,1.35,.30,'bandpass',420,5200,1.0)
    noise(c,t+.06,1.1,.18,'highpass',2200,6400,.8)
    const chord=[523.25,659.25,783.99,1046.5]
    for(let i=0;i<chord.length;i++)tone(c,t+i*.045,.9,chord[i],.10,'triangle',1)
    tone(c,t,.55,110,.16,'sine',.55)
   }else if(kind==='checkpoint'){
    noise(c,t,.55,.19,'bandpass',700,4200,1.2)
    tone(c,t,.28,784,.07,'triangle',1.5)
    tone(c,t+.05,.24,1046,.05,'sine',1.2)
   }else if(kind==='start'){
    noise(c,t,.75,.20,'bandpass',300,3800,1.1)
    tone(c,t,.5,220,.08,'sawtooth',2.2)
   }else if(kind==='sign'){
    noise(c,t,.24,.075,'bandpass',1200,3000,1.6)
   }else if(kind==='grip'){
    // 抓地恢复：低频“噗”一下 + 短促上扬，表示轮胎重新咬地
    noise(c,t,.18,.10,'lowpass',520,180,.9)
    tone(c,t,.16,180,.05,'square',1.35)
   }
  }catch(e){audioBroken=true}
  return true
 }

 // ---------- 生成 ----------
 function spawnGround(kind,d,lat,h,size){
  const p=ground[gh];gh=(gh+1)%ground.length
  p.on=true;p.kind=kind;p.d=d;p.lat=lat;p.h=h;p.size=size
  p.rot=rnd(0,PI*2);p.vr=rnd(-1.6,1.6)
  p.vy=kind===1?-(1.1+rnd(0,.9)):kind===2?-(.5+rnd(0,.5)):-(.7+rnd(0,.9))
  p.drift=rnd(-2.2,2.2)
  p.age=0;p.settle=0
  p.max=kind===3?rnd(2.4,4.2):kind===1?rnd(4.5,7.5):rnd(3.2,6.0)
  p.sway=rnd(0,PI*2)
 }
 function spawnPuff(kind,d,lat,h,col,size,life){
  const p=puffs[ph];ph=(ph+1)%puffs.length
  p.on=true;p.kind=kind;p.d=d;p.lat=lat;p.h=h;p.size=size||1
  p.vlat=rnd(-1.4,1.4);p.vy=kind===2?rnd(1.4,3.2):rnd(.2,1.2)
  p.life=0;p.max=life||rnd(.7,1.4);p.col=col|0;p.rot=rnd(0,PI*2)
 }
 function spawnBurst(kind,strength){
  // 两侧对称喷随机颜色烟雾：起点/检查点/终点/路标共用
  if(stats[kind]!==undefined)stats[kind]++
  stats.burst++
  const base=kind==='finish'?7:kind==='checkpoint'?5:kind==='start'?4:2.5
  const n=Math.max(2,Math.round(base*qScale*(strength||1)))
  for(let i=0;i<n;i++){
   const side=i%2?1:-1
   spawnPuff(1,
    rnd(6,kind==='finish'?42:34),          // 前方 6–42 m
    side*rnd(5.4,9.2),
    rnd(.2,1.6),
    i%4,
    kind==='finish'?rnd(1.3,2.4):rnd(.8,1.6),
    (kind==='finish'?2.2:kind==='checkpoint'?1.35:kind==='start'?1.5:.9)*rnd(.85,1.2))
  }
  sfx(kind)
 }
 function spawnSign(){
  stats.sign++
  const n=Math.max(1,Math.round(2*qScale))
  for(let i=0;i<n;i++){
   const side=i%2?1:-1
   spawnPuff(0,rnd(8,26),side*6.4,rnd(.15,.7),i%4,rnd(.55,.95),.85)
  }
  sfx('sign')
 }

 // ---------- 更新 ----------
 function update(dt){
  if(!(dt>0))return
  if(dt>.25)dt=.25
  // 主题节流：0.6 s 或换地图才重算
  themeT-=dt
  if(themeT<=0||themeMap!==MAP.id){
   themeT=.6;themeMap=MAP.id
   const t=pickTheme()
   if(t!==theme){theme=t;for(const p of ground)p.on=false}
  }
  // 路标喷雾：按赛道位置每 ~140 m 一对（不依赖帧时间，掉帧也不会错过）
  const signStep=Math.max(1,Math.round(140/SAMPLE_M))
  const signSlot=Math.floor(idx/signStep)
  if(signSlot!==lastSign){
   lastSign=signSlot
   if(theme!=='none'&&speed>6)spawnSign()
  }
  // 起步喷雾：环绕+倒计时结束、真正起跑的那一帧补一对
  const phase=(typeof race!=='undefined')?race.phase:''
  if(phase==='running'&&lastRacePhase!=='running'){spawnBurst('start',1);sfx('start')}
  lastRacePhase=phase

  // 地面物品补充（按主题与速度）
  if(theme!=='none'){
   const want=Math.round(ground.length*Math.min(1,qScale))
   let live=0
   for(let i=0;i<want;i++)if(ground[i].on)live++
   const rate=theme==='water'?10:theme==='snow'?26:18
   if(live<want&&Math.random()<rate*dt){
    spawnGround(theme==='snow'?1:theme==='sakura'?2:theme==='water'?3:0,
     rnd(14,96),rnd(-16,16),rnd(1.5,18),rnd(.7,1.5))
   }
   for(const p of ground){
    if(!p.on)continue
    p.age+=dt
    p.d-=Math.abs(speed)*dt*(p.d>0?1:.2)     // 随车速向镜头靠近
    p.h+=p.vy*dt
    p.rot+=p.vr*dt
    p.lat+=p.drift*dt+sin(p.age*1.7+p.sway)*dt*.9
    if(p.h<.05){p.h=.05;if(p.kind===1||p.kind===2){p.settle+=dt;if(p.settle>1.6)p.on=false}}
    if(p.age>p.max||p.d<-8)p.on=false
   }
  }else{
   for(const p of ground)p.on=false
   for(const p of puffs)p.on=false
  }
  // 烟雾推进
  for(const p of puffs){
   if(!p.on)continue
   p.life+=dt;p.d-=Math.abs(speed)*dt*.9;p.h+=p.vy*dt;p.lat+=p.vlat*dt
   p.vlat*=.985;p.vy*=.985
   if(p.life>p.max||p.d<-6)p.on=false
  }
  // 车道流光：沿中线向前流动
  const flowWant=Math.round(flows.length*Math.min(1,qScale))
  for(let i=0;i<flowWant;i++){
   const f=flows[i]
   if(!f.on){
    if(Math.random()<dt*3.2){f.on=true;f.d=rnd(10,120);f.lane=(i%2?1:-1);f.off=rnd(-.06,.06);f.size=rnd(.6,1.3);f.age=0;f.max=rnd(1.1,2.2)}
    continue
   }
   f.age+=dt;f.d-=Math.abs(speed)*dt*1.15
   if(f.age>f.max||f.d<4)f.on=false
  }
  // 漂移胎痕（2D 渲染器自己画；3D 由 optics 的 tracks 负责）
  const sliding=gripLoss>.22||slip>.18
  if(!full&&sliding&&Math.random()<dt*24){
   const m=marks[mh];mh=(mh+1)%marks.length
   m.on=true;m.d=rnd(2.5,7);m.lat=(Math.random()<.5?-1:1)*3.4;m.w=.34;m.age=0;m.max=3.4
  }
  for(const m of marks){if(!m.on)continue;m.age+=dt;m.d-=Math.abs(speed)*dt;if(m.age>m.max||m.d<-4)m.on=false}
  // 抓地扬尘 / 雪雾 / 水花
  const spin=gripLoss>.35&&Math.abs(speed)>8
  if(spin&&Math.random()<dt*(theme==='snow'?26:theme==='water'?22:16)){
   const side=Math.random()<.5?-1:1
   spawnPuff(2,rnd(2,7),side*rnd(2.4,4.4),rnd(.1,.5),theme==='snow'?1:theme==='water'?2:0,
    theme==='water'?rnd(1,1.8):rnd(.7,1.3),rnd(.5,1.0))
  }
  // 抓地恢复音效：从明显打滑回到咬地
  if(wasSliding&&!sliding&&Math.abs(speed)>10)sfx('grip')
  wasSliding=sliding?1:0
  // 极限：粒子池循环复用，永不增长
 }

 // ---------- 投影 ----------
 function projector(cam,w,h){
  const d=cam.dir,n=Math.sqrt(d[0]*d[0]+d[2]*d[2])||1,f=h*.5*cam.scale
  return {f,n,d,
   view(x,y,z){
    x-=cam.eye[0];y-=cam.eye[1];z-=cam.eye[2]
    const depth=x*d[0]+y*d[1]+z*d[2]
    if(depth<1.5||depth>150)return null
    return {x:w*.5+f/depth*(x*d[2]-z*d[0])/n,y:h*.5-f/depth*(y*n-d[1]*(x*d[0]+z*d[2]))/n,s:f/depth,depth}
   }}
 }
 function worldPoint(dm,lat,height,out){
  const i=idx+Math.round(dm/SAMPLE_M)
  const p=at(i),r=road(i)
  out[0]=p[0]+r[1]*lat
  out[1]=p[1]+height
  out[2]=p[2]-r[0]*lat
  return out
 }

 // ---------- 绘制 ----------
 const tmpP=[0,0,0]
 function draw(g,w,h,cam,sparse){
  if(!cam||mode!=='play')return
  const band=g
  g.save()
  g.beginPath();g.rect(0,h*.10,w,h*.74);g.clip()      // 不压顶部 HUD 与底部按键
  const P=projector(cam,w,h)

  // 车道流光（叠加发光，高速更明显）
  const speedN=Math.min(1,Math.abs(speed)/55)
  g.globalCompositeOperation='lighter'
  for(const f of flows){
   if(!f.on)continue
   const q=f.d
   worldPoint(q,f.lane*(f.lane>0?2.53:-2.53)+f.off,.06,tmpP)
   const v=P.view(tmpP[0],tmpP[1],tmpP[2])
   if(!v)continue
   const u=f.age/f.max
   const a=(1-u)*.42*(.35+.65*speedN)
   const r=Math.max(1.2,v.s*f.size*.09)
   g.globalAlpha=a
   g.fillStyle='#ffd77a'
   g.beginPath();g.ellipse(v.x,v.y,r*2.6,r*.55,0,0,PI*2);g.fill()
   g.globalAlpha=a*.5
   g.fillStyle='#fff3cf'
   g.beginPath();g.ellipse(v.x,v.y,r*1.2,r*.28,0,0,PI*2);g.fill()
  }
  g.globalAlpha=1

  // 漂移胎痕（2D）
  if(!full&&!sparse){
   for(const m of marks){
    if(!m.on)continue
    worldPoint(m.d,m.lat,.02,tmpP)
    const v=P.view(tmpP[0],tmpP[1],tmpP[2])
    if(!v)continue
    const a=(1-m.age/m.max)*.22
    g.globalAlpha=a
    g.fillStyle='#0b1118'
    g.fillRect(v.x-v.s*m.w*.5,v.y-v.s*.05,v.s*m.w,Math.max(1,v.s*.1))
   }
   g.globalAlpha=1
  }

  // 地面物品
  const themeScale=theme==='snow'?1:1
  for(const p of ground){
   if(!p.on)continue
   worldPoint(p.d,p.lat,p.h,tmpP)
   const v=P.view(tmpP[0],tmpP[1],tmpP[2])
   if(!v)continue
   const sz=Math.max(1.1,v.s*p.size*.055)
   const fade=p.kind===1?Math.min(1,p.age*2):1
   g.globalAlpha=.9*fade
   const col=themeColor(p.kind)
   if(p.kind===1){                                   // 雪花
    g.fillStyle=col;g.beginPath();g.arc(v.x,v.y,sz*.55,0,PI*2);g.fill()
   }else if(p.kind===3){                             // 水雾
    g.globalAlpha=.32*fade;g.fillStyle=col
    g.beginPath();g.arc(v.x,v.y,sz*1.6,0,PI*2);g.fill()
   }else{                                            // 叶片/花瓣
    g.save();g.translate(v.x,v.y);g.rotate(p.rot)
    g.fillStyle=col
    if(p.kind===2){g.beginPath();g.ellipse(0,0,sz*1.1,sz*.55,p.rot*.2,0,PI*2);g.fill()}
    else{g.fillRect(-sz*.8,-sz*.34,sz*1.6,sz*.68)}
    g.restore()
   }
  }
  g.globalAlpha=1

  // 彩色喷雾烟雾（叠加）
  g.globalCompositeOperation='lighter'
  for(const p of puffs){
   if(!p.on)continue
   worldPoint(p.d,p.lat,p.h,tmpP)
   const v=P.view(tmpP[0],tmpP[1],tmpP[2])
   if(!v)continue
   const u=p.life/p.max
   const r=Math.max(3,v.s*p.size*(.5+u*1.7))
   g.globalAlpha=(1-u)*.72
   g.drawImage(spraySprite[p.col&3],v.x-r,v.y-r*.9,r*2,r*1.8)
  }
  g.globalAlpha=1
  g.globalCompositeOperation='source-over'
  g.restore()
 }

 function reset(){
  for(const p of ground)p.on=false
  for(const p of puffs)p.on=false
  for(const m of marks)m.on=false
  for(const f of flows)f.on=false
  distAcc=0;lastSign=0;prevOrbit=false;wasSliding=0;lastRacePhase=''
  stats.sign=stats.start=stats.checkpoint=stats.finish=stats.grip=stats.burst=0
 }

 return {update,draw,reset,setQuality,sfx,celebrate:(kind)=>{spawnBurst(kind,kind==='finish'?1.35:1)},
  get theme(){return theme},get audioBroken(){return audioBroken},get sfxCount(){return sfxCount},get sfxCalls(){return sfxCalls},get audioState(){return ac?ac.state:'none'},get stats(){return {...stats}},
  get quality(){return qTier},get counts(){return {ground:ground.length,puffs:puffs.length,marks:marks.length,flows:flows.length}},
  get live(){let g=0,p=0,m=0,f=0;for(const x of ground)if(x.on)g++;for(const x of puffs)if(x.on)p++;for(const x of marks)if(x.on)m++;for(const x of flows)if(x.on)f++;return {ground:g,puffs:p,marks:m,flows:f}}}
})()
