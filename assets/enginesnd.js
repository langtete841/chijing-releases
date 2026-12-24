// Real recorded per-car engine samples layered over the synth motor (snd.js).
//
// Interface (unchanged): start(ac, dest, id) / stop() / update(rev, throttle).
// Caller quirk, handled here: drive.js passes `sound?1:0` as `throttle`, so the real
// pedal/load is read from the game globals (motor.load / pedal()) when they exist and
// the argument is only a fallback. Muting follows the global sound/mode state via a
// slow watchdog, because update() stops being called outside play mode — without it
// the loops would keep playing through pause/menu and after switching sound off.
//
// Levels: the samples are peak-normalised (~0.85) with RMS 0.11–0.32, so they run
// through a per-car RMS trim, an equal-power idle/load crossfade, a master gain and a
// limiter before reaching `dest`. Nothing here can out-shout the synth bus any more.
const enginesndCore=(()=>{
 // Per-car calibration. trim = 0.19/RMS of each loop (measured from the wav files),
 // capped so a quiet loop is lifted but never pumped. rateIdle/rateLoad map rev
 // (0..1 of redline) to playbackRate; pop = lift-off backfire propensity;
 // turbo = whistle layer amount (F8 / Chiron / P1 only).
 const CAL={
  f8:    {trimI:.72,trimL:1.07,rateI:[.74,1.62],rateL:[.70,1.72],pop:.85,turbo:.8},
  gt3:   {trimI:.79,trimL:1.14,rateI:[.78,1.70],rateL:[.74,1.78],pop:.25,turbo:0},
  svj:   {trimI:.96,trimL:.59, rateI:[.72,1.66],rateL:[.68,1.74],pop:1,  turbo:0},
  chiron:{trimI:1.40,trimL:.69,rateI:[.70,1.48],rateL:[.66,1.56],pop:.35,turbo:1},
  p1:    {trimI:1.01,trimL:1.25,rateI:[.74,1.64],rateL:[.70,1.72],pop:.6, turbo:.9},
  apollo:{trimI:.93,trimL:1.60,rateI:[.72,1.68],rateL:[.68,1.76],pop:1,  turbo:0}
 }
 const MASTER=.20           // pre-limiter ceiling for the whole recorded layer
 let ctx=null,dest=null,car='',gen=0
 let idle=null,load=null,ig=null,lg=null,master=null,comp=null,tone=null
 let whistle=null,whistleGain=null
 let prevLoad=0,prevGear=0,prevRev=0,dipUntil=0,popAt=0,lastResume=0,watch=null
 const bufs={}              // url -> Promise<AudioBuffer> (dedupes concurrent fetches)
 const clamp01=v=>v<0?0:v>1?1:v
 const smooth=v=>{v=clamp01(v);return v*v*(3-2*v)}
 function buf(url){
  if(!bufs[url])bufs[url]=fetch(url)
   .then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer()})
   .then(ab=>ctx.decodeAudioData(ab))
   .catch(e=>{delete bufs[url];throw e})   // a failed fetch may succeed next start
  return bufs[url]
 }
 function gameOn(){
  try{return typeof sound==='undefined'||!!sound}catch(e){return true}
 }
 function inPlay(){
  try{return typeof mode==='undefined'||mode==='play'}catch(e){return true}
 }
 function resume(){
  if(!ctx||ctx.state!=='suspended')return
  const t=performance.now()
  if(t-lastResume<900)return
  lastResume=t
  try{const p=ctx.resume();if(p&&p.catch)p.catch(()=>{})}catch(e){}
 }
 // Mobile browsers suspend the context on backgrounding / interruptions and only
 // honour resume() inside a user gesture, so retry on the next touch or key.
 let gestures=false
 function armGestures(){
  if(gestures)return;gestures=true
  const kick=()=>{if(gameOn())resume()}
  try{
   addEventListener('pointerdown',kick,{passive:true})
   addEventListener('keydown',kick)
   addEventListener('touchend',kick,{passive:true})
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)kick()})
  }catch(e){}
 }
 function buildGraph(){
  comp=ctx.createDynamicsCompressor()
  comp.threshold.value=-16;comp.knee.value=18;comp.ratio.value=10
  comp.attack.value=.003;comp.release.value=.16
  master=ctx.createGain();master.gain.value=0
  tone=ctx.createBiquadFilter();tone.type='lowpass';tone.Q.value=.4
  tone.frequency.value=5200
  tone.connect(master);master.connect(comp);comp.connect(dest)
  ig=ctx.createGain();lg=ctx.createGain();ig.gain.value=0;lg.gain.value=0
  ig.connect(tone);lg.connect(tone)
 }
 function teardown(ramp){
  const old={idle,load,ig,lg,master,comp,tone,whistle,whistleGain}
  idle=load=ig=lg=master=comp=tone=whistle=whistleGain=null
  if(!old.master)return
  const t=ctx?ctx.currentTime:0
  try{
   if(ramp&&ctx)old.master.gain.setTargetAtTime(0,t,.03)
   const stopAt=t+(ramp?.16:0)
   for(const s of [old.idle,old.load,old.whistle])if(s)try{s.stop(stopAt)}catch(e){}
   const drop=()=>{for(const n of Object.values(old))if(n)try{n.disconnect()}catch(e){}}
   if(ramp)setTimeout(drop,260);else drop()
  }catch(e){}
 }
 async function start(ac,destination,id){
  if(!ac||!destination)return
  armGestures()
  if(ctx&&ctx!==ac){teardown(false);for(const k in bufs)delete bufs[k]}
  ctx=ac;dest=destination
  resume()
  if(car===id&&idle){startWatch();return}
  const myGen=++gen
  teardown(true)
  car=id
  try{
   const [a,b]=await Promise.all([buf('engines/'+id+'_idle.wav'),buf('engines/'+id+'_load.wav')])
   if(myGen!==gen||!ctx)return          // superseded by a newer start/stop
   buildGraph()
   idle=ctx.createBufferSource();idle.buffer=a;idle.loop=true;idle.connect(ig);idle.start()
   load=ctx.createBufferSource();load.buffer=b;load.loop=true;load.connect(lg);load.start()
   const cal=CAL[id]
   if(cal&&cal.turbo>0){
    whistle=ctx.createOscillator();whistle.type='sine';whistle.frequency.value=1500
    whistleGain=ctx.createGain();whistleGain.gain.value=0
    whistle.connect(whistleGain);whistleGain.connect(tone);whistle.start()
   }
   prevLoad=0;prevRev=0
   try{prevGear=(typeof motor!=='undefined'&&motor)?motor.gear:0}catch(e){prevGear=0}
   startWatch()
  }catch(e){if(myGen===gen){car='';teardown(false)}}
 }
 function stop(){
  gen++;car=''
  teardown(true)
 }
 // Slow housekeeping that update() cannot do (it is not called outside play):
 // mute on pause/menu/sound-off, follow garage car changes, revive a suspended ctx.
 function startWatch(){
  if(watch)return
  watch=setInterval(()=>{
   if(!ctx)return
   if(gameOn()&&inPlay())resume()
   if(master&&(!gameOn()||!inPlay()))
    master.gain.setTargetAtTime(0,ctx.currentTime,.04)
   let id=''
   try{id=(typeof garage!=='undefined'&&garage&&garage.current)?garage.current.id:''}catch(e){}
   if(id&&car&&id!==car&&dest)start(ctx,dest,id)
  },220)
 }
 function realLoad(arg){
  try{
   if(typeof motor!=='undefined'&&motor&&typeof motor.load==='number')
    return clamp01(motor.load)
  }catch(e){}
  try{
   if(typeof pedal==='function')return pedal()?1:0
   if(typeof keys!=='undefined'&&keys)return keys.w?1:0
  }catch(e){}
  return clamp01(arg||0)
 }
 function update(rev,arg){
  if(!ctx||!idle||!master)return
  if(gameOn()&&inPlay())resume()
  const t=ctx.currentTime
  const cal=CAL[car]||CAL.f8
  const r=clamp01(rev||0)
  const ld=realLoad(arg)
  const on=gameOn()&&inPlay()
  // Gear change: brief torque-cut dip so the recorded layer drops with the synth
  // (rev itself already falls via motor.step). Upshift at high rev also pops on
  // the cars that do that in real life.
  let gear=prevGear
  try{if(typeof motor!=='undefined'&&motor)gear=motor.gear}catch(e){}
  if(gear!==prevGear){
   if(gear>prevGear){dipUntil=t+.09
    if(on&&prevRev>.72&&cal.pop>.5&&typeof snd!=='undefined'&&snd.pop)snd.pop(.5*cal.pop)}
   prevGear=gear
  }
  // Lift-off backfire: load collapses at high rev. A short crackle train, scaled
  // per car; rate-limited so feathering the pedal cannot machine-gun it.
  if(on&&prevLoad>.72&&ld<.34&&r>.48&&cal.pop>0&&t-popAt>.45){
   popAt=t
   if(typeof snd!=='undefined'&&snd.pop){
    const n=2+Math.round(3*cal.pop*Math.random())
    for(let i=0;i<n;i++)snd.pop(cal.pop*(.45+.55*Math.random()),i*.07+Math.random()*.05)
   }
  }
  prevLoad=ld;prevRev=r
  // Equal-power crossfade: idle carries the car at rest and on overrun, the load
  // loop takes over with pedal and rev. cos/sin keeps total power constant.
  const mix=smooth((ld-.12)/.76)*(.30+.70*smooth(r*1.15))
  const a=mix*Math.PI/2
  ig.gain.setTargetAtTime(Math.cos(a)*cal.trimI,t,.055)
  lg.gain.setTargetAtTime(Math.sin(a)*cal.trimL,t,.055)
  idle.playbackRate.setTargetAtTime(cal.rateI[0]+(cal.rateI[1]-cal.rateI[0])*r,t,.035)
  load.playbackRate.setTargetAtTime(cal.rateL[0]+(cal.rateL[1]-cal.rateL[0])*r,t,.035)
  tone.frequency.setTargetAtTime(3400+5600*r+1400*ld,t,.06)
  if(whistle){
   let spool=0
   try{if(typeof motor!=='undefined'&&motor&&typeof motor.spool==='number')spool=motor.spool}catch(e){}
   whistle.frequency.setTargetAtTime(1350+2750*spool+650*r,t,.05)
   whistleGain.gain.setTargetAtTime(.055*cal.turbo*spool*spool*(0.35+0.65*ld),t,.06)
  }
  const dip=t<dipUntil?.5:1
  const level=on?MASTER*dip*(0.72+0.28*Math.max(ld,r*.8)):0
  master.gain.setTargetAtTime(level,t,on?.045:.03)
 }
 return {start,stop,update,get car(){return car},get ready(){return !!idle}}
})()

