// Collision / drift audio, synthesised at runtime so it costs no bytes and no downloads.
// It borrows the engine's AudioContext (created by the 引擎 开 toggle), so nothing plays —
// and no context is created — until the player has switched sound on.
const snd=(()=>{
 let count=0,last='',lastAt=0
 const ctx=()=>{
  try{return (typeof ac!=='undefined'&&ac&&sound)?ac:null}catch(e){return null}
 }
 function env(g,c,t0,a,d,peak){
  g.gain.setValueAtTime(0.0001,c.currentTime+t0)
  g.gain.exponentialRampToValueAtTime(max(0.0002,peak),c.currentTime+t0+a)
  g.gain.exponentialRampToValueAtTime(0.0001,c.currentTime+t0+a+d)
 }
 function noise(c,dur){
  const n=max(1,Math.floor(c.sampleRate*dur)),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0)
  for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)
  const s=c.createBufferSource();s.buffer=b;return s
 }
 // Light contact: short high scrape, no body.
 function graze(){
  const c=ctx();if(!c)return false
  const t=performance.now();if(t-lastAt<120)return false;lastAt=t
  const f=c.createBiquadFilter(),g=c.createGain(),s=noise(c,.09)
  f.type='bandpass';f.frequency.value=2600+Math.random()*700;f.Q.value=1.6
  env(g,c,0,.005,.075,.09)
  s.connect(f);f.connect(g);g.connect(c.destination);s.start()
  count++;last='graze'
  return true
 }
 // Real impact: body thump + low noise + a short bright crack, scaled by strength.
 function hit(power){
  const c=ctx();if(!c)return false
  const t=performance.now();if(t-lastAt<120)return false;lastAt=t
  const p=clamp(power||.6,0,1)
  const o=c.createOscillator(),g=c.createGain()
  o.type='sine';o.frequency.setValueAtTime(120+40*p,c.currentTime)
  o.frequency.exponentialRampToValueAtTime(38,c.currentTime+.22)
  env(g,c,0,.006,.24,.22+.2*p)
  o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.28)
  const f=c.createBiquadFilter(),g2=c.createGain(),s=noise(c,.3)
  f.type='lowpass';f.frequency.value=520+500*p
  env(g2,c,0,.004,.26,.16+.14*p)
  s.connect(f);f.connect(g2);g2.connect(c.destination);s.start()
  const o2=c.createOscillator(),g3=c.createGain()
  o2.type='triangle';o2.frequency.setValueAtTime(1900+600*p,c.currentTime+.01)
  env(g3,c,.01,.004,.1,.05+.06*p)
  o2.connect(g3);g3.connect(c.destination);o2.start();o2.stop(c.currentTime+.14)
  count++;last='hit'
  return true
 }
 // Drift: steer the existing tyre-noise band-pass instead of adding another source.
 function update(slipN){
  const c=ctx();if(!c)return
  let f=null
  try{f=window.__tireFilter}catch(e){}
  if(!f)return
  const s=clamp(slipN||0,0,1)
  f.frequency.setTargetAtTime(220+1200*s*s+180*s,c.currentTime,.09)
  f.Q.setTargetAtTime(1.2+2.4*s,c.currentTime,.12)
 }
 // Short pressure release. Use the existing engine bus so pausing also cuts the sweep.
 function boost(){
  const c=ctx();if(!c||!gain)return
  const t=c.currentTime,s=noise(c,.56),filter=c.createBiquadFilter(),volume=c.createGain()
  filter.type='bandpass';filter.Q.value=.84
  filter.frequency.setValueAtTime(260,t)
  filter.frequency.exponentialRampToValueAtTime(2350,t+.18)
  filter.frequency.exponentialRampToValueAtTime(420,t+.55)
  env(volume,c,0,.045,.49,2.3)
  s.connect(filter);filter.connect(volume);volume.connect(gain);s.start()
  const bass=c.createOscillator(),low=c.createGain()
  bass.frequency.setValueAtTime(135,t);bass.frequency.exponentialRampToValueAtTime(43,t+.32)
  env(low,c,0,.018,.35,1.36);bass.connect(low);low.connect(gain);bass.start();bass.stop(t+.4)
 }
 let held=0,peak=0,contacts=0,tail=0,grade=0
 function corner(dt,sliding,angle,v,hits){
  if(sliding){
   if(!held)contacts=hits
   held+=dt;tail=.12
   peak=max(peak,min(1,angle*5)*min(1,v/30))
  }else if(held&&(tail-=dt)<=0){
   const good=hits===contacts&&held>.38&&v>9
   grade=!good?0:held>1.35&&peak>.63?3:held>.75&&peak>.34?2:1
   held=peak=0
   if(!grade)return
   if(grade>1&&performance.now()>noticeEnd)message(grade===3?'极限漂移':'漂亮漂移',1.1)
   const c=ctx();if(!c)return
   const t=c.currentTime,o=c.createOscillator(),g=c.createGain()
   o.frequency.setValueAtTime(95+grade*15,t)
   o.frequency.exponentialRampToValueAtTime(165+grade*32,t+.14)
   env(g,c,0,.018,.14,.23+grade*.12)
   o.connect(g);g.connect(gain);o.start(t);o.stop(t+.18)
  }
 }
 return {corner,resetCorner(){held=peak=tail=grade=0},get grade(){return grade},graze,hit,update,boost,get count(){return count},get last(){return last},get ready(){return !!ctx()}}
})()

