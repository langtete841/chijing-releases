// Four closed routes share the original two-metre sample clock.
const regions=[
 {name:'九寨秋境',tag:'JIUZHAI VALLEY',roads:titles,lap:'lake6400best'},
 {name:'落日海岸',tag:'AMBER COAST',roads:['灯塔海湾','赤岩回头弯','白帆港口','逐日跨海桥','风车高地','临海隧道','金色沙洲','晚霞栈道'],lap:'cjCoastLap1'},
 {name:'霓虹山城',tag:'NEON RIDGE',roads:['星河大道','雾岭弯道','蓝调外环','星轨高架','观星山顶','光廊隧道','夜雨长街','天际线'],lap:'cjNightLap1'},
 {name:'极光雪岭',tag:'FROST PLATEAU',roads:['初雪高原','冰河直道','霜脊弯道','白桦垭口','雪原风车','寒湖长桥','极光观测台','雪岭终章'],lap:'cjFrostLap1'}
]
let region=0
const circuits=[],panoramas=[],directions=[]
let originalLakeRoute=null
let zoneAt=new Uint8Array(N)
for(let i=0;i<8;i++)zoneAt.fill(i,sections[i],sections[i+1])
// Resample polar curves by arc length so acceleration and gate distances stay unchanged.
// One shape per circuit: the harmonics decide corner rhythm, the elevation curve decides the
// crests. The plateau keeps only low harmonics (long sweepers) and rides high, so the horizon
// opens up and the crests read as open moorland instead of a valley wall.
const SHAPES={
 1:{r:a=>1+.18*sin(2*a)+.086*sin(5*a)+.035*cos(11*a),y:a=>13+6*sin(3*a)+4*cos(5*a),x:1.05,z:.79,shift:true},
 2:{r:a=>1+.14*cos(3*a)+.075*sin(8*a)+.037*cos(13*a),y:a=>28+16*cos(3*a)+8*sin(6*a),x:.88,z:1,shift:false},
 3:{r:a=>1+.12*sin(3*a)+.055*cos(6*a)+.028*sin(15*a),y:a=>34+11*cos(2*a)+6*sin(4*a),x:1.02,z:.92,shift:false}
}
function makeLoop(id){
 const m=N*2,pts=new Float64Array((m+1)*4),shape=MAP.id==='fuji'
  ?{r:a=>1+.11*cos(3*a)+.05*sin(7*a),y:a=>18+9*sin(2*a)+4*cos(5*a),x:1.12,z:.86,shift:false}
  :MAP.id==='xueling'?{r:a=>1+.18*cos(3*a)+.055*sin(7*a),y:a=>72+24*sin(2*a)+12*cos(5*a),x:.91,z:1.08,shift:false}:SHAPES[id]||SHAPES[1]
 let length=0
 for(let i=0;i<=m;i++){
  const a=i*2*PI/m,k=i*4
  const r=shape.r(a)
  pts[k]=cos(a)*r*shape.x
  pts[k+1]=shape.y(a)
  pts[k+2]=sin(a)*r*shape.z
  if(i)length+=hypot(pts[k]-pts[k-4],pts[k+2]-pts[k-2])
  pts[k+3]=length
 }
 const out=[],scale=N*SAMPLE_M/length   // 周界 = N 个采样 × 米/采样
 let j=0
 for(let i=0;i<N;i++){
  const d=i*length/N
  while(pts[j+7]<d)j+=4
  let f=(d-pts[j+3])/(pts[j+7]-pts[j+3])
  const p=new Float32Array(3)
  for(let k=0;k<3;k++)p[k]=(pts[j+k]+f*(pts[j+k+4]-pts[j+k]))*(k===1?1:scale)
  // Put the coastal hairpins inside the drift sectors.
  out[shape.shift?wrap(i-1440):i]=p
 }
 return out
}
function invalidateRoutes(){
 for(let i=0;i<circuits.length;i++)circuits[i]=null
 for(let i=0;i<directions.length;i++)directions[i]=null
 zoneAt=new Uint8Array(N)
 for(let i=0;i<8;i++)zoneAt.fill(i,sections[i],sections[i+1])
 circuits[0]=MAP.id==='car1'&&originalLakeRoute
  ?relief(originalLakeRoute.map(p=>new Float32Array(p)))
  :relief(makeLoop(1))
 route=circuits[0]
}
function useRegion(id){
 if(!originalLakeRoute&&MAP.id==='car1'&&route&&route.length===3200)
  originalLakeRoute=route.map(p=>new Float32Array(p))
 if(!circuits[0])circuits[0]=relief(route)
 if(!circuits[id])circuits[id]=relief(makeLoop(id))
 region=id;route=circuits[id];titles=MAP.id==='jiuzhou'?ROUTE_JIUZHOU.map(s=>s.name):MAP.id==='car1'?regions[id].roads:CUR_ROUTE.flatMap(s=>[s.name,s.name+' · 后段'])
 if(!directions[id]){
  const table=[]
  for(let i=0;i<N;i++){
   const p=at(i-1),q=at(i+1),dx=q[0]-p[0],dz=q[2]-p[2],l=hypot(dx,dz)
   table.push([dx/l,dz/l,(q[1]-p[1])/l])
  }
  directions[id]=table
 }
 best=0
 try{best=Number(localStorage.getItem(MAP.id==='car1'?regions[id].lap:MAP.id==='jiuzhou'?'cjJiuzhouLap1':'cjMapLap_'+MAP.id))||0}catch{}
}
function inTunnel(){return MAP.id==='car1'?sector(idx)===5:MAP.id==='jiuzhou'&&sectionAt(idx/N).id==='sub'}
function nightRoad(){return weather===3||region===2||(region===3&&weather===0&&MAP.id==='car1')}
function regionSky(original){
 if((MAP.id==='fuji'||MAP.id==='xueling')&&typeof alpine!=='undefined')return alpine.sky(MAP.id)
 if(!region)return original
 if(panoramas[region])return panoramas[region]
 const c=document.createElement('canvas'),g=c.getContext('2d'),night=region===2,frost=region===3
 c.width=1536;c.height=512
 let seed=3483
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const sky=g.createLinearGradient(0,0,0,464)
 sky.addColorStop(0,night?'#080e32':frost?'#5f8fb8':'#393d85')
 sky.addColorStop(.5,night?'#362d78':frost?'#b7d3e6':'#ed7871')
 sky.addColorStop(.88,night?'#b95d9d':frost?'#e8f1f7':'#ffce78')
 sky.addColorStop(1,night?'#184465':frost?'#fbfdff':'#ffd693')
 g.fillStyle=sky;g.fillRect(0,0,1536,512)
 const sx=night?580:frost?1082:858,sy=night?275:frost?286:355
 const glow=g.createRadialGradient(sx,sy,12,sx,sy,night?130:355)
 glow.addColorStop(0,night?'#b4eaff99':frost?'#eff9ffcc':'#fff2a8');glow.addColorStop(1,frost?'#dbeaf600':'#fec77600')
 g.fillStyle=glow;g.fillRect(0,0,1536,512)
 g.fillStyle=night?'#d6f8ff':frost?'#ffffff':'#fffbd5';g.beginPath();g.arc(sx,sy,night?19:frost?26:38,0,PI*2);g.fill()
 for(let i=0;i<460;i++){
  g.fillStyle=night?'#eeffff95':frost?'#ffffff18':'#ffedca21'
  g.fillRect(random()*1536,random()*390,night?random()*2:random()*124,random()*2)
 }
 for(let layer=0;layer<4;layer++){
  g.fillStyle=(night?['#493779','#312e65','#202654','#171c42']:frost?['#c3d6e4','#a5bccd','#839fb3','#64808f']:['#bf6b78','#965477','#5f436b','#40355a'])[layer]
  g.beginPath();g.moveTo(0,490)
  for(let x=0;x<=1536;x+=3){
   const u=x*.008+layer*4
   // The plateau skyline is a serrated ridge line: sharper, higher harmonics.
   const crest=frost?(sin(u)+.5*sin(3.1*u)+.34*cos(7.4*u)+.19*sin(17*u))*.9:(sin(u)+.5*sin(2.5*u)+.29*cos(5.2*u)+.1*sin(23*u))
   g.lineTo(x,391+layer*17+(frost?1.5:1)*crest*26+random()*3)
  }
  g.lineTo(1536,490);g.fill()
 }
 if(night)for(let i=0;i<175;i++){
  const x=random()*1536,y=440-random()**2*142,w=9+random()*26
  g.fillStyle=i%2?'#11183c':'#221947';g.fillRect(x,y,w,480-y)
  g.fillStyle=i%3?'#65d6ff':'#ff75b6';g.fillRect(x,y,w,1.8)
  if(i%6===0)g.fillRect(x+w*.5,y-22,1,22)
  for(let a=x+3;a<x+w-2;a+=5)for(let b=y+6;b<458;b+=6)if(random()<.46)g.fillRect(a,b,2,2)
 }
 // Sparse larch silhouettes on the plateau's skyline row.
 if(frost)for(let i=0;i<160;i++){
  const x=random()*1536,y=430-random()*70,w=2+random()*3,h=8+random()*22
  g.fillStyle=i%5?'#3d5568':'#30465a'
  g.beginPath();g.moveTo(x,y-h);g.lineTo(x+w,y);g.lineTo(x-w,y);g.closePath();g.fill()
 }
 g.fillStyle=night?'#091b3e':frost?'#eaf2f8':'#5e425f';g.fillRect(0,456,1536,56)
 panoramas[region]=c
 return c
}
// Keep the legacy numeric record keys; extended routes use their map IDs.
const atlasRoutes=[
 ...regions.map((r,i)=>({...r,id:'car1',key:i,region:i,length:'6.40'})),
 ...['jiuzhou','fuji','xueling'].map(id=>{
  const m=MAPS[id]
  return {id,key:id,region:m.regions[0],name:id==='fuji'?'富士山':m.name,
   tag:m.name,length:(m.lengthM/1000).toFixed(2),lap:id==='jiuzhou'?'cjJiuzhouLap1':'cjMapLap_'+id,
   roads:id==='jiuzhou'?ROUTE_JIUZHOU.map(s=>s.name):m.sections.flatMap(s=>[s,s+' · 后段'])}
 })
]
function activeAtlas(){return atlasRoutes.findIndex(r=>r.id===MAP.id&&r.region===region)}
let browsing=0
// Gentle crests and dips layered onto every circuit. Amplitude stays under 4 m over ~190 m
// of road (≈2–3 % grade), so speed, braking and the 90 Hz model are untouched; only the
// elevation the road, traffic and camera already read from `at(i)[1]` changes.
const RELIEF=[[.17,.030,3.1],[.44,.026,-2.6],[.71,.032,3.5]]
function reliefAt(t){
 let h=0
 for(const [c,w,a] of RELIEF){
  let d=t-c
  d-=Math.round(d)
  const x=d/w
  if(x>-1&&x<1)h+=a*.5*(1+cos(PI*x))
 }
 return h
}
// Applied once per circuit, in sample space, so the loop stays closed at the seam.
function relief(points){
 for(let i=0;i<points.length;i++)points[i][1]+=reliefAt(i/N)
 return points
}
function browse(id){
 browsing=id
 const r=atlasRoutes[id],buttons=$('routes').children
 for(let i=0;i<atlasRoutes.length;i++)$('regions').children[i].setAttribute('aria-pressed',i===id)
 for(let i=0;i<8;i++){
  const e=events[i],record=readBest(r.key,i)
  buttons[i].innerHTML='<b>0'+(i+1)+'</b>'+r.roads[i]+'<small style="color:'+eventColors[e.kind]+'">'+eventNames[e.kind]+' · '+(record?'最佳 '+metric(e.kind,record):'目标 '+metric(e.kind,e.goal))+'</small>'
 }
 const medal=medalName(clamp(readBest(r.key,'medal'),0,3))
 $('roadInfo').textContent=r.tag+'　/　'+r.length+' KM　·　最高 '+readBest(r.key,'points')+' 分　·　收集 '+readBest(r.key,'gems')+'/'+coinTotal+(medal?'　·　'+medal:'')+(r.id==='car1'&&typeof landmarks!=='undefined'?'　·　'+landmarks.line(id):'')
}
function initAtlas(){
 const picker=$('stages')
 regions.forEach((r,i)=>{
  const b=document.createElement('button')
  if(!circuits[i])circuits[i]=relief(makeLoop(i))
  const icon=document.createElement('canvas')
  icon.width=88;icon.height=80
  const brush=icon.getContext('2d')
  brush.translate(44,40);brush.beginPath()
  for(let j=0;j<N;j+=12)brush.lineTo(circuits[i][j][0]*.032,-circuits[i][j][2]*.032)
  brush.closePath();brush.strokeStyle='#ecf6ff';brush.lineWidth=4;brush.stroke()
  brush.fillStyle='#ffad50';brush.beginPath();brush.arc(circuits[i][0][0]*.032,-circuits[i][0][2]*.032,6,0,PI*2);brush.fill()
  b.append(icon,r.name);b.onclick=()=>browse(i)
  $('regions').append(b)
 })
 for(let i=regions.length;i<atlasRoutes.length;i++){
  const r=atlasRoutes[i],b=document.createElement('button')
  b.textContent=r.name+' · '+Number(r.length)+' km';b.onclick=()=>browse(i)
  $('regions').append(b)
 }
 events.forEach((e,i)=>{
  const b=document.createElement('button')
  b.onclick=()=>{const r=atlasRoutes[browsing],run=sprintSelect
   if(!mapsui.owned(r.id)){picker.close();mapsui.showIntro(r.id,true);return}
   picker.close()
   if(MAP.id!==r.id)enterMap(r.id)
   if(region!==r.region)useRegion(r.region)
   if(run)newSprint(r.region,i);else choose(i)}
  $('routes').append(b)
 })
 $('pick').onclick=()=>{sprintSelect=false;showCareer(false);browse(activeAtlas());picker.showModal()}
 $('close').onclick=()=>picker.close()
}

