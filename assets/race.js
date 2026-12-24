// 比赛系统：3-2-1倒计时、检查点、逆行提示、完赛按名次发金币。
const race=(()=>{
 let count=0,check=0,wrongT=0,lastProg=0,finished=false,active=false,finishAt=0,finishAge=0,result=''
 const REWARD=[1500,1000,700,500,350,200]
 // Offline uses simulation time. A matched start keeps a fixed local deadline
 // through dropped frames and background/resume.
 const ORBIT_SECONDS=6,COUNTDOWN_SECONDS=3
 let intro=0,deadline=0,goFired=false,sprintCheck=0
 function start(){
  active=!training&&(!sprint||cup.formal)
  deadline=0
  goFired=false;sprintCheck=0
  intro=training?0:ORBIT_SECONDS
  count=training?0:COUNTDOWN_SECONDS+.6
  if(active&&typeof fx!=='undefined'&&fx.start)fx.start();check=0;wrongT=0;lastProg=progress||0;finished=false;finishAge=0;finishAt=0;result='';if(typeof settlement!=='undefined')settlement.resetRec()}
 function matched(at){deadline=at+(ORBIT_SECONDS+COUNTDOWN_SECONDS)*1000}
 function fireGo(){
  if(goFired)return
  goFired=true
  if(typeof fx!=='undefined'&&fx.celebrate)fx.celebrate(0)
 }
 function step(dt){
  if(deadline){
   const remaining=(deadline-performance.now())/1000
   intro=Math.max(0,remaining-COUNTDOWN_SECONDS)
   count=.6+Math.max(0,Math.min(COUNTDOWN_SECONDS,remaining))
   if(remaining<=0){deadline=0;count=.6;fireGo()}
   return
  }
  if(intro>0){intro=intro<=dt+1e-8?0:intro-dt;return}
  if(!active){
   count=Math.max(0,count-dt)
   if(count<=0.600001)fireGo()
   return
  }
  if(finished){finishAge+=dt;if(finishAge>=6){finished=false;check=0}}
  if(count>0){
   count=Math.max(0,count-dt)
   if(count<=0.600001)fireGo()
   return
  }
  fireGo()
  if(sprint){
   if(typeof cup!=='undefined'&&cup.seconds>0&&typeof elapsed==='number'){
    const scp=Math.floor((elapsed/cup.seconds)*4)
    if(scp>sprintCheck&&scp<4){
     sprintCheck=scp
     if(typeof fx!=='undefined'&&fx.celebrate)fx.celebrate(1)
     try{message('检查点 '+sprintCheck+'/3',1.2)}catch(e){}
    }
   }
   return
  }
  const frac=(typeof progress!=='undefined'&&typeof N!=='undefined')?progress/N:0
  const cp=Math.floor(frac*4)
  if(cp>check){
   check=cp
   if(cp<4&&typeof fx!=='undefined'&&fx.celebrate)fx.celebrate(1)
   try{message('检查点 '+check+'/4',1.2)}catch(e){}
  }
  if(typeof speed!=='undefined'&&speed<-2||(typeof progress!=='undefined'&&progress<lastProg-2)){
   wrongT+=dt;if(wrongT>1.2)try{message('⚠ 逆行！掉头',1)}catch(e){}
  }else wrongT=0
  lastProg=typeof progress!=='undefined'?progress:0
 }
 function onLap(){
  if(!active||finished)return;finished=true;finishAge=0;finishAt=performance.now()
  let pos=1
  try{if(typeof rivals!=='undefined'){rivals.freeze();pos=rivals.position()}}catch(e){}
  const coins=REWARD[Math.min(pos-1,5)]
  if(typeof garage!=='undefined'&&garage.addCoins)garage.addCoins(coins)
  result='第 '+pos+' 名完赛 · 金币 +'+coins
  if(typeof fx!=='undefined'&&typeof fx.finale==='function')fx.finale()
  try{earn(coins,'完赛第'+pos+'名 +'+coins)}catch(e){}
  try{message('🏁 第 '+pos+' 名完赛 · 金币 +'+coins,3.2)}catch(e){}
  if(typeof settlement!=='undefined'){
   try{settlement.showLap({pos,coins})}catch(e){
    window.__settleErr=String(e)
    try{show('result');$('title').textContent='完赛';$('meta').textContent=result}catch(e2){}
   }
  }
 }
 function draw(g,w,h){
  if(intro>0)return
  if(count<=0){
   if(finished&&finishAge<5){
    g.save();g.textAlign='center';g.font='bold '+Math.round(Math.min(w,h)*.045)+'px system-ui';g.fillStyle='#ffdc91';g.shadowColor='#061626';g.shadowBlur=12
    g.fillText('终点 · '+result,w/2,h*.38);g.restore()
   }
   return
  }
  const n=Math.ceil(count-0.600001)
  g.save();g.textAlign='center'
  g.font='bold '+Math.round(min(w,h)*.22)+'px system-ui'
  g.fillStyle=n>0?'#ffcc8b':'#8bf3bd'
  g.shadowColor='rgba(0,0,0,.6)';g.shadowBlur=24
  g.fillText(n>0?String(n):'GO!',w/2,h*.46)
  g.restore();g.textAlign='left'
 }
 return {start,step,onLap,draw,matched,
  get orbiting(){return intro>0},
  get orbitPhase(){return Math.max(0,Math.min(1,1-intro/ORBIT_SECONDS))},
  get phase(){return intro>0?'orbit':count>.600001?'countdown':finished?'finished':'running'},
  get counting(){return intro>0||count>.600001},get left(){return count},get done(){return finished},get finishAt(){return finishAt},get finishAge(){return finishAge}}
})()
