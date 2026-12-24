// 驾驶手感反馈层：入弯 / 滑动 / 重新抓地 / 碰撞 的识别与三档漂移结算。
//
// 全部判定只用现成数据（速度、滑移角、油门、刹车、漂移键、碰撞计数、持续时间），
// 一律挂在**同一条游戏事件时间轴**（drive.js 的 clock，只在 play 里推进）上，
// 所以声音、画面反馈、车辆反应同帧触发，不会错拍。
//
// 音量纪律：本层的短音效峰值都很低（≤0.05），并且各有点火间隔；
// 不改音乐（追光 / 云海）的音量，也不改奖励与存档。
const feel=(()=>{
 // ——————— 阈值集中配置（要调手感只改这里）———————
 const TUNE={
  // 滑移角归一化：0.35 rad ≈ 20° 视为满滑
  slipFull:.30,        // 实测：满舵+漂移 slipMax≈0.29 rad → 归一化≈0.97
  // 触发车型状态的门槛
  entrySteer:.055,      // 方向盘输入 > 这个弧度算"在打方向"
  entrySpeed:14,        // m/s，入弯判定的最低速度
  entryLift:.55,        // 油门低于这个比例算"收油"
  slideStart:.50,       // slipN 超过它算"车尾开始滑动"（≈0.15 rad）
  slideHold:.50,        // 滑动中 slipN 低于它开始算"抓回来了"
  regripAt:.40,         // 低于它确认重新抓地
  minSlideTime:.18,     // 秒，太短的滑动不当一次漂移
  maxSlideTime:3.0,
  releaseGrace:.25,    // 松漂移键并停止转向后结算
  // 三档漂移：score = slip*0.6 + 时长(≤1.2s)*0.25 + 速度/50*0.15
  tier:{nice:.55,extreme:.75},
  tierDurCap:1.2,
  // 音效点火间隔（毫秒）与峰值
  gap:{tier:380,regrip:640,power:520,impact:220,entry:0},
  peak:{tier:.042,regrip:.034,power:.046,impact:.085,engineLift:.55},
  // 0.6 s 内最多两次短音效，避免连续漂移轰炸
  budget:{window:.6,max:2}
 }
 // ——————— 状态 ———————
 const st={phase:'idle',t0:0,enterAt:-1,slideAt:-1,regripAt:-1,lastT:-1,tier:0,releaseAt:0,
  slidePeak:0,slideDur:0,lastSlide:-1,cool:{tier:-1,regrip:-1,power:-1,impact:-1},fired:[]}
 let log=[],logMax=200
 let clock=0             // 本层自己的事件时钟：只由 step(dt) 在 play 里推进
 let engineMul=1
 let lastBumps=-1
 let dbgCorner=-1
 const now=()=>clock
 function push(kind,extra){
  log.push(Object.assign({t:+clock.toFixed(2),kind},extra||{}))
  if(log.length>logMax)log.shift()
 }
 // ——————— 短音效（自己的合成，峰值与间隔都受控）———————
 function acx(){try{return (typeof ac!=='undefined'&&ac)?ac:null}catch(e){return null}}
 function ready(){
  const c=acx()
  return !!(c&&typeof sound!=='undefined'&&sound&&c.state==='running')
 }
 function canFire(key){
  if(!ready())return false
  const c=acx(),t=c.currentTime
  const g=TUNE.gap[key]||0
  if(g&&(t-(st.cool[key]||-1))*1000<g)return false
  // 预算：窗口内已经放过 max 次就不再放
  st.fired=st.fired.filter(x=>t-x<TUNE.budget.window)
  if(st.fired.length>=TUNE.budget.max)return false
  return true
 }
 function fired(key){const c=acx();st.cool[key]=c.currentTime;st.fired.push(c.currentTime)}
 function blip(freq,dur,peak,type,slide){
  const c=acx();if(!c)return
  const o=c.createOscillator(),g=c.createGain()
  o.type=type||'triangle'
  o.frequency.setValueAtTime(freq,c.currentTime)
  if(slide)o.frequency.exponentialRampToValueAtTime(max(40,freq*.55),c.currentTime+dur)
  g.gain.setValueAtTime(.0001,c.currentTime)
  g.gain.exponentialRampToValueAtTime(max(.0002,peak),c.currentTime+.012)
  g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+dur)
  o.connect(g);g.connect(c.destination)
  o.start();o.stop(c.currentTime+dur+.02)
 }
 function noiseHit(dur,peak,hp){
  const c=acx();if(!c)return
  const n=Math.max(1,Math.floor(c.sampleRate*dur)),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0)
  for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)
  const s=c.createBufferSource();s.buffer=b
  const f=c.createBiquadFilter();f.type='bandpass';f.frequency.value=hp||900;f.Q.value=.8
  const g=c.createGain();g.gain.setValueAtTime(peak,c.currentTime)
  g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+dur)
  s.connect(f);f.connect(g);g.connect(c.destination);s.start()
 }
 // ——————— 每帧 ———————
 function step(dt){
  if(typeof mode!=='undefined'&&mode!=='play')return
  clock+=dt
  const v=abs(speed),slipN=clamp(abs(angle(course-yaw))/TUNE.slipFull,0,1)
  // 油门必须走真实输入路径：pedal() = keys.w || autoLive()
  const thr=(typeof pedal==='function')?(pedal()?1:0):0
  const brk=(typeof keys!=='undefined'&&(keys.s||keys.down))?1:0
  const steer=abs(turn||0)
  const drift=!!(typeof keys!=='undefined'&&(keys[' ']||keys.swipe))
  // 碰撞：bumps 增加就是撞了
  const b=(typeof bumps==='number')?bumps:0
  if(lastBumps>=0&&b>lastBumps)onImpact(min(1,(b-lastBumps)*.6+.4))
  lastBumps=b
  // 入弯：在打方向、速度够、收油或刹车
  if(st.phase==='idle'){
   if((keys.a||keys.d)&&steer>TUNE.entrySteer&&v>TUNE.entrySpeed&&clock-st.lastSlide>.5&&(thr<TUNE.entryLift||brk)){
    st.phase='entry';st.enterAt=clock;st.t0=clock
    push('entry',{v:+v.toFixed(1),steer:+steer.toFixed(3),lift:+thr.toFixed(2),brake:!!brk})
   }
   return
  }
  // 滑动开始
  if(st.phase==='entry'&&(slipN>TUNE.slideStart||(drift&&slipN>TUNE.slideStart*.8))){
   st.phase='slide';st.slideAt=clock;st.slidePeak=slipN
   push('slide',{slipN:+slipN.toFixed(2),v:+v.toFixed(1)})
  }
  if(st.phase==='entry'&&clock-st.enterAt>2){st.phase='idle';return}
  if(st.phase==='slide'){
   st.slideDur=clock-st.slideAt
   if(slipN>st.slidePeak)st.slidePeak=slipN
   // 松漂移键并回正：计入释放计时，满 releaseGrace 就结算（键盘漂移的真实收车方式）
   if(!drift&&!keys.a&&!keys.d)st.releaseAt+=dt
   else st.releaseAt=0
   if(st.releaseAt>=TUNE.releaseGrace&&st.slideDur>=TUNE.minSlideTime){
    st.phase='regrip';st.regripAt=clock;st.releaseAt=0;settle(v,thr);return
   }
   // 重新抓地
   if(slipN<st.slideHold&&st.slideDur>=TUNE.minSlideTime){
    st.phase='regrip';st.regripAt=clock
    settle(v,thr)
   }else if(st.slideDur>TUNE.maxSlideTime||v<4){
    // 不是抓地结束，而是速度耗尽/拖太久：照样按已有滑动结算一档，不白漂
    if(st.slideDur>=TUNE.minSlideTime){st.phase='regrip';st.regripAt=clock;settle(v,thr)}
    else{st.phase='idle';st.lastSlide=clock}
   }
   return
  }
  if(st.phase==='regrip'){if(clock-st.regripAt>TUNE.minSlideTime)st.phase='idle'}
 }
 function tierOf(score){
  if(score>=TUNE.tier.extreme)return 3
  if(score>=TUNE.tier.nice)return 2
  return 1
 }
 function settle(v,thr){
  const score=st.slidePeak*.6+min(st.slideDur/TUNE.tierDurCap,1)*.25+clamp(v/50,0,1)*.15
  const tier=tierOf(score)
  st.tier=tier
  push('regrip',{tier,score:+score.toFixed(2),dur:+st.slideDur.toFixed(2),peak:+st.slidePeak.toFixed(2),
   v:+v.toFixed(1),throttle:+thr.toFixed(2)})
  // 抓地：胎噪立刻收（由 drive.js 的 slip 驱动，这里不再加），接一个短促动力声
  // The continuous tire channel in drive.js fades with slip. Avoid another tire burst here.
  if(canFire('power')){fired('power');blip(tier===3?190:tier===2?170:150,.1,TUNE.peak.power,'square',true)}
  // 三档各自的短音效
  if(canFire('tier')){
   fired('tier')
   const f=tier===3?880:tier===2?660:480
   blip(f,.09,TUNE.peak.tier,'triangle',false)
  }
  // 轻微镜头反馈：复用现有的 impact 抖动通道，幅度很小
  if(typeof impact==='number')impact=max(impact,tier===3?.055:tier===2?.04:.028)
  st.lastSlide=clock
  st.slidePeak=0;st.slideDur=0
 }
 function onImpact(power){
  push('impact',{power:+power.toFixed(2),v:+abs(speed).toFixed(1)})
  // contact() already plays the collision sound. Do not layer a second impact on top.
  if(typeof impact==='number')impact=max(impact,.14)
  // 碰撞后尽快还控制：不清油门、不打断输入，只把漂移判定复位
  st.phase='idle';st.slidePeak=0;st.slideDur=0;st.releaseAt=0
 }
 // 收油/刹车时的发动机回落系数（drive.js 用它乘 engine gain）
 function engine(){
  const thr=(typeof pedal==='function')?(pedal()?1:0):0
  const brk=(typeof keys!=='undefined'&&(keys.s||keys.down))?1:0
  const target=brk?TUNE.peak.engineLift:(thr<TUNE.entryLift?TUNE.peak.engineLift+.15:1)
  engineMul+=(target-engineMul)*.25
  return engineMul
 }
 // 固定复测点：一条弯道（编号由探针选出的最急弯，见 README）
 function corner(sample){
  if(typeof sample==='number'&&isFinite(sample))dbgCorner=sample|0
  if(dbgCorner<0)return false
  try{
   idx=dbgCorner;progress=dbgCorner;reset(false);
   if(typeof useRegion==='function'&&typeof cornerRegion==='number')useRegion(cornerRegion)
   mode='play';return true
  }catch(e){return false}
 }
 let cornerRegion=1
 function reset(){
  log=[];st.phase='idle';st.tier=0;clock=0;st.slidePeak=0;st.slideDur=0
  st.releaseAt=0;st.lastSlide=-1;engineMul=1;lastBumps=-1
  st.cool={tier:-1,regrip:-1,power:-1,impact:-1};st.fired=[]
 }
 return {
  step,engine,corner,reset,
  get state(){return {phase:st.phase,tier:st.tier,clock:+clock.toFixed(2),slidePeak:+st.slidePeak.toFixed(2),
   slideDur:+st.slideDur.toFixed(2),engineMul:+engineMul.toFixed(2)}},
  get log(){return log.slice()},
  get tune(){return JSON.parse(JSON.stringify(TUNE))},
  debugTune(p){if(p&&typeof p==='object'){for(const k in p){if(TUNE[k]&&typeof TUNE[k]==='object')Object.assign(TUNE[k],p[k]);else TUNE[k]=p[k]}return true}return false},
  debugCorner(sample,region){if(typeof region==='number')cornerRegion=region;return corner(sample)},
  debugReset(){reset();return true}
 }
})()
