// A challenge link carries only the score to beat. No account or network leaderboard.
let sprintStart=1620, sprintSection=0, sprintSelect=false
const sprintRecordKey=r=>MAP.id!=='car1'?'cjSprintMap_'+MAP.id:r===0?'jzSprint1':'cjSprintRegion'+r
let sprint=false, rival=0, personal=0, power=100, burst=0, force=0
function meters(){return Math.round(max(0,SAMPLE_M*(progress-(sprint?sprintStart:0))))}
function tally(){return max(0,meters()+passed*150+Math.floor(driftScore)-bumps*100)}
function getBoost(){
 if(mode!=='play'||burst>0)return
 if(power<30){message('漂移或超车补充氮气',1.3);return}
 power-=30;burst=2.65;snd.boost();message('氮气加速',.95)
}
// Local race rewards. No state is written to another vehicle or to the network.
const driveRewards=(()=>{
 let seconds,held,launchWindow,boostTime,chain,lastPass,driftTime,offDrift,earned
 let lastNotice,until,kind,label,fullUntil,lastFull,near,paid,bandStart,bandEnergy
 function reset(){
  seconds=0;held=false;launchWindow=-1;boostTime=0
  chain=driftTime=offDrift=earned=0;lastPass=-Infinity
  lastNotice={};until=fullUntil=0;kind=label='';lastFull=-Infinity
  near=new WeakSet();paid=new WeakMap();bandStart=bandEnergy=0
 }
 reset()
 function notice(type,text){
  if(seconds-(lastNotice[type]??-Infinity)<2){
   if(kind===type&&seconds<until)label=text
   return
  }
  lastNotice[type]=seconds;kind=type;label=text;until=seconds+1.55
 }
 function add(amount){
  const before=power
  power=Math.min(100,power+amount)
  if(before<100&&power===100&&seconds-lastFull>=2){
   lastFull=seconds;fullUntil=seconds+1.5
  }
 }
 function waiting(down){
  held=!!down;launchWindow=.2
 }
 function launch(dt,down,braking){
  seconds+=dt
  if(launchWindow>0&&down&&!held&&!braking){
   boostTime=.5;launchWindow=-1;notice('start','完美发车')
  }
  held=!!down;launchWindow-=dt
  if(!down||braking)boostTime=0
  const impulse=3*Math.min(dt,boostTime)
  boostTime=Math.max(0,boostTime-dt)
  return impulse
 }
 function drift(dt,active,strength){
  if(!active){
   offDrift+=dt
   if(offDrift>=1){driftTime=0;earned=0}
   return
  }
  offDrift=0;driftTime+=dt
  if(burst>0||power>=100)return
  const gain=Math.min(24-earned,dt*(8+Math.min(8,driftTime*3))*strength)
  earned+=gain;add(gain)
 }
 function approach(car,prev,lateral){
  if(!car.isRival||car.isRemote)return
  if(car.gap>0||car.blocked||car.cool>0){near.delete(car);return}
  if(prev>0&&car.gap<=0&&lateral>=1.98&&lateral<=3.1&&speed>car.speed&&speed>0)
   near.add(car)
 }
 function pass(car){
  if(!car.isRival||car.isRemote){add(16);return false}
  const close=near.delete(car)
  if(seconds-(paid.get(car)??-Infinity)<10)return true
  paid.set(car,seconds)
  if(seconds-bandStart>=12){bandStart=seconds;bandEnergy=0}
  const gain=Math.min(60-bandEnergy,close?22:16)
  bandEnergy+=gain;add(gain)
  if(!close)return gain!==16
  chain=seconds-lastPass<=4?chain+1:1;lastPass=seconds
  notice('pass',(gain>0?'近距离超车 +氮气':'近距离超车')+(chain>1?' · 连击 ×'+chain:''))
  return true
 }
 return {reset,waiting,launch,drift,approach,pass,add,
  get text(){return seconds<until?label:''},
  get full(){return seconds<fullUntil&&power>=100}}
})()