// Fictional calibration for the existing 2 m road samples. Gear ends are m/s.
// "pull" samples available wheel acceleration at 0, 25, 50 and 75 m/s.
const vehicleTunes={
 gt3:{
  label:'水平对置六缸 · 后驱',feel:'制动精准，转向直接',accent:'#d5f3ff',
  idle:990,limit:9000,order:3,ends:[21,32,43,54.5,65,75,83],
  cut:.078,loss:.34,down:.76,pull:[9.7,9.85,5.1,3.4],response:24,drag:.00142,coast:1.55,stop:12.85,
  traction:.25,aero:.24,steer:7.15,returnRate:13,turn:1.11,grip:19,slide:4.7,rotation:.32,settle:13,slideDrag:4.2,
  bass:.56,bank:.63,top:.55,open:3480,air:.35,boost:0
 },
 chiron:{
  label:'W16 四涡轮 · 四驱',feel:'低转强劲，高速沉稳',accent:'#55acff',
  idle:770,limit:6700,order:8,ends:[25,40,55,71,88,103,118],
  cut:.105,loss:.39,down:.67,pull:[12.65,12.4,10.1,7.8],response:12,drag:.00096,coast:.86,stop:10.95,
  traction:.12,aero:.08,steer:4.25,returnRate:9.4,turn:.84,grip:17,slide:6.55,rotation:.135,settle:14,slideDrag:3,
  bass:.88,bank:.45,top:.22,open:1570,air:.56,boost:1
 },
 apollo:{
  label:'V12 自然吸气 · 后驱',feel:'高转爆发，弯道下压力强',accent:'#cb9cff',
  idle:1230,limit:9000,order:6,ends:[21.6,34,47,61,75,92],
  cut:.117,loss:.68,down:.79,pull:[10.85,11.23,8.6,6.2],response:29,drag:.00147,coast:1.74,stop:13.05,
  traction:.32,aero:.37,steer:6.5,returnRate:14.1,turn:1.13,grip:21,slide:3.65,rotation:.43,settle:11,slideDrag:4.1,
  bass:.47,bank:.46,top:.81,open:4980,air:.37,boost:0
 },
 f8:{
  label:'V8 双涡轮 · 后驱',feel:'转向灵敏，尾部活跃',accent:'#ffad61',
  idle:960,limit:8000,order:4,ends:[20.8,32.4,44.2,56.8,68,81,95],
  cut:.085,loss:.43,down:.72,pull:[10.5,10.65,6.3,4.4],response:13,drag:.00114,coast:1.16,stop:11.7,
  traction:.35,aero:.06,steer:6.95,returnRate:12,turn:1.08,grip:15,slide:3.25,rotation:.41,settle:8,slideDrag:4.35,
  bass:.46,bank:.42,top:.61,open:3070,air:.41,boost:.78
 },
 svj:{
  label:'V12 自然吸气 · 四驱',feel:'起步有力，出弯稳健',accent:'#c3ef78',
  idle:1040,limit:8700,order:6,ends:[23.2,35.8,47.8,60.3,72.1,84,98],
  cut:.154,loss:.85,down:.77,pull:[12.55,10,6.65,4.8],response:21,drag:.00126,coast:1.48,stop:11.95,
  traction:.16,aero:.09,steer:4.7,returnRate:9.6,turn:.91,grip:18,slide:5.7,rotation:.19,settle:15,slideDrag:3.2,
  bass:.65,bank:.53,top:.69,open:4450,air:.27,boost:0
 },
 p1:{
  label:'V8 双涡轮混动 · 后驱',feel:'补扭迅速，高速贴地',accent:'#72e6ff',
  idle:880,limit:8500,order:4,ends:[21.6,34.6,46.4,58.7,71,83.5,97],
  cut:.07,loss:.16,down:.68,pull:[9.7,10.75,7.95,5.4],response:28,drag:.00105,coast:.89,stop:12.45,
  traction:.27,aero:.22,steer:5.9,returnRate:13.7,turn:1,grip:20,slide:4.3,rotation:.31,settle:12,slideDrag:3.8,
  bass:.74,bank:.48,top:.31,open:2110,air:.55,boost:1
 }
}
function createMotor(){
 let model=vehicleTunes.f8,gear,rpm,load,lock,cut,blip,spool,vent,shift,braking
 function reset(id='f8',v=0){
  model=vehicleTunes[id]||vehicleTunes.f8
  gear=0
  while(gear<model.ends.length-1&&v>model.ends[gear])gear++
  rpm=Math.max(model.idle,Math.abs(v)/model.ends[gear]*model.limit*.96)
  load=lock=cut=blip=spool=vent=shift=braking=0
 }
 reset()
 function step(dt,id,v,gas,brake,boost,slide){
  if(model!==vehicleTunes[id])reset(id,v)
  const m=model,roadSpeed=Math.abs(v),reverse=v<-.1
  lock=Math.max(0,lock-dt);cut=Math.max(0,cut-dt);blip=Math.max(0,blip-dt)
  shift*=Math.exp(-dt*21);vent*=Math.exp(-dt*6.5)
  if(reverse||roadSpeed<3)gear=0
  else if(!lock){
   if(gear<m.ends.length-1&&roadSpeed>m.ends[gear]){
    gear++;lock=.34;cut=m.cut;shift=m.loss*load
   }else if(gear&&roadSpeed<m.ends[gear-1]*m.down){
    gear--;lock=.21;blip=.12
   }
  }
  const drive=reverse?brake:gas&&!brake
  const demand=drive?1:0
  if(!drive&&load>.9)vent=Math.max(vent,spool)
  load+=(demand-load)*(1-Math.exp(-dt*(drive?m.response:33)))
  braking+=((brake?1:0)-braking)*(1-Math.exp(-dt*35))
  spool+=(m.boost*load*Math.min(1,rpm/3800)-spool)*(1-Math.exp(-dt*5))
  const target=Math.max(m.idle+load*(m===vehicleTunes.svj?2300:1800),roadSpeed/m.ends[gear]*m.limit*.96)
  const rev=Math.min(m.limit,target+load*(205+slide*490+boost*160)+blip*3800)
  rpm+=(rev-rpm)*(1-Math.exp(-dt*(cut?29:m===vehicleTunes.svj?18:14)))
 }
 function acceleration(v,cap,gas,brake,boost,slide){
  const m=model,s=Math.abs(v),speedDrag=m.drag*s*s+.28
  if(brake)return v>0?-m.stop*braking-speedDrag:-4
  if(!gas)return 0
  const x=Math.min(3,s/25),i=Math.min(2,Math.floor(x))
  let pull=m.pull[i]+(m.pull[i+1]-m.pull[i])*(x-i)
  if(m===vehicleTunes.f8)pull*=.92+.1*spool
  if(m===vehicleTunes.p1)pull+=.65*Math.max(0,1-s/32)
  const transfer=cut?1-m.loss*Math.min(1,cut/m.cut*3):1
  const thrust=load*pull*transfer+boost*15
  return Math.min(thrust-speedDrag,Math.max(-12,(cap-v)*3))-slide*m.slideDrag
 }
 function connect(c,bus){
  const filter=c.createBiquadFilter();filter.type='lowpass';filter.Q.value=.68
  // The exhaust cavity resonates at a fixed frequency as firing harmonics sweep past it.
  const body=c.createBiquadFilter(),rumbleCut=c.createBiquadFilter()
  body.type='peaking';body.Q.value=1.5;body.gain.value=3.5
  rumbleCut.type='highpass';rumbleCut.frequency.value=31;rumbleCut.Q.value=.7
  filter.connect(body);body.connect(rumbleCut);rumbleCut.connect(bus)
  function voice(partials){
   const o=c.createOscillator(),g=c.createGain()
   o.setPeriodicWave(c.createPeriodicWave(new Float32Array(partials.length),Float32Array.from(partials)))
   o.connect(g);g.gain.value=0;g.connect(filter);o.start()
   return {freq:o.frequency,level:g.gain,source:o}
  }
  const low=voice([0,1,.52,.23,.41,.17,.14,.13,.09])
  const bank=voice([0,1,.26,.4,.19,.24,.09,.08,.12,.07])
  const fire=voice([0,1,.58,.33,.32,.16,.14,.11,.085,.06,.04])
  const detail=voice([0,1,.22,.12,.05])
  // Half-order variation and intake noise break the perfectly periodic exhaust tone.
  const crank=c.createOscillator(),wobble=c.createGain()
  crank.connect(wobble);wobble.connect(bank.freq);wobble.connect(fire.freq);crank.start()
  const air=c.createBufferSource(),b=c.createBuffer(1,c.sampleRate*2,c.sampleRate)
  const data=b.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  function noiseBand(q){
   const f=c.createBiquadFilter(),g=c.createGain()
   f.type='bandpass';f.Q.value=q;g.gain.value=0
   air.connect(f);f.connect(g);g.connect(bus)
   return {freq:f.frequency,level:g.gain}
  }
  const intake=noiseBand(.9),relief=noiseBand(2.5),exhaust=noiseBand(1.55)
  // Pulse the exhaust noise with the firing cycle rather than adding a steady hiss.
  const pulses=c.createGain()
  pulses.gain.value=.24
  fire.source.connect(pulses);pulses.connect(exhaust.level)
  air.buffer=b;air.loop=true;air.start()
  function tune(v,hz,level,t){
   v.freq.setTargetAtTime(hz,t,.019);v.level.setTargetAtTime(level,t,.014)
  }
  return function update(t=c.currentTime){
   const m=model,r=rpm/m.limit,hz=rpm/60,order=hz*m.order
   const svj=m===vehicleTunes.svj,p1=m===vehicleTunes.p1
   const throttle=load*(cut?1-m.loss:1)
   const torque=.36+.64*throttle+blip*2.6
   const texture=1+.027*Math.sin(t*53)+.019*Math.sin(t*91)
   crank.frequency.setTargetAtTime(hz*.5,t,.024)
   wobble.gain.setTargetAtTime(hz*(.08+.15*throttle)*texture,t,.024)
   body.frequency.setTargetAtTime(svj?485:p1?165:m===vehicleTunes.apollo?725:m===vehicleTunes.chiron?125:m===vehicleTunes.gt3?385:310,t,.05)
   tune(low,hz*(p1?.5:1),m.bass*(1-.42*r)*torque,t)
   tune(bank,order*.5,m.bank*torque*texture,t)
   tune(fire,order,(.19+m.top*r)*torque,t)
   // V12 collector resonance, hybrid reduction gear, or compressor whistle.
   if(m===vehicleTunes.gt3)tune(detail,hz*2.5,.26*r*torque,t)
   else if(m===vehicleTunes.apollo)tune(detail,order*2.5,.31*r*torque,t)
   else if(m===vehicleTunes.chiron)tune(detail,hz*2,.41*torque,t)
   else if(svj)tune(detail,order*1.5,.23*r*r*torque,t)
   else if(p1)tune(detail,hz*9.5,.105*throttle*(1-.67*r)+.025*braking,t)
   else tune(detail,850+1950*spool,.058*spool*spool,t)
   filter.frequency.setTargetAtTime(510+1120*r+throttle*(610+m.open*r),t,.029)
   tune(intake,350+2150*r,.03+r*(.1+m.air*throttle),t)
   tune(relief,1250+1450*vent,.78*vent+spool*.09,t)
   tune(exhaust,130+225*r,.28+torque*r*.92+shift*2.8,t)
  }
 }
 return {reset,step,connect,acceleration,get gear(){return gear+1},get rev(){return rpm/model.limit},get rpm(){return rpm},
  get coast(){return model.coast},get shift(){return shift}}
}
const motor=createMotor()