// Career page reads existing keys only on open. No extra save or animation loop.
function careerPage(){
 const target=$('careerGrid')
 target.replaceChildren()
 let completed=0,medals=0
 const accents=['#ffad58','#ff8180','#b198ff','#64e4e5','#ffc675','#f5a3c4','#9acdef']
 atlasRoutes.forEach((r,j)=>{
  const i=r.key
  const tile=document.createElement('article'),heading=document.createElement('h3')
  tile.style.setProperty('--accent',accents[j])
  let lap=0
  try{lap=Number(localStorage.getItem(r.lap))||0}catch{}
  const medal=medalName(readBest(i,'medal')),wins=events.filter(e=>readBest(i,e.i)>0).length
  completed+=wins;if(medal)medals++
  const medalLabel=document.createElement('strong')
  medalLabel.textContent=medal||'未获奖牌'
  heading.append(r.name,medalLabel)
  const line=document.createElement('p')
  line.textContent='最佳圈 '+(lap?timeStr(lap):'—')+'　挑战 '+wins+'/8　星标 '+readBest(i,'gems')+'/'+coinTotal
  const bar=document.createElement('section')
  bar.setAttribute('aria-label','八个路段挑战完成情况')
  for(const e of events){
   const mark=document.createElement('i')
   mark.classList.toggle('earned',readBest(i,e.i)>0)
   bar.append(mark)
  }
  const sites=document.createElement('p')
  for(const site of landmarks.list)if(site.region===i){
   const node=document.createElement('span')
   node.textContent=(site.found?'◆ ':'◇ ')+site.name
   if(site.found)node.className='earned'
   sites.append(node)
  }
  tile.append(heading,line,bar,sites);target.append(tile)
 })
 $('careerTotal').textContent='◆ '+garage.balance+' 金币　·　奖牌 '+medals+'/7　·　挑战 '+completed+'/56　·　地标 '+landmarks.discoveredCount()+'/8'
 $('careerHint').textContent=completed===56?'全部挑战已完成，试着刷新最佳圈速。':'从 01 出发跑完整圈，下一圈可对照个人最佳用时。集齐一条环线的两处地标可获 180 金币。'
}
function showCareer(active){
 $('career').hidden=!active
 for(const el of ['regions','roadInfo','routes','mapHelp'])$(el).hidden=active
 $('careerBtn').textContent=active?'环线地图':'驾驶档案'
 $('atlasTitle').textContent=active?'驾驶档案':sprintSelect?'60 秒冲刺 · 选择环线和路段':'环线地图'
 if(active)careerPage()
 $('stages').scrollTop=0
}
$('careerBtn').onclick=()=>showCareer($('career').hidden)
$('stages').addEventListener('close',()=>{if(!$('stages').open)cup.pending=0;sprintSelect=false;showCareer(false);$('mapHelp').innerHTML=defaultMapHelp})
const defaultMapHelp=$('mapHelp').innerHTML
