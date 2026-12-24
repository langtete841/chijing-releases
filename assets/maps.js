// 地图配置与"按长度动态加载"的底座。
// 必须在 world.js / journey.js 之前加载：它们读 N（采样点数）与 SAMPLE_M（米/采样）。
//
// 现状：老地图 6400 m / 2 m 采样 = 3200 点；新地图「九州龙行」36 km / 4 m 采样 = 9000 点。
// 采样间距放大是为了让 36 km 的采样点数不至于翻三倍（9000 而不是 18000），
// 车速/圈速/距离的换算全部走 SAMPLE_M，所以换地图后仪表与圈速仍然正确。
const MAPS={
 car1:{id:'car1',name:'湖岸环线',tag:'LAKE 6400',lengthM:6400,sampleM:2,price:0,
  regions:[0,1,2,3],unlocked:true},
 jiuzhou:{id:'jiuzhou',name:'九州龙行',tag:'36 KM · 四城巡游 · 海底隧道',lengthM:36000,sampleM:4,
  price:4000,regions:[0],unlocked:false,
  sections:['广州 · 珠江岸','海底观景隧道','上海 · 天际线','南京 · 秦淮','陕西 · 黄土塬','春节 · 龙行']},
 fuji:{id:'fuji',name:'富士山 · 樱花环线',tag:'16 KM · 樱花 · 鸟居 · 温泉乡 · 五合目',lengthM:16000,sampleM:4,price:4000,regions:[0],unlocked:false,
  sections:['樱花大道','鸟居神社','枫叶温泉乡','五合目登山道']},
 xueling:{id:'xueling',name:'雪域天路',tag:'24 KM · 雪岭 · 雾凇 · 冰湖',lengthM:24000,sampleM:4,price:4000,regions:[3],unlocked:false,
  sections:['雪岭小镇','雾凇林道','云顶高架','冰湖观景']}
}
let MAP=MAPS.car1
let N=MAPS.car1.lengthM/MAPS.car1.sampleM      // 采样点数（老图 3200）
let SAMPLE_M=MAPS.car1.sampleM                  // 米/采样（老图 2）
const MAP_VERSION='1.0.3'
let CHUNKS=Math.ceil(N/50)
const chunkStats={created:0,released:0,peak:0,peaks:[],ms:[],sumMs:0,maxMs:0,wrapReq:0,wrapWarned:false}
let chunkEpoch=0
let lastEpoch=-1
// 36 km 灰盒路线：五段按里程分配，地形起伏只用低频谐波（灰盒阶段不要细节）
const ROUTE_XUELING=[
 {id:'sl', name:'雪岭小镇', from:0,   to:.22, kind:'snow',   flat:.35},
 {id:'fr', name:'雾凇林道', from:.22, to:.50, kind:'frost',  flat:.4},
 {id:'cl', name:'云顶高架', from:.50, to:.75, kind:'city',   flat:.4},
 {id:'ic', name:'冰湖观景', from:.75, to:1,   kind:'snow',   flat:.3}
]
let CUR_ROUTE=null
const ROUTE_FUJI=[
 {id:'sk', name:'樱花大道',   from:0,   to:.28, kind:'sakura', flat:.45},
 {id:'tr', name:'鸟居神社',   from:.28, to:.52, kind:'shrine', flat:.4},
 {id:'on', name:'枫叶温泉乡', from:.52, to:.76, kind:'onsen',  flat:.35},
 {id:'go', name:'五合目登山道',from:.76,to:1,   kind:'alpine', flat:.15}
]

