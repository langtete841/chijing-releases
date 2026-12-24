// 开局弹窗：可滑动翻页的「地图 / 车辆 / 彩蛋」三页
// · 地图：封面 + 价格 + 「解锁 · N 金币」按钮（用 mapsui.buy 真扣费），已解锁显示「出发」
// · 车辆：缩略图 + 解锁状态/条件，下方是全部涂装与其解锁状态
// · 彩蛋：每个奇遇的名称/稀有度/线索/奖励与「已解锁/未解锁」
const welcome=(()=>{
 let shown=false,inited=false,page=0,msg='',sayT=0
 const MAPDESC={
  car1:{name:'湖岸环线',tag:'4 条环线 · 每条 6.4 KM',icon:'🏞️'},
  jiuzhou:{name:'九州龙行',tag:'36 KM · 四城巡游 · 海底隧道',icon:'🐉'},
  xueling:{name:'雪域天路',tag:'24 KM · 雪岭 · 雾凇 · 冰湖',icon:'❄️'},
  fuji:{name:'富士山 · 樱花环线',tag:'16 KM · 樱花 · 鸟居 · 温泉乡 · 五合目',icon:'🗻'}
 }
 function coins(){try{return (typeof garage!=='undefined'&&garage.balance)|0}catch(e){return 0}}
 function ensureStyle(){
  if(document.getElementById('wlStyle'))return
  const s=document.createElement('style');s.id='wlStyle'
  // 兼容性要点（真机踩过的坑）：
  //  · dvh 在旧版 Android WebView 不认，高度会退化成 auto → 内容被 overflow:hidden 裁掉，
  //    看起来就是“一屏碎字”。所以先写 vh，再用 @supports 覆盖成 dvh。
  //  · 遮罩不要用不透明黑，否则弹窗一出整屏发黑，很像花屏。
  s.textContent=`#welcomeDlg{width:min(560px,94vw);height:min(88vh,640px);max-height:88vh;padding:0;border-radius:16px;background:linear-gradient(160deg,#0e1b2b,#08111b);color:#eaf6ff;border:1px solid #2c4258;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;box-sizing:border-box;touch-action:pan-y}
#welcomeDlg *{touch-action:pan-y}
@supports (height:1dvh){#welcomeDlg{height:min(88dvh,640px);max-height:88dvh}}
#welcomeDlg::backdrop{background:rgba(2,8,15,.55)}
.wl-root{display:flex;flex-direction:column;height:100%;min-height:0}
.wl-head{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:13px 16px 4px;flex:none}
.wl-title{font-weight:700;font-size:17px;letter-spacing:.04em}
.wl-coins{font-size:12px;color:#ffd98a;background:#1a2a3a;border:1px solid #3a5a72;border-radius:999px;padding:4px 10px;white-space:nowrap}
.wl-tabs{display:flex;gap:6px;padding:8px 16px 0;flex:none}
.wl-tab{flex:1;padding:8px 4px;border-radius:10px 10px 0 0;background:#101e2e;color:#9db4c4;border:0;font:600 13px system-ui,"PingFang SC","Microsoft YaHei",sans-serif;white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis}
.wl-tab.on{background:#1d3a55;color:#eaf6ff;box-shadow:inset 0 2px 0 #58a6ff}
.wl-view{flex:1 1 auto;min-height:0;overflow:hidden;touch-action:pan-y;position:relative;border-top:1px solid #1d3348}
.wl-track{display:flex;height:100%;will-change:transform;transition:transform .26s ease}
.wl-page{flex:0 0 100%;width:100%;height:100%;overflow-y:auto;overflow-x:hidden;box-sizing:border-box;padding:10px 14px 12px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y}
.wl-card{display:flex;align-items:center;gap:10px;padding:9px;border-radius:12px;background:#132234;border:1px solid #2c4258;margin-bottom:9px}
.wl-card.on{border-color:#32516b}
@media(max-width:460px){
 .wl-card{gap:8px;padding:8px}
 .wl-poster{width:25vw!important;height:18vw!important}
 .wl-sub{font-size:11px}
 .wl-card .wl-btn{padding:10px}
 .wl-page{padding:9px}
 .wl-tabs{padding:8px 10px 0}
 .wl-name{font-size:13px;gap:4px}
 .wl-msg:empty{display:none}
}
.wl-name{font-weight:700;font-size:14px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.wl-sub{font-size:12px;color:#93aec2;margin-top:3px;line-height:1.45}
.wl-badge{font-size:11px;border-radius:999px;padding:2px 7px;white-space:nowrap;font-weight:600}
.wl-badge.ok{background:#1c3b2b;color:#7fe0a0}
.wl-badge.lock{background:#3b2f1c;color:#ffcf8a}
.wl-badge.info{background:#1d3348;color:#9fd0ff}
.wl-btn{padding:9px 12px;border-radius:9px;font:700 13px system-ui,"PingFang SC","Microsoft YaHei",sans-serif;color:#fff;border:0;white-space:nowrap;flex:none}
.wl-btn.buy{background:#a06a1a}
.wl-btn.go{background:#2b6fd6}
.wl-msg{padding:5px 16px 0;font-size:12px;color:#ffcf8a;min-height:17px;flex:none}
.wl-foot{display:flex;align-items:center;gap:8px;padding:8px 14px 14px;flex:none}
.wl-nav{padding:7px 14px;border-radius:10px;background:#16283a;color:#eaf6ff;border:1px solid #2c4258;font-size:16px;line-height:1.2}
.wl-nav[disabled]{opacity:.3}
.wl-dots{flex:1;display:flex;justify-content:center;gap:6px}
.wl-dot{width:7px;height:7px;border-radius:50%;background:#39536b;border:0;padding:0}
.wl-dot.on{background:#7fc4ff;width:18px;border-radius:4px}
.wl-close{padding:10px 18px;border-radius:10px;background:#2b6fd6;color:#fff;border:0;font:700 14px system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
.wl-sec{font-weight:700;font-size:13px;margin:12px 2px 7px;color:#bfe9ff}
.wl-hint{font-size:11px;color:#7f97a9;padding:0 2px 6px}
.wl-swatch{width:22px;height:22px;border-radius:50%;flex:none;border:2px solid #ffffff33;box-shadow:0 0 0 1px #0006 inset}
.wl-swatch.locked{opacity:.45}
.wl-row{display:flex;align-items:center;gap:9px;padding:6px 2px;font-size:13px}
.wl-row .wl-name{font-weight:600}`
  document.head.append(s)
 }
 function closeDlg(d){
  try{if(d&&typeof d.close==='function'&&d.open){d.close();return true}}catch(e){}
  try{if(d){d.removeAttribute('open');d.style.display='none'}}catch(e){}
  return false
 }
 function showDlg(d){
  try{if(typeof d.showModal==='function'){if(!d.open)d.showModal();return true}}catch(e){}
  // 老版 WebView 没有 <dialog>：退化成固定定位遮罩，保证弹窗可见、可滚动
  try{
   d.setAttribute('open','')
   d.style.position='fixed';d.style.inset='0';d.style.margin='auto'
   d.style.zIndex='9999';d.style.display='block'
   return false
  }catch(e){return false}
 }
 function dialog(){
  ensureStyle()
  let d=document.getElementById('welcomeDlg')
  if(!d){d=document.createElement('dialog');d.id='welcomeDlg';document.body.append(d)}
  return d
 }
 function say(t){
  msg=t
  const d=document.getElementById('welcomeDlg'),el=d&&d.querySelector('.wl-msg')
  if(el)el.textContent=t
  clearTimeout(sayT)
  sayT=setTimeout(()=>{msg='';const e=document.getElementById('welcomeDlg');const m=e&&e.querySelector('.wl-msg');if(m)m.textContent=''},3500)
 }
 // ---------------- 第 1 页：地图 ----------------
 function mapCard(id){
  const m=(typeof MAPS!=='undefined')?MAPS[id]:null
  const d=MAPDESC[id]||{name:id||'地图',tag:'',icon:'🗺️'}
  let on=false;try{on=typeof mapsui!=='undefined'&&mapsui.owned(id)}catch(e){}
  const card=document.createElement('div');card.className='wl-card'+(on?' on':'')
  const img=document.createElement(id==='xueling'||id==='jiuzhou'?'div':'img')
  if(img.tagName==='IMG'){img.alt=d.name;img.src=id==='fuji'?'textures/fuji.jpg':'Range.webp'}
  img.style.cssText='width:124px;height:70px;object-fit:cover;border-radius:9px;flex:none;background:#0b1622'
  if(id==='jiuzhou')img.style.background='url(Cities.png) center 25%/auto 500%'
  if(id==='xueling')img.style.background='url(Vistas.webp) center center/auto 300%'
  img.className='wl-poster'
  const info=document.createElement('div');info.style.cssText='flex:1;min-width:0'
  const name=document.createElement('div');name.className='wl-name'
  name.textContent=d.name
  const badge=document.createElement('span');badge.className='wl-badge '+(on?'ok':'lock');badge.textContent=on?'已解锁':(m?m.price+' 金币':'')
  name.append(badge)
  const sub=document.createElement('div');sub.className='wl-sub';sub.textContent=d.tag
  info.append(name,sub)
  const b=document.createElement('button');b.type='button';b.className='wl-btn '+(on?'go':'buy')
  if(on){
   b.textContent='出发'
   b.onclick=()=>{
    closeDlg(dialog())
    // 九州龙行有赛段概念：直接进已解锁的最高段，而不是只弹一个选段窗
    if(id==='jiuzhou'&&typeof awards!=='undefined'&&typeof awards.applyStage==='function'){
     let top=0;try{top=Math.max(0,awards.unlocked|0)}catch(e){}
     try{if(awards.applyStage(top))return}catch(e){}
    }
    enterMap(id);choose(0)
   }
  }else{
   b.textContent='解锁 · '+(m?m.price:'')+' 金币'
   b.onclick=()=>{
    let r=null;try{r=mapsui.buy(id)}catch(e){}
    if(r&&r.ok){say('已解锁 '+d.name+' · 花费 '+r.price+' 金币');refresh()}
    else if(r&&r.why==='poor')say('金币不足：需要 '+(r.need||'')+'，现有 '+(r.have||0))
    else if(r&&r.why==='owned')refresh()
    else say('解锁失败，请稍后再试')
   }
  }
  if(on){
   const pick=document.createElement('button');pick.type='button'
   pick.textContent='选赛段 ›'
   pick.style.cssText='margin-top:5px;padding:3px 8px;border-radius:7px;background:#16283a;color:#9fd0ff;border:1px solid #2c4258;font:600 11px system-ui,"PingFang SC","Microsoft YaHei",sans-serif'
   pick.onclick=e=>{
    e.stopPropagation()
    closeDlg(dialog())
    try{
     if(id==='car1'){$('pick').click();browse(MAP.id==='car1'?region:0)}
     else if(id==='jiuzhou'&&typeof awards!=='undefined'&&awards.openStage)awards.openStage()
     else if(typeof mapsui!=='undefined'&&mapsui.showIntro)mapsui.showIntro(id,true)
    }catch(_){ }
   }
   info.append(pick)
  }
  card.append(img,info,b)
  return card
 }
 // ---------------- 第 2 页：车辆 + 涂装 ----------------
 // 车辆缩略图：复用车库的软件光栅渲染器（与车库列表同一套网格/涂装），2 倍图。
 // 关键：软件光栅很重，6 张一次性同步画会在手机上卡住主线程（弹窗看起来像卡死/花掉）。
 // 所以先给空画布，再每帧只画一张，画完标记 data-done 不重复。
 const thumbQueue=[]
 let thumbRunning=false
 function pumpThumbs(){
  if(thumbRunning)return
  thumbRunning=true
  const step=()=>{
   const job=thumbQueue.shift()
   if(!job){thumbRunning=false;return}
   try{
    const cs=(garage&&garage.colors)||[]
    const v=job.v
    const paint=(v&&(cs.find(x=>x.id===v.paint)))||cs[0]
    if(v&&paint&&typeof garage.render==='function')garage.render(job.c,v,paint)
    job.c.dataset.done='1'
   }catch(e){}
   requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
 }
 function carThumb(v){
  const c=document.createElement('canvas');c.width=264;c.height=132
  c.style.cssText='width:132px;height:66px;flex:none;border-radius:8px;background:#0b1622'
  c.setAttribute('aria-hidden','true')
  thumbQueue.push({c,v})
  pumpThumbs()
  return c
 }
 function carUnlocked(v){
  try{
   if(garage&&typeof garage.available==='function')return !!garage.available(v)
   if(garage&&typeof garage.isLocked==='function')return !garage.isLocked(v)
  }catch(e){}
  return false
 }
 function carPage(){
  const wrap=document.createElement('div')
  let vs=[];try{vs=(garage&&garage.vehicles)||[]}catch(e){}
  if(!vs.length){wrap.textContent='车辆信息加载中…';return wrap}
  let stats=[0,0,0];try{if(garage&&typeof garage.milestones==='function')stats=garage.milestones()}catch(e){}
  const labels=['不同挑战','获牌环线','金牌环线']
  for(const v of vs){
   const ok=carUnlocked(v)
   const card=document.createElement('div');card.className='wl-card'+(ok?' on':'')
   card.append(carThumb(v))
   const info=document.createElement('div');info.style.cssText='flex:1;min-width:0'
   const name=document.createElement('div');name.className='wl-name'
   name.textContent=v.title?v.title+' '+v.name:v.name
   const badge=document.createElement('span');badge.className='wl-badge '+(ok?'ok':'lock');badge.textContent=ok?'已解锁':'未解锁'
   name.append(badge)
   const sub=document.createElement('div');sub.className='wl-sub'
   if(ok)sub.textContent='可在车库切换驾驶'
   else if(v.goals)sub.textContent='解锁进度　'+v.goals.map((n,i)=>n?labels[i]+' '+Math.min(stats[i]||0,n)+'/'+n:'').filter(Boolean).join('　')
   else sub.textContent='在车库内查看解锁条件'
   info.append(name,sub);card.append(info);wrap.append(card)
  }
  let cs=[];try{cs=(garage&&garage.colors)||[]}catch(e){}
  const unlockedN=cs.filter(c=>{try{return !garage.isLocked(c)}catch(e){return false}}).length
  const h=document.createElement('div');h.className='wl-sec';h.textContent='涂装（'+unlockedN+'/'+cs.length+' 已解锁）';wrap.append(h)
  for(const c of cs){
   let locked=false;try{if(typeof garage.isLocked==='function')locked=garage.isLocked(c)}catch(e){}
   const row=document.createElement('div');row.className='wl-row'
   const sw=document.createElement('span');sw.className='wl-swatch'+(locked?' locked':'');sw.style.background=c.hex||'#888'
   const nm=document.createElement('span');nm.className='wl-name';nm.style.flex='1';nm.textContent=c.name
   const tag=document.createElement('span');tag.className='wl-badge '+(locked?'lock':'ok')
   if(!locked)tag.textContent='已拥有'
   else if(c.wonder)tag.textContent='奇遇限定 · 发现「'+(wonderName(c.wonder))+'」解锁'
   else tag.textContent=(c.cost||0)+' 金币'
   row.append(sw,nm,tag);wrap.append(row)
  }
  return wrap
 }
 function wonderName(id){
  try{if(typeof wonders!=='undefined'&&wonders.list){const w=wonders.list().find(x=>x.id===id);if(w)return w.name}}catch(e){}
  return id==='aurora'?'极光爆发':id==='whale'?'深海巨鲸':id
 }
 // ---------------- 第 3 页：彩蛋 ----------------
 function eggPage(){
  const wrap=document.createElement('div')
  let L=[];try{if(typeof wonders!=='undefined'&&wonders.list)L=wonders.list()}catch(e){}
  const got=L.filter(x=>x.found).length
  const h=document.createElement('div');h.className='wl-sec';h.textContent='彩蛋（已解锁 '+got+'/'+L.length+'）';wrap.append(h)
  const hint=document.createElement('div');hint.className='wl-hint';hint.textContent='在对应地图/路段触发奇遇即可解锁（部分需要夜间或特定天气），解锁后获得涂装或称号。';wrap.append(hint)
  if(!L.length){const p=document.createElement('div');p.className='wl-hint';p.textContent='彩蛋信息加载中…';wrap.append(p);return wrap}
  for(const w of L){
   const card=document.createElement('div');card.className='wl-card'+(w.found?' on':'')
   const info=document.createElement('div');info.style.cssText='flex:1;min-width:0'
   const name=document.createElement('div');name.className='wl-name';name.textContent=(w.found?'✨ ':'🔒 ')+w.name
   const rar=document.createElement('span');rar.className='wl-badge info';rar.textContent=w.rarity||'彩蛋';name.append(rar)
   const clue=document.createElement('div');clue.className='wl-sub';clue.textContent='线索：'+(w.clue||'—')
   const rw=document.createElement('div');rw.className='wl-sub';rw.style.color='#9fd0ff';rw.textContent='奖励：'+(w.reward||'—')
   info.append(name,clue,rw)
   const tag=document.createElement('span');tag.className='wl-badge '+(w.found?'ok':'lock');tag.textContent=w.found?'已解锁':'未解锁'
   card.append(info,tag);wrap.append(card)
  }
  return wrap
 }
 // ---------------- 弹窗骨架与翻页 ----------------
 function counts(){
  let maps=0,mapsAll=0;try{for(const id of Object.keys(MAPS)){const n=MAPS[id].regions.length;mapsAll+=n;if(mapsui.owned(id))maps+=n}}catch(e){}
  let cars=0,carsAll=0;try{for(const v of (garage.vehicles||[])){carsAll++;if(carUnlocked(v))cars++}}catch(e){}
  let eggs=0,eggsAll=0;try{if(typeof wonders!=='undefined'&&wonders.list){const L=wonders.list();eggsAll=L.length;eggs=L.filter(x=>x.found).length}}catch(e){}
  return {maps,mapsAll,cars,carsAll,eggs,eggsAll}
 }
 let track,view,tabs=[],dots=[]
 function setPage(i,animate=true){
  page=Math.max(0,Math.min(2,i|0))
  if(!track)return
  track.style.transition=animate?'transform .26s ease':'none'
  track.style.transform='translateX('+(-page*100)+'%)'
  tabs.forEach((t,k)=>t.classList.toggle('on',k===page))
  dots.forEach((dt,k)=>dt.classList.toggle('on',k===page))
  const pv=document.getElementById('wlPrev'),nx=document.getElementById('wlNext')
  if(pv)pv.disabled=page===0
  if(nx)nx.disabled=page===2
 }
 function wireSwipe(){
  // 注意：全局 * {touch-action:none}，这里必须靠 CSS 的 pan-y 放行纵向滚动。
  // 手势只负责「左右翻页」：竖直方向一律让给浏览器，绝不 preventDefault。
  let sx=0,sy=0,drag=false,axis=''
  view.addEventListener('pointerdown',e=>{
   if(e.pointerType==='mouse'&&e.button!==0)return
   sx=e.clientX;sy=e.clientY;drag=true;axis=''
   track.style.transition='none'
  },{passive:true})
  view.addEventListener('pointermove',e=>{
   if(!drag)return
   const dx=e.clientX-sx,dy=e.clientY-sy
   if(axis==='y')return
   if(!axis){
    if(Math.abs(dx)<10&&Math.abs(dy)<10)return
    // 横向要明显占优才算翻页，否则交给页面滚动
    axis=Math.abs(dx)>Math.abs(dy)*1.2?'x':'y'
    if(axis==='y'){drag=false;track.style.transition='';setPage(page,false);return}
   }
   try{e.preventDefault()}catch(_){}
   const off=(page===0&&dx>0)||(page===2&&dx<0)?dx*.35:dx
   track.style.transform='translateX(calc('+(-page*100)+'% + '+off.toFixed(1)+'px))'
  },{passive:false})
  const end=e=>{
   if(!drag)return
   drag=false
   const dx=(e&&typeof e.clientX==='number')?e.clientX-sx:0
   const w=view.clientWidth||1
   track.style.transition='transform .26s ease'
   if(axis==='x'&&Math.abs(dx)>Math.max(44,w*.16))setPage(page+(dx<0?1:-1))
   else setPage(page,true)
   axis=''
  }
  view.addEventListener('pointerup',end)
  view.addEventListener('pointercancel',()=>end(null))
  view.addEventListener('wheel',e=>{
   if(Math.abs(e.deltaX)>Math.abs(e.deltaY)&&Math.abs(e.deltaX)>24){e.preventDefault();setPage(page+(e.deltaX>0?1:-1))}
  },{passive:false})
 }
 function refresh(){
  const d=dialog(),c=counts()
  d.innerHTML=''
  const root=document.createElement('div');root.className='wl-root'
  // 头部
  const head=document.createElement('div');head.className='wl-head'
  const title=document.createElement('div');title.className='wl-title';title.textContent='出发准备'
  const coin=document.createElement('div');coin.className='wl-coins';coin.textContent='◆ '+coins()+' 金币'
  head.append(title,coin);root.append(head)
  // 标签页
  const tabbar=document.createElement('div');tabbar.className='wl-tabs';tabs=[]
  const labels=['环线 '+c.maps+'/'+c.mapsAll,'车辆 '+c.cars+'/'+c.carsAll,'彩蛋 '+c.eggs+'/'+c.eggsAll]
  labels.forEach((t,k)=>{
   const b=document.createElement('button');b.type='button';b.className='wl-tab';b.textContent=t
   b.onclick=()=>setPage(k);tabs.push(b);tabbar.append(b)
  })
  root.append(tabbar)
  // 浏览器视口 + 轨道
  view=document.createElement('div');view.className='wl-view'
  track=document.createElement('div');track.className='wl-track'
  const pages=[document.createElement('div'),document.createElement('div'),document.createElement('div')]
  pages.forEach(p=>{p.className='wl-page'})
  for(const id of Object.keys(MAPS)){try{pages[0].append(mapCard(id))}catch(e){}}
  try{pages[0].append(Object.assign(document.createElement('div'),{className:'wl-hint',textContent:'发行版 · 共 7 条路线，点击选赛段可指定起点。'}))}catch(e){}
  try{pages[1].append(carPage())}catch(e){pages[1].textContent='车辆信息加载失败'}
  try{pages[2].append(eggPage())}catch(e){pages[2].textContent='彩蛋信息加载失败'}
  pages.forEach(p=>track.append(p))
  view.append(track);root.append(view)
  // 提示行
  const mline=document.createElement('div');mline.className='wl-msg';mline.textContent=msg;root.append(mline)
  // 底部
  const foot=document.createElement('div');foot.className='wl-foot'
  const prev=document.createElement('button');prev.type='button';prev.className='wl-nav';prev.id='wlPrev';prev.textContent='‹';prev.setAttribute('aria-label','上一页');prev.onclick=()=>setPage(page-1)
  const dotsWrap=document.createElement('div');dotsWrap.className='wl-dots';dots=[]
  for(let k=0;k<3;k++){const dt=document.createElement('button');dt.type='button';dt.className='wl-dot';dt.setAttribute('aria-label','第 '+(k+1)+' 页');dt.onclick=()=>setPage(k);dots.push(dt);dotsWrap.append(dt)}
  const next=document.createElement('button');next.type='button';next.className='wl-nav';next.id='wlNext';next.textContent='›';next.setAttribute('aria-label','下一页');next.onclick=()=>setPage(page+1)
  const close=document.createElement('button');close.type='button';close.className='wl-close';close.textContent='关闭';close.onclick=()=>closeDlg(d)
  foot.append(prev,dotsWrap,next,close);root.append(foot)
  d.append(root)
  track.style.transition='none';track.style.transform='translateX('+(-page*100)+'%)'
  wireSwipe();setPage(page,false)
  showDlg(d)
 }
 function open(){page=0;try{refresh();shown=true}catch(e){}}
 function auto(){
  if(shown)return;shown=true
  setTimeout(()=>{
   // load() 慢的时候这个定时器会晚于玩家点「开始」，弹窗就会在游戏里冒出来盖住画面。
   // 已经在驾驶/暂停/结算态就不要再弹。
   try{if(typeof mode!=='undefined'&&mode!=='menu')return}catch(e){}
   try{open()}catch(e){}
  },700)
 }
 function init(){if(inited)return;inited=true;auto();return true}
 return {init,open,refresh}
})()
