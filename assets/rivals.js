// JS版AI对手：5台性格对手，复用现有traffic渲染/碰撞/超车判定。
// 路线=现有赛道采样，弯道预判减速，橡皮筋保持比赛有来有回。
const rivals=(()=>{
 const PRESETS=[
  {id:'chiron',name:'Chiron · 大魔王',top:86,skill:.88,aggro:.6,lane:0},
  {id:'svj',name:'SVJ · 疯牛',top:80,skill:.8,aggro:.95,lane:-3.42},
  {id:'p1',name:'P1 · 电光',top:79,skill:.86,aggro:.7,lane:3.42},
  {id:'apollo',name:'Apollo · 飞船',top:78,skill:.82,aggro:.75,lane:-3.42},
  {id:'gt3',name:'911 · 赛道机器',top:76,skill:.96,aggro:.5,lane:3.42},
  {id:'f8',name:'F8 · 红色闪电',top:78,skill:.85,aggro:.8,lane:0}]
 let list=[]
 const playerMeters=()=>((typeof laps==='number'?laps:0)*N+(typeof progress==='number'?progress:0))*SAMPLE_M
 // B4 uses the same sample and lateral coordinates as carPose.
 let seed=0,origin=0
 function gridPoint(gap,lane){
  if(typeof at!=='function'||typeof road!=='function')return null
  const sample=wrap(idx+gap),i=Math.floor(sample),t=sample-i
  const p=at(i),q=at(i+1),u=road(i),v=road(i+1)
  return [p[0]+(q[0]-p[0])*t+(u[1]+(v[1]-u[1])*t)*lane,
          p[2]+(q[2]-p[2])*t-(u[0]+(v[0]-u[0])*t)*lane]
 }
 const SPACING_M=500
 function gridSlot(i){
  const lane=(i%2?1:-1)*1.8
  const meters=-(i+1)*SPACING_M
  return {lane,meters,gap:meters/SAMPLE_M}
 }
 function start(roundSeed){
  // Named opponents also supply overtaking targets in sprint and practice modes.
  const mine=(typeof garage!=='undefined'&&garage.current)?garage.current.id:''
  const pool=PRESETS.filter(p=>p.id!==mine).slice(0,5)
  order=[];frozen=null;raceTime=0;targetLap=laps+1
  seed=Number.isInteger(roundSeed)?roundSeed:Math.floor(Math.random()*0x100000000)
  origin=playerMeters()
  list=pool.map((p,i)=>{
   const {gap,lane,meters}=gridSlot(i)
   const car={lane,slot:i,stalled:0,escape:0,escapeLane:0,section:-1,path:lane,sample:wrap(idx+gap),speed:0,target:0,gap,
    paint:i%4+1,blocked:false,cool:0,rival:p,prog:playerMeters()+meters,startGap:meters,isRival:true}
   traffic.push(car);return car
  })
 }
 // Three driving lines on one ribbon. Each group splits 2/2/1 and rejoins
 // with lateral clearance. Randomize the permutation only at a new section.
 function drivingLine(c){
  const distance=c.prog-origin
  if(distance<0)return c.slot%2?1.8:-1.8
  const section=Math.floor(distance/360)
  if(section!==c.section){
   let h=Math.imul(seed^section,0x45d9f3b)
   h=Math.imul(h^(h>>>16),0x45d9f3b)>>>0
   c.section=section
   c.path=(((c.slot*(h&1?1:2)+(h>>>1)%3)%3)-1)*3.25
  }
  const d=distance-section*360
  const k=clamp(Math.min(d,360-d)/65,0,1)
  const base=c.slot%2?1.8:-1.8
  return base+(c.path-base)*k*k*(3-2*k)
 }
 function delta(sample,c){
  return (wrap(sample-c.sample+N/2)-N/2)*SAMPLE_M
 }
 function clearLane(c,lane,offset,back=0){
  const g=delta(idx,c)+back
  if(g>=-6&&g<=10&&Math.abs(offset-lane)<2.35)return false
  for(const o of traffic)if(o!==c&&Math.abs(delta(o.sample,c)+back)<=8&&Math.abs(o.lane-lane)<2.35)return false
  return true
 }
 function recover(c,dt,offset){
  if(c.escape>0){
   c.escape=Math.max(0,c.escape-dt)
   return
  }
  c.stalled=c.speed>=0&&c.speed<.5&&c.target>1?c.stalled+dt:0
  if(c.stalled<3-1e-8)return
  c.stalled=0
  for(const lane of [0,-3.25,3.25]){
   if(Math.abs(lane-c.lane)<.8||!clearLane(c,lane,offset))continue
   c.escapeLane=lane;c.escape=2.2;c.cool=Math.max(c.cool,1.1)
   return
  }
  // With both sides occupied, reverse only if the rear is clear.
  const behind=delta(idx,c)
  if(behind<0&&behind>-11&&Math.abs(offset-c.lane)<2.35)return
  for(const other of traffic)if(other!==c&&Math.abs(other.lane-c.lane)<2.35){
   const rear=delta(other.sample,c)
   if(rear<0&&rear>-11)return
  }
  {
   c.escapeLane=c.lane;c.escape=1.6;c.cool=Math.max(c.cool,1.1)
   c.speed=-3
  }
 }
 function step(dt,offset=1.7){
  for(const car of list){
   const p=car.rival
   // 弯道预判：前方曲率越大目标速度越低，skill高刹得晚
   const curve=Math.abs(bend(Math.floor(car.sample)+Math.round(14+p.skill*16)))
   let target=p.top*(1-clamp(curve*1.15,0,.62)*(1.12-p.skill*.35))
   // 橡皮筋：落后加速追赶，领先放一点
   const gapM=car.prog-playerMeters()
   target*=cup.factor*clamp(1-gapM/1300,.82,cup.level===0?1.02:1.09)
   car.target=target
   recover(car,dt,offset)
   const line=drivingLine(car)
   const aim=car.escape>0?car.escapeLane:line
   const next=car.lane+clamp(aim-car.lane,-4*dt,4*dt)
   if(clearLane(car,next,offset)||car.escape>0)car.lane=next
   if(car.escape>1&&car.speed<0)car.target=-3
   // Movement and collision are integrated exactly once by moveCars().
  }
 }
 // All road samples use the same route clock. Keep signed, unwrapped distances.
 let order=[],frozen=null,raceTime=0,targetLap=1
 function remoteMeters(c,previous){
  if(Number.isFinite(c.prog))return c.prog
  const st=typeof multiplayer!=='undefined'&&multiplayer.state
  const snaps=st&&st.remoteCar===c&&st.snaps
  const last=snaps&&snaps[snaps.length-1]
  if(last&&Number.isFinite(last.prog))return last.prog
  const length=N*SAMPLE_M
  const base=Number.isFinite(previous)?previous:playerMeters()
  if(!Number.isFinite(c.sample))return Number.isFinite(c.gap)?playerMeters()+c.gap*SAMPLE_M:base
  const m=c.sample*SAMPLE_M
  return m+(Number.isFinite(c.laps)?c.laps:Math.round((base-m)/length))*length
 }
 function add(car,name){
  order.push({car,name,me:!car,m:undefined,finish:Infinity,crossings:new Map()})
 }
 function update(dt=0){
  if(frozen)return frozen
  if(!order.length){
   add(null,'你')
   for(const c of list)add(c,c.rival.name)
  }
  if(typeof traffic!=='undefined'){
   for(let i=order.length-1;i>=0;i--){
    const c=order[i].car
    if(c&&c.isRemote&&!traffic.includes(c))order.splice(i,1)
   }
   for(const c of traffic)if(c.isRemote){
    let found=false
    for(const r of order)if(r.car===c){found=true;break}
    if(!found)add(c,String(c.remoteName||'联机对手').replace(/你/g,'您'))
   }
  }
  raceTime+=dt
  const length=N*SAMPLE_M
  for(const r of order){
   const c=r.car,prev=r.m
   r.m=!c?playerMeters():c.isRemote?remoteMeters(c,prev):c.prog
   if(!Number.isFinite(r.m))r.m=prev??0
   r.lap=Math.floor(r.m/length)
   r.percent=100*r.m/length
   if(!sprint&&r.lap>=targetLap&&!r.crossings.has(r.lap)){
    const part=r.m>prev?(r.m-r.lap*length)/(r.m-prev):0
    r.crossings.set(r.lap,raceTime-dt*Math.min(1,part))
   }
   r.finish=sprint?Infinity:r.crossings.get(targetLap)??Infinity
  }
  // Stable insertion from the previous order. Never apply the dead band across laps.
  for(let i=1;i<order.length;i++){
   let j=i,r=order[i]
   while(j>0){
    const p=order[j-1]
    const ahead=r.finish!==p.finish?r.finish<p.finish:
     Number.isFinite(r.finish)?false:r.lap!==p.lap?r.lap>p.lap:
     r.m-p.m>=(raceTime===0?Number.EPSILON:.5)
    if(!ahead)break
    order[j]=p;j--
   }
   order[j]=r
  }
  return order
 }
 function freeze(){
  if(!frozen)frozen=update().map(r=>({...r}))
  return frozen
 }
 function resume(){
  if(!frozen)return
  frozen=null;targetLap=laps+1
  for(const r of order)r.crossings.delete(targetLap-1)
 }
 function position(){return update().findIndex(r=>r.me)+1}
 function rank(){
  return update().map((r,i)=>(i+1)+'. '+r.name+' '+r.percent.toFixed(1)+'%')
 }
 function drawRank(g,w,h){
  if(typeof mode!=='undefined'&&mode!=='play')return
  const rows=rank(),compact=h<620||w<1000,row=compact?17:21,width=compact?170:196,x=w-width-16,y=96
  g.save();g.fillStyle='rgba(6,22,38,.86)';g.beginPath();g.roundRect(x,y,width,27+rows.length*row,9);g.fill()
  g.font='bold 12px system-ui';g.fillStyle='#ffcc8b';g.textAlign='left';g.fillText('比赛排名  '+(rows.findIndex(r=>r.includes('你'))+1)+' / '+rows.length,x+10,y+18)
  g.font=(compact?'11':'13')+'px system-ui'
  rows.forEach((r,i)=>{g.fillStyle=r.includes('你')?'#8bf3bd':'#d8e6f2';g.fillText(r,x+10,y+36+i*row,width-20)})
  g.restore()
 }
 return {start,step,rank,update,freeze,resume,position,drawRank,playerMeters,get list(){return list}}
})()