const ROUTE_JIUZHOU=[
 {id:'gz',  name:'广州 · 珠江岸', from:0,   to:.16, kind:'river',    flat:.35},
 {id:'sub', name:'海底观景隧道',   from:.16, to:.30, kind:'tunnel',   flat:1,  depth:-38},
 {id:'sh',  name:'上海 · 天际线',  from:.30, to:.52, kind:'city',     flat:.4},
 {id:'nj',name:'南京 · 秦淮',from:.52,to:.60,kind:'oldtown',flat:.45},
 {id:'plane',name:'南京 · 梧桐大道',from:.60,to:2/3,kind:'avenue',flat:.45},
 {id:'nj',name:'南京 · 秦淮',from:2/3,to:.72,kind:'oldtown',flat:.45},
 {id:'sx',  name:'陕西 · 华山与壶口',  from:.72, to:.92, kind:'loess',    flat:.2},
 {id:'ny',  name:'春节 · 龙行',    from:.92, to:1,   kind:'festival', flat:.3}
]
function sectionAt(frac){
 // 只取一次模再加 1：((x%1)+1)%1 会丢一个 ULP（0.16 → 0.15999999999999992）
 let f=frac%1;if(f<0)f+=1
 const R=CUR_ROUTE||ROUTE_JIUZHOU
 let k=0
 for(let i=0;i<R.length;i++)if(f>=R[i].from)k=i
 return R[k]
}
// 把"采样点数"换到某张地图；返回 {N,sampleM,changed}
function applyMapLength(id){
 const m=MAPS[id]||MAPS.car1
 const want=Math.round(m.lengthM/m.sampleM)
 const changed=(want!==N)||(m.sampleM!==SAMPLE_M)
 MAP=m;N=want;SAMPLE_M=m.sampleM
 CUR_ROUTE=m.id==='fuji'?ROUTE_FUJI:m.id==='xueling'?ROUTE_XUELING:ROUTE_JIUZHOU
 CHUNKS=Math.ceil(N/50);chunkEpoch++
 // 记一笔切图前的峰值，便于核对清空
 chunkStats.peaks.push(chunkStats.peak);chunkStats.peak=0
 return {N,sampleM:SAMPLE_M,changed,map:m.id}
}
// 地图解锁的唯一判定：免费图或已购买（cjMaps1）。所有进入路径都走这里，
// 避免某个入口（地图故事跳转等）忘了校验就能进未解锁地图。
function mapOwned(id){
 const m=MAPS[id]
 if(!m)return false
 if(m.price===0)return true
 try{return !!JSON.parse(localStorage.getItem('cjMaps1')||'{}')[id]}catch(e){return false}
}
// 进入某张地图：换长度 → 重建分段/路线缓存 → 回到起跑点
// 未解锁直接拦截并打开购买介绍；opts.force 仅供 ?inspect=1 开发工具。
function enterMap(id,opts){
 if(!(opts&&opts.force)&&!mapOwned(id)){
  if(typeof mapsui!=='undefined'&&mapsui.showIntro)mapsui.showIntro(id,true)
  return {blocked:true,map:id,price:MAPS[id]?MAPS[id].price:0}
 }
 const r=applyMapLength(id)

 if(typeof rebuildSections==='function')rebuildSections()
 buildTour()
 if(typeof invalidateRoutes==='function')invalidateRoutes()
 if(typeof useRegion==='function')useRegion(MAP.regions[0])
 training=false;sprint=false;sprintSelect=false;dirty=true
 if(typeof reset==='function'){
  reset(true)
  if(typeof $==='function')$('meta').textContent=MAP.name+' · '+(MAP.lengthM/1000).toFixed(2)+' KM'
  if(typeof startCars==='function')startCars()
 }
 return r
}
// 36 km 路线的实测长度（灰盒自检用）
function routeLengthM(){
 let L=0
 for(let i=0;i<N-1;i++){const a=at(i),b=at(i+1);L+=Math.hypot(b[0]-a[0],b[2]-a[2])}
 const a=at(N-1),b=at(0);L+=Math.hypot(b[0]-a[0],b[2]-a[2])
 return L   // makeLoop 已按 SAMPLE_M 生成世界尺度，世界单位 = 米
}
function minimapScale(){return .051*6400/(N*SAMPLE_M)}
// 给 UI / 调试用的地图清单（含价格与是否解锁）
function mapList(){
 return Object.values(MAPS).map(m=>({id:m.id,name:m.name,tag:m.tag,lengthM:m.lengthM,price:m.price,
  unlocked:mapOwned(m.id),regions:m.regions.length}))
}
