// 阶段④：地图封面与锁定、金币购买、首次进入介绍、地图故事重看
//
// 存档纪律（关键）：**地图购买与车辆解锁分开存**
//   cjMaps1  = { jiuzhou: 1 }        地图购买（价格扣 cjCoins1，只扣一次）
//   cjUnlocks1 / chijingGarage        车辆解锁（本文件从不写）
// 关闭窗口/取消购买不扣费；买成功才写 cjMaps1，且先查余额。
const mapsui=(()=>{
 const KEY='cjMaps1', SEEN='cjMapsIntro1'
 const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(e){return {}}}
 const write=o=>{try{localStorage.setItem(KEY,JSON.stringify(o));return true}catch(e){return false}}
 const seen=()=>{try{return JSON.parse(localStorage.getItem(SEEN)||'{}')||{}}catch(e){return {}}}
 const markSeen=id=>{try{const s=seen();s[id]=1;localStorage.setItem(SEEN,JSON.stringify(s))}catch(e){}}
 function owned(id){
  // 与 enterMap 共用 maps.js 的唯一判定，避免两处口径不一致
  return typeof mapOwned==='function'?mapOwned(id):false
 }
 function coins(){try{return (typeof garage!=='undefined'&&garage.balance)|0}catch(e){return 0}}
 // 购买：先验余额 → 扣币 → 再写解锁（顺序保证"关了窗口不扣费、只扣一次"）
 function buy(id){
  const m=MAPS[id]
  if(!m||m.price<=0)return {ok:false,why:'nothing'}
  if(owned(id))return {ok:false,why:'owned'}
  const have=coins()
  if(have<m.price)return {ok:false,why:'poor',need:m.price,have}
  // 必须走真正的扣款入口：addCoins 会把负数钳成 0（那等于白送）
  let paid=false
  try{ paid=!!(typeof garage!=='undefined'&&garage.spend&&garage.spend(m.price)) }catch(e){paid=false}
  if(!paid)return {ok:false,why:'poor',need:m.price,have:coins()}
  const own=read();own[id]=1
  if(!write(own)){
   garage.addCoins(m.price)
   return {ok:false,why:'save'}
  }
  return {ok:true,price:m.price}
 }
 // 封面卡片：锁定态显示价格与"36 KM · 四城巡游 · 海底隧道"，解锁后显示"开始旅程"
 function card(id){
  const m=MAPS[id];if(!m)return null
  const on=owned(id)
  return {id,name:m.name,tag:m.tag||'',lengthKm:+(m.lengthM/1000).toFixed(1),
   price:m.price,locked:!on,cover:on?'play':'lock',
   sub:on?'可以出发':(m.price+' 金币解锁')}
 }
 // 首次进入的介绍窗口：**不自动关闭**，且可以在"地图故事"里重看
 function intro(id){
  const m=MAPS[id];if(!m)return null
  const regs=m.sections||[]
  return {id,name:m.name,
   highlights:id==='fuji'?['沿樱花大道穿过朱红鸟居，在枫叶温泉乡转入五合目登山道。','富士山远景摄影 © Suicasmo · CC BY-SA 4.0 · 游戏内裁切显示','commons.wikimedia.org/wiki/File:View_of_Mount_Fuji_from_Ōwakudani_20211202.jpg','creativecommons.org/licenses/by-sa/4.0/']:id==='xueling'?['从雪岭小镇出发，沿雾凇林道驶上云顶高架，最后抵达冰湖。','冰雪路面抓地力较低，请提前刹车。']:['36 公里 · 四城巡游','海底观景隧道：窗外有鱼群，偶尔会有别的什么',
    '南京 · 沿秦淮河驶进 2.4 公里梧桐大道','华山转过最后一道弯，壶口的水雾迎面而来。','春节终章 · 红蓝烟花齐射，金龙穿过夜空'],
   cars:(typeof garage!=='undefined'&&garage.vehicles?garage.vehicles.map(c=>({name:c.name,
    unlock:c.goals?('成就解锁：'+[c.goals[0]?'完成 '+c.goals[0]+' 项不同挑战':'',c.goals[1]?c.goals[1]+' 条环线获牌':'',c.goals[2]?c.goals[2]+' 条环线金牌':''].filter(Boolean).join(' · ')):'车库内可选'})):[]),
   clues:['雪山之巅，夜空偶尔会醒来。','午夜的后视镜里，有时会多出一束蓝光。',
    '落日沉入海平线前，海面会先呼吸。'],
   firstTime:!seen()[id]}
 }
 // 打开介绍窗口（DOM 由 index.html 里的 #mapIntro 提供）
 function showIntro(id,fromStory){
  const data=intro(id),dlg=$('mapIntro')
  if(!dlg||!data)return false
  const body=$('mapIntroBody')
  if(!body)return false
  body.textContent=''
  const h=t=>{const d=document.createElement('div');d.className='mi-h';d.textContent=t;body.append(d)}
  const p=t=>{const d=document.createElement('div');d.className='mi-p';d.textContent=t;body.append(d)}
  h(data.name+(fromStory?' · 地图故事':''))
  p(MAPS[id].tag+(owned(id)?' · 已解锁':(' · '+MAPS[id].price+' 金币解锁')))
  const status=document.createElement('div');status.className='mi-p';status.setAttribute('role','status')
  const jump=document.createElement('div')
  jump.style.cssText='display:flex;flex-wrap:wrap;gap:7px;margin:12px 0'
  const stops=id==='jiuzhou'?[['广州',0],['广州塔',0,374],['东方明珠',2,3474],['美人鱼',1,1751],['海底隧道',1],['上海',2],['秦淮',3],['梧桐大道',4],['华山',6],['春节金龙',7]]:(MAPS[id].sections||[]).map((name,i)=>[name,i*2])
  for(const [label,slot,sample] of stops){
   const go=document.createElement('button')
   go.type='button';go.className='mi-ok';go.style.cssText='width:auto;padding:9px 14px;margin:0';go.textContent=label
   go.onclick=()=>{
    // 未解锁不能借景点跳转进图：留在介绍页提示先解锁（enterMap 也有同一道拦截）
    if(!owned(id)){status.textContent='这张地图还没解锁，花 '+MAPS[id].price+' 金币解锁后才能进入';return}
    markSeen(id);dlg.close();enterMap(id);choose(slot)
    if(sample){idx=progress=sample;training=true;reset(false);startCars();message(label)}}
   jump.append(go)
  }
  body.append(jump)
  for(const s of data.highlights)p('· '+s)
  if(data.cars.length){h('车辆解锁条件 · 后三辆成就解锁');for(const c of data.cars)p('· '+c.name+'：'+(c.unlock||'车库内查看'))}
  h('彩蛋线索');for(const s of data.clues)p('· '+s)
  status.textContent=owned(id)?'已解锁':('当前金币 '+coins()+' / '+MAPS[id].price)
  body.append(status)
  const btn=document.createElement('button')
  btn.type='button';btn.className='mi-ok';btn.textContent=owned(id)?'选择这张地图':'花 '+MAPS[id].price+' 金币解锁'
  btn.onclick=()=>{
   if(!owned(id)){
    const r=buy(id)
    if(!r.ok){status.textContent=r.why==='poor'?'金币不足，还差 '+(r.need-r.have):'保存失败，请重试';return}
   }
   markSeen(id)
   enterMap(id)
   choose(0)
   try{dlg.close()}catch(e){}
  }
  body.append(btn)
  const close=document.createElement('button')
  close.type='button';close.className='mi-ok';close.textContent='关闭'
  close.onclick=()=>{markSeen(id);try{dlg.close()}catch(e){}}
  body.append(close)
  if(!dlg.open)dlg.showModal()
  return true
 }
 // 购买入口（封面按钮点下去走这里）
 function tap(id){
  const c=card(id);if(!c)return false
  return showIntro(id,false)
 }
 function init(){
  const btn=$('mapsBtn')
  if(btn){btn.disabled=false;btn.textContent='全部地图 · 7 条路线';btn.onclick=()=>{if(typeof welcome!=='undefined')welcome.open();else tap('jiuzhou')}}
  // First visit: show the map, vehicle goals and clues after the loading screen is ready.
  // The visitor must dismiss or choose the dialog; nothing buys itself.
  if(typeof welcome==='undefined'&&!seen().jiuzhou)setTimeout(()=>{if(!$('mapIntro').open&&$('menu')&&!$('menu').hidden)showIntro('jiuzhou',false)},350)
  return true
 }
 return {owned,buy,card,showIntro,tap,init,
  get maps(){return Object.keys(MAPS).map(id=>card(id))},
  get save(){return {maps:read(),seen:seen()}},
  // 调试：清空地图购买（不动车辆解锁）
  debugReset(){try{localStorage.removeItem(KEY);localStorage.removeItem(SEEN)}catch(e){}return true}}
})()
