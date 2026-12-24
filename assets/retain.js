// 耐玩度基础层：带版本的本地档案 + 动态路况事件 + 短途目标链（与渲染模式无关）
//
// 设计约束（对应本轮要求）：
//  * 每帧只做常数次判断；不 new 对象、不建数组、不读 localStorage。
//  * 时间只在 play 模式下推进（暂停/切后台期间冻结），恢复后不会"离线时间一次回来导致全部失败"。
//  * 奖励先落"封条"再发钱：刷新或异常恢复不会重复领奖。
//  * 事件与目标链都可复现：用种子随机（mulberry32），调试可固定种子。
//  * 与既有的 tour/landmark/convoy/wonders 并存：只在空闲时启动，避免同时弹两套提示。
const retain=(()=>{
 const KEY='cjProfile1',VERSION=2,MAX_SEAL=80,MAX_RECENT=10
 const DEV=/([?&])dev=1\b/.test(location.search)||(()=>{try{return localStorage.cjDev==='1'}catch(e){return false}})()
 const mapRecordId=()=>MAP.id==='car1'?region:MAP.id
 const recordName=id=>MAPS[id]?MAPS[id].name:regions[+id]?regions[+id].name:'环线 '+id
 // ————— 存档：默认值 + 类型校验 + 版本升级 + 损坏保护 —————
 const DEF=()=>({v:VERSION,medals:{},events:{best:{},total:0,last:null},
  chain:{done:0,best:null,last:null},recent:[],seals:{},salt:1,runs:0})
 function num(v,d,lo,hi){const n=typeof v==='number'&&isFinite(v)?v:d;return clamp(n,lo,hi)}
 function normalize(raw){
  const s=DEF()
  if(!raw||typeof raw!=='object')return s
  // 版本：比当前高就当成"未来数据"原样保留版本号但不认字段；低则走迁移
  if(typeof raw.v!=='number'||raw.v<1)raw.v=1
  if(raw.v>VERSION){s.v=raw.v;return s}
  if(raw.medals&&typeof raw.medals==='object')
   for(const k in raw.medals){
    const m=raw.medals[k]
    if(!m||typeof m!=='object')continue
    s.medals[k]={gold:num(m.gold,0,0,9999),silver:num(m.silver,0,0,9999),bronze:num(m.bronze,0,0,9999)}
   }
  if(raw.events&&typeof raw.events==='object'){
   s.events.total=num(raw.events.total,0,0,1e9)
   if(raw.events.best&&typeof raw.events.best==='object')
    for(const k in raw.events.best){
     const b=raw.events.best[k]
     if(!b||typeof b!=='object')continue
     s.events.best[k]={score:num(b.score,0,0,1e9),at:num(b.at,0,0,9e12)}
    }
   if(raw.events.last&&typeof raw.events.last==='object')
    s.events.last={kind:String(raw.events.last.kind||''),score:num(raw.events.last.score,0,0,1e9),
     win:!!raw.events.last.win,at:num(raw.events.last.at,0,0,9e12)}
  }
  if(raw.chain&&typeof raw.chain==='object'){
   s.chain.done=num(raw.chain.done,0,0,1e9)
   if(raw.chain.best&&typeof raw.chain.best==='object')
    s.chain.best={score:num(raw.chain.best.score,0,0,1e9),goals:num(raw.chain.best.goals,0,0,9),
     at:num(raw.chain.best.at,0,0,9e12)}
   if(raw.chain.last&&typeof raw.chain.last==='object')
    s.chain.last={goals:num(raw.chain.last.goals,0,0,9),score:num(raw.chain.last.score,0,0,1e9),
     medal:clamp(num(raw.chain.last.medal,0,0,3),0,3),at:num(raw.chain.last.at,0,0,9e12)}
  }
  if(Array.isArray(raw.recent))s.recent=raw.recent.slice(-MAX_RECENT).filter(r=>r&&typeof r==='object').map(r=>({
   kind:String(r.kind||''),label:String(r.label||''),score:num(r.score,0,0,1e9),
   coins:num(r.coins,0,0,1e6),win:!!r.win,at:num(r.at,0,0,9e12)}))
  if(raw.seals&&typeof raw.seals==='object'){
   const keys=Object.keys(raw.seals).slice(-MAX_SEAL)
   for(const k of keys)s.seals[k]=1
  }
  s.salt=num(raw.salt,1,1,2147483647)
  s.runs=num(raw.runs,0,0,1e9)
  if(raw.v<VERSION)s.v=VERSION
  return s
 }
 let store=(()=>{try{return normalize(JSON.parse(localStorage.getItem(KEY)||'null'))}catch(e){return normalize(null)}})()
 let dirty=true
 function save(){
  if(DEV)return false
  if(store.v>VERSION)return false
  dirty=false
  try{localStorage.setItem(KEY,JSON.stringify(store));return true}catch(e){return false}
 }
 // ————— 时钟：只在 play 推进 —————
 const clk={t:0,next:0,chainAt:0,grace:0}
 // ————— 可复现随机 —————
 let rngState=1
 function rng(){ // mulberry32
  rngState=rngState+0x6D2B79F5|0
  let t=Math.imul(rngState^rngState>>>15,1|rngState)
  t=t+Math.imul(t^t>>>7,61|t)^t
  return ((t^t>>>14)>>>0)/4294967296
 }
 function rint(a,b){return a+Math.floor(rng()*(b-a+1))}
 function reseed(extra){
  rngState=((store.salt|0)*2654435761^((region|0)+1)*7919^((laps|0)+1)*104729^(extra|0))>>>0||1
 }
 // ————— 事件定义 —————
 // window：事件时长（秒）；need：目标值；kind 决定怎么计数
 const KINDS={
  speed:{label:'限时测速',unit:'km/h',window:14},
  curves:{label:'连续弯道',unit:'分',window:16},
  dense:{label:'密集车流',unit:'辆',window:18},
  weather:{label:'天候突变',unit:'零碰撞',window:18},
  crest:{label:'坡顶连过',unit:'个',window:20}
 }
 // 每个区域给不同的组合与概率权重，避免每次一样
 const SETS={
  0:[['speed',3],['curves',3],['dense',2],['crest',1]],
  1:[['speed',3],['weather',2],['dense',3]],
  2:[['dense',3],['curves',2],['speed',2],['crest',1]],
  3:[['speed',2],['weather',3],['crest',3],['curves',1]]
 }
 function pickKind(){
  const set=SETS[region]||SETS[0]
  let total=0
  for(const it of set)total+=it[1]
  let r=rng()*total
  for(const it of set){r-=it[1];if(r<=0)return it[0]}
  return set[0][0]
 }
 const ev={kind:'',label:'',t:0,dur:0,need:0,got:0,phase:0,inst:'',startA:0,startB:0,clean:true,win:false}
 const chain={active:false,step:0,steps:0,t:0,goalT:0,inst:'',label:'',need:0,got:0,coins:0,score:0,kinds:''}
 const GOALS=['coin','pass','drift','crest']
 // ————— 奖励：封条先落盘，再发钱；同一实例只发一次 —————
 function seal(key){
  if(store.seals[key])return false
  store.seals[key]=1
  const keys=Object.keys(store.seals)
  if(keys.length>MAX_SEAL)for(let i=0;i<keys.length-MAX_SEAL;i++)delete store.seals[keys[i]]
  save()   // 先写封条：崩溃/刷新最多丢一次奖励，绝不会重复发
  return true
 }
 function award(key,coins,score,label){
  if(DEV)return 0
  if(!seal(key))return 0
  if(coins>0&&typeof garage!=='undefined'&&garage.addCoins)garage.addCoins(coins)
  if(score>0&&typeof earn==='function')earn(score,label||'路况事件')
  return coins|0
 }
 function pushRecent(kind,label,score,coins,win){
  store.recent.push({kind,label,score:score|0,coins:coins|0,win:!!win,at:Date.now()})
  while(store.recent.length>MAX_RECENT)store.recent.shift()
  save()
 }
 function best(key,score){
  const b=store.events.best[key]
  if(!b||score>b.score){store.events.best[key]={score:score|0,at:Date.now()};save();return true}
  return false
 }
 // ————— 事件：启动/推进/结算 —————
 function busy(){return ev.phase===1||chain.active}
 function canStart(){
  if(mode!=='play'||sprint)return false
  if(typeof wonders!=='undefined'&&wonders.running)return false
  if(typeof convoy!=='undefined'&&convoy.active)return false
  if(tour.active||speed<5)return false
  return true
 }
 function startEvent(kind){
  if(ev.phase===1||chain.active)return false
  const k=KINDS[kind]
  if(!k)return false
  reseed(ev.kind===''?1:2)
  const v=abs(speed)
  ev.kind=kind;ev.label=k.label;ev.dur=k.window;ev.t=0;ev.phase=1;ev.clean=true;ev.win=false
  ev.got=0;ev.startA=0;ev.startB=0
  ev.inst=Date.now()+'-'+String(clk.t|0)+'-'+String(laps|0)+'-'+String(rint(1000,9999))
  if(kind==='speed'){ev.need=Math.round(clamp(v*3.6+12,75,260));ev.startA=0}
  else if(kind==='curves'){ev.need=rint(110,190);ev.startA=driftScore}
  else if(kind==='dense'){ev.need=rint(3,5);ev.startA=passed;if(typeof convoyStart==='function')convoyStart(1)}
  else if(kind==='weather'){ev.need=1;ev.startA=bumps;ev.orig=weather;ev.forced=weather=weather===1?3:1;ev.distance=0;weatherLabel()}
  else if(kind==='crest'){ev.need=rint(2,3);ev.startA=0;ev.startB=road(idx)[2]}
  if(typeof message==='function')message(k.label+' · 目标 '+(kind==='weather'?'零碰撞':ev.need+(kind==='speed'?' km/h 均速':kind==='dense'?' 辆':kind==='crest'?' 个':' 分')),2.2)
  return true
 }
 function awardEvent(){
  const key='ev:'+mapRecordId()+':'+ev.kind+':'+ev.inst
  const coins=ev.kind==='weather'?60:60+min(30,Math.floor(30*(ev.got/ev.need-1)))
  const score=180+min(120,Math.floor(100*(ev.got/ev.need-1)))
  const got=award(key,coins,score,'路况事件 · '+ev.label)
  best(mapRecordId()+':'+ev.kind,ev.got)
  store.events.total++;store.events.last={kind:ev.kind,score:ev.got,win:true,at:Date.now()}
  pushRecent('event',ev.label,ev.got,coins,true)
  return got
 }
 function weatherLabel(){$('weather').textContent=['天气 · 自动','天气 · 雨','天气 · 晴','天气 · 夜航'][weather]}
 function restoreWeather(){
  if(ev.phase&&ev.kind==='weather'&&weather===ev.forced){weather=ev.orig;weatherLabel()}
 }
 function reset(){
  restoreWeather();ev.phase=0;chain.active=false;clk.t=clk.next=clk.chainAt=clk.grace=0;hudKey=''
 }
 function lap(){
  if(ev.phase&&ev.kind!=='speed'&&ev.kind!=='crest')ev.startA=ev.kind==='weather'?0:-ev.got
  if(chain.active)chain.baseA=-chain.got
 }
 function endEvent(win){
  restoreWeather()
  ev.phase=0;ev.win=!!win
  if(win){const coins=awardEvent();message(ev.label+' · 达成  +'+coins+' 金币',2.5)}
  else{
   message(ev.label+' · 未达成',1.8)
   store.events.last={kind:ev.kind,score:ev.got,win:false,at:Date.now()}
   pushRecent('event',ev.label,ev.got,0,false)
  }
  clk.grace=10      // 结算后给一段安静时间，避免连续弹窗
  clk.next=clk.t+clk.grace+rint(18,30)
 }
 // ————— 目标链：4 个小目标，2–5 分钟 —————
 function chainPlan(){
  reseed(7)
  // 每个区域换一下顺序，但都保证"能靠驾驶完成"
  const order=region===1?['pass','coin','drift','crest']:region===2?['drift','pass','coin','crest']:['coin','pass','drift','crest']
  return order
 }
 function startChain(){
  if(chain.active||ev.phase===1)return false
  if(typeof wonders!=='undefined'&&wonders.active)return false
  const plan=chainPlan()
  chain.active=true;chain.step=0;chain.steps=plan.length;chain.t=0;chain.coins=0;chain.score=0
  chain.kinds=plan.join(',')
  chain.inst=Date.now()+'-'+String(clk.t|0)+'c'+String(rint(1000,9999))
  beginGoal(plan[0],0)
  if(typeof message==='function')message('短途目标 · 共 '+chain.steps+' 项',2.4)
  return true
 }
 const GOALDEF={
  coin:{label:'收集星标',need:()=>rint(3,5),window:45,unit:'个'},
  pass:{label:'干净超车',need:()=>rint(2,4),window:45,unit:'次'},
  drift:{label:'漂移得分',need:()=>rint(80,140),window:40,unit:'分'},
  crest:{label:'坡顶通过',need:()=>rint(2,3),window:40,unit:'个'}
 }
 function beginGoal(kind,i){
  const d=GOALDEF[kind]||GOALDEF.coin
  chain.kind=kind;chain.label=d.label;chain.need=d.need();chain.got=0;chain.goalT=d.window
  chain.baseA=kind==='coin'?tour.count:kind==='pass'?passed:kind==='drift'?driftScore:0
  chain.baseB=kind==='crest'?road(idx)[2]:0
  chain.winNow=false;chain.force=false
  if(typeof message==='function')message('目标 '+(i+1)+'/'+chain.steps+' · '+d.label,1.8)
 }
 function settleChain(reason){
  const done=chain.step,steps=chain.steps
  const key='chain:'+mapRecordId()+':'+chain.inst
  const tier=done>=steps?(chain.t<150?3:2):done>=3?1:0
  const coins=40*done+(tier===3?120:tier===2?70:tier===1?30:0)
  const score=80*done+(tier>=2?200:0)
  chain.active=false;chain.kind=''
  if(done>0){
   award(key,coins,score,'目标链 '+done+'/'+steps)
   chain.coins=coins;chain.score=score
  }
  store.chain.done+=done
  if(done===steps)store.runs++
  store.chain.last={goals:done,score:score,medal:tier,at:Date.now()}
  if(!store.chain.best||score>store.chain.best.score)store.chain.best={score:score,goals:done,at:Date.now()}
  if(tier>0){
   const rk=String(mapRecordId())
   const m=store.medals[rk]||(store.medals[rk]={gold:0,silver:0,bronze:0})
   if(tier===3)m.gold++;else if(tier===2)m.silver++;else m.bronze++
  }
  save()
  pushRecent('chain','目标链 '+done+'/'+steps,score,coins,!!tier)

  clk.grace=14
  clk.chainAt=clk.t+clk.grace+rint(120,200)
  if(typeof message==='function')message('目标链结束 · '+done+'/'+steps+(tier?' · '+['','铜牌','银牌','金牌'][tier]:'')+' · 金币 +'+coins,3)
 }
 // ————— 每帧 —————
 let lastChainHud='',hudCache='',hudKey=''
 function step(dt){
  if(mode!=='play')return
  clk.t+=dt
  if(ev.phase===1)stepEvent(dt)
  else if(chain.active)stepChain(dt)
  else{
   if(clk.next===0){clk.next=clk.t+rint(20,34);clk.chainAt=clk.t+rint(60,90)}
   if(clk.grace>0)clk.grace=max(0,clk.grace-dt)
   if(clk.t>=clk.chainAt&&canStart()&&clk.grace<=0&&typeof landmarks!=='undefined'){
    // 目标链优先于单次事件：先给一段有结构的目标
    if(startChain())return
   }
   if(clk.t>=clk.next&&canStart()&&clk.grace<=0&&!chain.active){
    if(startEvent(pickKind()))clk.next=clk.t+999   // 事件结束后由 endEvent 重排
   }
  }
 }
 function stepEvent(dt){
  ev.t+=dt
  const v=abs(speed)
  if(ev.kind==='speed'){ev.startA+=v*3.6*dt;ev.got=Math.round(ev.startA/max(ev.t,.001))}
  else if(ev.kind==='curves')ev.got=Math.max(0,Math.floor(driftScore-ev.startA))
  else if(ev.kind==='dense')ev.got=max(0,passed-ev.startA)
  else if(ev.kind==='weather'){ev.distance+=max(0,speed)*dt;if(bumps!==ev.startA){endEvent(false);return}ev.got=ev.distance>=120?1:0}
  else if(ev.kind==='crest'){
   const g=road(idx)[2]
   if(ev.startB>0&&g<=0&&ev.got<99)ev.got++    // 坡顶：坡度由升转降
   ev.startB=g
  }
  if(ev.kind==='weather'||ev.kind==='speed'){if(ev.t>=ev.dur)endEvent(ev.got>=ev.need);return}
  if(ev.got>=ev.need){endEvent(true);return}
  if(ev.t>=ev.dur){endEvent(false);return}
 }
 function stepChain(dt){
  chain.t+=dt
  if(chain.force)chain.got=chain.need
  else if(chain.kind==='coin')chain.got=max(0,tour.count-chain.baseA)
  else if(chain.kind==='pass')chain.got=max(0,passed-chain.baseA)
  else if(chain.kind==='drift')chain.got=max(0,Math.floor(driftScore-chain.baseA))
  else if(chain.kind==='crest'){
   const g=road(idx)[2]
   if(chain.baseB>0&&g<=0&&chain.got<99)chain.got++
   chain.baseB=g
  }
  chain.goalT-=dt
  if(chain.got>=chain.need){
   chain.step++
   if(chain.step>=chain.steps){settleChain('done');return}
   beginGoal(chainPlan()[chain.step],chain.step)
   return
  }
  if(chain.goalT<=0)settleChain('timeout')
 }
 // ————— HUD：只在数字变化时重建字符串 —————
 function hudText(){
  const rn=recordName(mapRecordId())
  let key=''
  if(ev.phase===1)key='e'+ev.got+'/'+ev.need+'/'+Math.ceil(ev.dur-ev.t)
  else if(chain.active)key='c'+chain.step+'/'+chain.steps+'/'+chain.kind+'/'+chain.got+'/'+chain.need+'/'+Math.ceil(chain.goalT)
  else key='i'+mapRecordId()
  if(key===hudKey)return hudCache
  hudKey=key
  if(ev.phase===1){
   const left=Math.ceil(ev.dur-ev.t)
   hudCache=ev.kind==='weather'?'无碰撞 120m · '+(ev.got?'已达距离':'行驶中')+' · '+left+' s':ev.label+' · '+ev.got+'/'+ev.need+' '+KINDS[ev.kind].unit+' · '+left+' s'
  }else if(chain.active){
   hudCache='目标 '+(chain.step+1)+'/'+chain.steps+' '+chain.label+' '+chain.got+'/'+chain.need+' · '+Math.ceil(chain.goalT)+' s'
  }else{
   hudCache=rn+' · 自由驾驶'
  }
  return hudCache
 }
 // ————— 档案界面 —————
 function fmt(ms){const d=new Date(ms||0),p=n=>String(n).padStart(2,'0')
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())}
 function openProfile(){
  const dlg=$('profile'),body=$('profileBody')
  if(!dlg||!body)return false
  body.textContent=''
  const row=(k,v)=>{const d=document.createElement('div');d.className='pr-row'
   const a=document.createElement('span');a.textContent=k
   const b=document.createElement('strong');b.textContent=v
   d.append(a,b);body.append(d);return d}
  const h=(t)=>{const d=document.createElement('div');d.className='pr-head';d.textContent=t;body.append(d)}
  h('钱包与总量')
  row('金币',String((typeof garage!=='undefined'&&garage.balance)||0))
  row('完成的目标链',String(store.runs))
  row('已达成小目标',String(store.chain.done))
  row('路况事件成功次数',String(store.events.total))
  if(store.chain.best)row('最佳目标链',store.chain.best.goals+' 项 · '+store.chain.best.score+' 分 · '+fmt(store.chain.best.at))
  h('奖牌（按环线）')
  let any=false
  for(const rk in store.medals){
   const m=store.medals[rk]
   if(!m||(!m.gold&&!m.silver&&!m.bronze))continue
   any=true
   row(recordName(rk),'金 '+m.gold+' · 银 '+m.silver+' · 铜 '+m.bronze)
  }
  if(!any)row('奖牌','还没有 —— 完成一轮目标链即可获得')
  h('路况事件最佳')
  let anyE=false
  for(const k in store.events.best){
   const b=store.events.best[k]
   const parts=k.split(':'),rn2=recordName(parts[0])
   const kn=(KINDS[parts[1]]||{}).label||parts[1]
   row(rn2+' · '+kn, b.score+(KINDS[parts[1]]?KINDS[parts[1]].unit:''))
   anyE=true
  }
  if(!anyE)row('事件','还没有记录')
  h('最近成绩')
  if(!store.recent.length)row('记录','还没有 —— 开一段就会开始记')
  else for(let i=store.recent.length-1;i>=0;i--){
   const r=store.recent[i]
   row(fmt(r.at)+' · '+r.label,(r.win?'完成':'未完成')+' · '+r.score+(r.coins?' · 金币 +'+r.coins:''))
  }
  if(typeof mode!=='undefined'&&mode==='play'){try{show('pause')}catch(e){}}
  if(dlg.showModal&&!dlg.open)dlg.showModal()
  return true
 }
 function initProfile(){
  const btn=$('profileBtn')
  if(btn){btn.disabled=false;btn.onclick=()=>openProfile()}
  const close=$('profileClose')
  if(close)close.onclick=()=>{const d=$('profile');if(d&&d.open)d.close();dirty=true}
  return true
 }
 // ————— 对外 —————
 return {
  step,reset,lap,hudText,openProfile,initProfile,
  get busy(){return busy()},
  get state(){return {ev:{kind:ev.kind,phase:ev.phase,t:+ev.t.toFixed(1),got:ev.got,need:ev.need},
   chain:{active:chain.active,step:chain.step,steps:chain.steps,kind:chain.kind,got:chain.got,need:chain.need},
   clock:+clk.t.toFixed(1),next:+(clk.next-clk.t).toFixed(1)}},
  get profile(){return JSON.parse(JSON.stringify(store))},
  // 调试：固定种子 / 立刻触发 / 立刻开目标链 / 清档案
  ...(DEV?{debugSeed(n){store.salt=(n|0)||1;save();reseed(1);return store.salt},
  debugFire(kind){return startEvent(kind||pickKind())},
  // 取 n 次区域事件抽签（不改变后续抽签），用于验证"同种子可复现"
  debugPick(n){const out=[];for(let i=0;i<(n||5);i++)out.push(pickKind());reseed(1);return out},
  // 测试用：直接把当前目标标为完成（走真实结算路径）
  debugGoal(){
   if(!chain.active)return false
   chain.force=true;chain.goalT=.01
   return true
  },
  debugChain(){return startChain()},
  debugEnd(win){if(ev.phase===1){endEvent(!!win);return true}if(chain.active){settleChain(win?'done':'timeout');return true}return false},
  debugReset(){store=DEF();save();ev.phase=0;chain.active=false;clk.t=0;clk.next=0;clk.chainAt=0;clk.grace=0
   return true},
  get dev(){return DEV}
  }:{})
 }
})()