function boostStep(dt){
 if(keys.s||flash>.17)burst=0
 burst=max(0,burst-dt)
 force+=((burst>0?1:0)-force)*(1-exp(-dt*7))
 driveRewards.add(dt*.75)
}
function newSprint(targetRegion=region,section=sprintSection){
 if(targetRegion!==region)useRegion(targetRegion)
 cup.begin();sprintSection=section;sprintStart=sections[section];sprintSelect=false
 try{personal=Number(localStorage.getItem(sprintRecordKey(region)))||0}catch{personal=0}
 sprint=true;training=false;reset(true);progress=idx=sprintStart;reset(false);startCars()
 show('play');message(cup.formal?'3 分钟 · 按有效里程排名':rival?'目标  '+rival+' 分':'超车 +150   碰撞 −100',3.2)
}
function initSprint(){
 try{personal=Number(localStorage.getItem(sprintRecordKey(region)))||0}catch{}
 const target=new URLSearchParams(location.search).get('score')
 if(/^\d{1,6}$/.test(target))rival=Number(target)
 const sharedRegion=Number(new URLSearchParams(location.search).get('region'))
 if(rival){
  const params=new URLSearchParams(location.search),slot=Number(params.get('section'))
  const r=atlasRoutes.find(t=>t.id===(params.get('map')||'car1')&&t.region===sharedRegion)
  if(r&&mapsui.owned(r.id)){
   if(MAP.id!==r.id)enterMap(r.id)
   useRegion(r.region)
   if(Number.isInteger(slot)&&slot>=0&&slot<8)sprintSection=slot
  }
 }
 $('sprint').onclick=cup.open;cup.select=()=>{sprintSelect=true;showCareer(false);browse(activeAtlas());$('atlasTitle').textContent=cup.pending===180?'3 分钟正式赛 · 选择起点':'60 秒冲刺 · 选择环线和路段';$('mapHelp').textContent=cup.pending===180?'选择路段，倒计时后发车。按赛道前进距离排名。':'选择环线，再点一个路段开始 60 秒冲刺。各环线成绩分别记录。';$('stages').showModal()}
 $('sprint').disabled=false
 $('share').onclick=()=>shareRun(0)
 $('shareResult').onclick=()=>shareRun(tally())
 $('boost').onclick=getBoost
 $('boost').onpointerdown=e=>{e.preventDefault();getBoost()}
 if(rival){
  $('meta').textContent='好友挑战　·　60 秒超越 '+rival+' 分'
  $('sprint').textContent='接受挑战'
 }else if(personal)$('meta').textContent='七条环线　·　冲刺最佳 '+personal+' 分'
}
async function shareRun(score){
 let link=new URL(location.href);link.search='';link.hash=''
 if(score){link.searchParams.set('score',score);link.searchParams.set('region',region);link.searchParams.set('map',MAP.id);link.searchParams.set('section',sprintSection)}
 const name=atlasRoutes[activeAtlas()].name
 const data={title:'驰境 · '+name,text:score?'我在'+name+'的 60 秒冲刺拿了 '+score+' 分，来挑战！':'一起来'+regions[region].name+'跑山！',url:link.href}
 if(location.hostname==='appassets.androidplatform.net'){
  window.prompt('chijing-score',score?data.text:'来玩《驰境》吧！七条公路，六款超跑，挑战我的 60 秒冲刺纪录。')
  return
 }
 if(navigator.share){
  try{await navigator.share(data);return}catch(e){if(e.name==='AbortError')return}
 }
 try{
  await navigator.clipboard.writeText(link.href)
  const el=$('toast');el.hidden=false;el.textContent=score?'挑战链接已复制':'游戏链接已复制'
  setTimeout(()=>el.hidden=true,2400)
 }catch{window.prompt('复制链接发给朋友',link.href)}
}
function finishSprint(){elapsed=cup.seconds;if(typeof fx!=='undefined'&&fx.finale)fx.finale();if(cup.formal)return cup.finish()
 const score=tally(),record=score>personal
 personal=max(personal,score)
 try{localStorage.setItem(sprintRecordKey(region),personal)}catch{}
 show('result')
 $('title').textContent=score+' 分'
 $('meta').textContent=(rival?(score>rival?'挑战成功':score===rival?'打成平手':'还差 '+(rival-score+1)+' 分'):(record?'个人新纪录':'冲刺完成'))+'　·　最佳 '+personal+' 分'
 $('stats').textContent=meters()+' 米　 超车 '+passed+' 次　 漂移 '+Math.floor(driftScore)+' 分　 碰撞 '+bumps+' 次'+(typeof wonders!=='undefined'?'　 彩蛋奖牌 '+(wonders.eggMedals||0):'')
 $('cta').textContent='再跑一次'
 // 60 秒冲刺也要出排行榜 + 回放（与单圈/正式赛同一套结算弹窗）
 if(typeof settlement!=='undefined')try{
  settlement.showLap({pos:0,coins:0,sprint:true,score:score,label:'冲刺 '+score+' 分',goLabel:'再跑一次'})
 }catch(e){window.__settleErr=String(e)}
}
function energyHud(w,h,px,py,line,txt){
 ctx.save()
 const tint=driveRewards.full?'#ffcf68':power>=30?'#63efff':'#c1cdd9'
 line(px,py,70,2.35,7.07,'#071a2877',5)
 line(px,py,70,2.35,2.35+power*.0472,tint,4)
 for(let j=1;j<=3;j++){let a=2.35+1.416*j;line(px,py,70,a,a+.036,'#102134',5)}
 txt(driveRewards.full?'氮气已满':'N₂O '+Math.floor(power)+'%',px,py+53,13,tint,'center')
 if(sprint){
  const label=cup.formal?'正式赛 · '+cup.name:rival?'目标 '+rival+' 分':'冲刺最佳 '+personal+' 分'
  txt(label,35,w<720?225:153,14,'#a2faff')
 }
 ctx.restore()
}