// ---------------- v44 兼容层 ----------------
// 对外接口与旧版一致：update(dt, speed, throttle) / setCar / init / reset / ready / state。
// drive.js 每帧调用的是 update(dt, speed, throttle)，这里换算成内核要的 (rev, load)。
const enginesnd=(()=>{
 let inited=false,armed=false,lastRev=0,lastLoad=0,fails=0,calls=0,early=0
 function ctxOf(){try{return (typeof ac!=='undefined'&&ac)?ac:null}catch(e){return null}}
 function carId(){try{return (garage.current&&garage.current.id)||'f8'}catch(e){return 'f8'}}
 function ensure(){
  if(inited)return true
  const c=ctxOf()
  if(!c)return false
  try{
   enginesndCore.start(c,c.destination,carId())
   inited=true
   return true
  }catch(e){fails++;return false}
 }
 function arm(){
  if(armed)return
  armed=true
  const kick=()=>{try{ensure()}catch(e){}}
  try{
   addEventListener('pointerdown',kick,{passive:true})
   addEventListener('touchend',kick,{passive:true})
   addEventListener('keydown',kick)
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)kick()})
  }catch(e){}
 }
 function update(dt,speed,throttle){
  calls++
  arm()
  if(!ensure()){early++;return}
  let rpm=900,thr=throttle?1:0
  try{if(typeof motor!=='undefined'&&motor.rpm)rpm=motor.rpm}catch(e){}
  const rev=Math.max(.06,Math.min(1,rpm/7800))
  try{enginesndCore.update(rev,thr)}catch(e){}
  lastRev=rev;lastLoad=thr
  // 真实录音接管后，把 engine.js 的合成谐波层压下去（只留风噪/路噪/回火）
  try{if(enginesndCore.ready&&typeof engine!=='undefined')engine.TUNE.layerPeak=.006}catch(e){}
 }
 function setCar(id){
  // 内核的 startWatch 每 220ms 自动跟随 garage.current，这里只需保证已启动
  arm()
  if(!inited){ensure();return}
  try{const c=ctxOf();if(c&&enginesndCore.car!==id)enginesndCore.start(c,c.destination,id||carId())}catch(e){}
 }
 function reset(){}
 function init(){arm();ensure();return true}
 return {update,setCar,reset,init,
  get ready(){try{return !!enginesndCore.ready}catch(e){return false}},
  get state(){return {ready:this.ready,rev:+lastRev.toFixed(2),load:+lastLoad.toFixed(2),inited,fails}},
  get debug(){return {ready:this.ready,calls,early,fails,rev:+lastRev.toFixed(2),load:+lastLoad.toFixed(2),car:(function(){try{return enginesndCore.car}catch(e){return null}})()}},
  CARS:{},credits:()=>[]}
})()
try{window.enginesnd=enginesnd}catch(e){}
