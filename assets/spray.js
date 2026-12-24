// 车身喷漆（喷子）：选图案 → 在车身上点一下喷上去 → 可改颜色/大小/角度 → 存档
//
// 数据：chijingSpray = { f8:{p:'flame',u:.5,v:.55,s:1,r:0,tint:'',on:1}, ... }
// 图案：assets/patterns/pattern_*.png（512²，RGBA），运行时读成 ImageData 供软件光栅采样。
// 显示：所有经过 garage.render() 的画面（车库大图 / 车辆列表缩略图 / 行驶 sprite）都会自动带图案。
const spray=(()=>{
 const KEY='chijingSpray'
 const PATTERNS=[
  {id:'stripes',name:'条纹',file:'patterns/pattern_01_stripes.png'},
  {id:'flame',name:'火焰',file:'patterns/pattern_02_flame.png'},
  {id:'lightning',name:'闪电',file:'patterns/pattern_03_lightning.png'},
  {id:'checker',name:'格纹',file:'patterns/pattern_04_checker.png'},
  {id:'starburst',name:'星芒',file:'patterns/pattern_05_starburst.png'},
  {id:'number7',name:'7号',file:'patterns/pattern_06_number7.png'}
 ]
 const TINTS=[
  {id:'',name:'原色',hex:''},
  {id:'gold',name:'金',hex:'#ffcf5c'},
  {id:'white',name:'白',hex:'#f2f6fa'},
  {id:'black',name:'黑',hex:'#1d232b'},
  {id:'red',name:'红',hex:'#ff3b30'},
  {id:'cyan',name:'青',hex:'#6ee7ff'}
 ]
 let store={}
 try{const raw=JSON.parse(localStorage.getItem(KEY)||'null');if(raw&&typeof raw==='object')store=raw}catch(e){store={}}
 const cache={}          // id -> {img,data,w,h,ready}
 let editing=false       // 喷漆面板开着时强制走软件光栅预览，保证所见即所得
 let current=null        // 当前车型 id

 function persist(){try{localStorage.setItem(KEY,JSON.stringify(store))}catch(e){}}
 function def(id){return store[id]||null}
 function ensure(id){
  if(!store[id])store[id]={p:'',u:.5,v:.55,s:1,r:0,tint:'',on:0}
  return store[id]
 }
 function load(pattern){
  const rec=cache[pattern.id]
  if(rec)return rec
  const cv=document.createElement('canvas')
  cv.width=cv.height=512
  const ctx=cv.getContext('2d',{willReadFrequently:true})
  const img=new Image()
  const slot=cache[pattern.id]={img,data:null,w:512,h:512,ready:false}
  img.onload=()=>{
   try{
    ctx.clearRect(0,0,512,512)
    ctx.drawImage(img,0,0,512,512)
    slot.data=ctx.getImageData(0,0,512,512).data
    slot.ready=true
    // 图案到货后重画一次车库大图（如果正开着）
    try{if(typeof garage!=='undefined'&&garage.redraw)garage.redraw()}catch(e){}
   }catch(e){}
  }
  img.onerror=()=>{slot.ready=false}
  img.src=pattern.file
  return slot
 }
 PATTERNS.forEach(load)

 // 该车型是否有启用中的喷漆（cars.js 用它决定要不要走软件光栅预览）
 function active(carId){const d=store[carId];return !!(d&&d.on&&d.p)}
 // 给 cars.js 的 render() 用：返回归一化贴花描述（无图案时返回 null）
 function get(carId){
  const d=store[carId]
  if(!d||!d.on||!d.p)return null
  const pat=PATTERNS.find(x=>x.id===d.p)
  if(!pat)return null
  const slot=cache[pat.id]
  if(!slot||!slot.ready||!slot.data)return null
  const tint=TINTS.find(t=>t.id===d.tint)
  let tr=0,tg=0,tb=0,useTint=false
  if(tint&&tint.hex){
   const n=parseInt(tint.hex.slice(1),16)
   tr=(n>>16)&255;tg=(n>>8)&255;tb=n&255;useTint=true
  }
  return {data:slot.data,w:slot.w,h:slot.h,u:d.u,v:d.v,s:d.s,r:d.r*Math.PI/180,tint:useTint?[tr,tg,tb]:null,op:1}
 }

 // ---------- UI ----------
 function css(){
  if(document.getElementById('sprStyle'))return
  const s=document.createElement('style');s.id='sprStyle'
  s.textContent=`.spr{margin-top:10px;padding:10px 12px;border-radius:12px;background:#121e2b;border:1px solid #2c4258}
.spr-h{display:flex;justify-content:space-between;align-items:center;font:700 13px system-ui,"PingFang SC","Microsoft YaHei",sans-serif;color:#bfe9ff}
.spr-h em{font-style:normal;font-size:11px;color:#8aa7b7}
.spr-pats{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.spr-pats button{width:52px;height:52px;padding:2px;border-radius:9px;background:#0d1925;border:1px solid #2c4258;overflow:hidden}
.spr-pats button img{width:100%;height:100%;object-fit:contain;display:block}
.spr-pats button.on{border-color:#58a6ff;box-shadow:0 0 0 1px #58a6ff inset}
.spr-tints{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}
.spr-tints button{width:26px;height:26px;border-radius:50%;border:2px solid #ffffff30;background:#243244}
.spr-tints button.on{border-color:#58a6ff}
.spr-row{display:flex;align-items:center;gap:8px;margin-top:8px;font:500 11px system-ui;color:#9db4c4}
.spr-row input[type=range]{flex:1;min-width:60px}
.spr-actions{display:flex;gap:8px;margin-top:9px}
.spr-actions button{flex:1;padding:8px;border-radius:9px;border:0;font:700 12px system-ui;color:#fff;background:#1d3a55}
.spr-actions button.danger{background:#5a2530}
.spr-hint{margin-top:7px;font:500 11px system-ui;color:#8aa7b7;line-height:1.5}
.spr.on #garageHero{cursor:crosshair}`
  document.head.append(s)
 }
 function panel(){
  let p=document.getElementById('garageSpray')
  if(p)return p
  const dlg=document.getElementById('garage')
  if(!dlg)return null
  const anchor=dlg.querySelector('.garage-finish')||dlg.querySelector('footer')
  css()
  p=document.createElement('div');p.id='garageSpray';p.className='spr'
  p.innerHTML='<div class="spr-h"><span>喷漆 / SPRAY</span><em id="sprState">选图案</em></div>'
   +'<div class="spr-pats" id="sprPats"></div>'
   +'<div class="spr-row"><span>颜色</span><div class="spr-tints" id="sprTints" style="margin:0"></div></div>'
   +'<div class="spr-row"><span>大小</span><input id="sprSize" type="range" min="30" max="210" value="100"><b id="sprSizeV" style="width:34px;text-align:right">100</b></div>'
   +'<div class="spr-row"><span>角度</span><input id="sprRot" type="range" min="-180" max="180" value="0"><b id="sprRotV" style="width:34px;text-align:right">0</b></div>'
   +'<div class="spr-actions"><button id="sprClear" class="danger">清除图案</button><button id="sprOff">收起</button></div>'
   +'<div class="spr-hint">在左侧车身上点一下就把图案喷到那里；拖动可移动。喷漆时会切到软件预览，保证所见即所得。</div>'
  if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(p,anchor.nextSibling)
  else dlg.append(p)
  // 图案按钮
  const pats=p.querySelector('#sprPats')
  PATTERNS.forEach(pt=>{
   const b=document.createElement('button');b.type='button';b.dataset.pat=pt.id
   b.title=pt.name;b.setAttribute('aria-label','图案 '+pt.name)
   const im=document.createElement('img');im.src=pt.file;im.alt=pt.name
   b.append(im)
   b.onclick=()=>{pick(pt.id)}
   pats.append(b)
  })
  const tints=p.querySelector('#sprTints')
  TINTS.forEach(t=>{
   const b=document.createElement('button');b.type='button';b.dataset.tint=t.id;b.title=t.name
   b.style.background=t.hex||'linear-gradient(135deg,#ff8c1b,#35bce4,#b5ed18)'
   b.onclick=()=>{const d=ensure(current);d.tint=t.id;persist();sync();redraw()}
   tints.append(b)
  })
  p.querySelector('#sprSize').oninput=e=>{
   const d=ensure(current);d.s=+e.target.value/100
   p.querySelector('#sprSizeV').textContent=e.target.value
   persist();redraw()
  }
  p.querySelector('#sprRot').oninput=e=>{
   const d=ensure(current);d.r=+e.target.value
   p.querySelector('#sprRotV').textContent=e.target.value
   persist();redraw()
  }
  p.querySelector('#sprClear').onclick=()=>{
   const d=ensure(current);d.p='';d.on=0;persist();sync();redraw()
  }
  p.querySelector('#sprOff').onclick=()=>{
   editing=false
   document.getElementById('garage').classList.remove('on')
   p.querySelector('#sprState').textContent='已收起'
   redraw()
  }
  bindHeroPointer()
  return p
 }
 function pick(patId){
  const d=ensure(current)
  if(d.p===patId&&d.on){d.on=0}
  else{d.p=patId;d.on=1}
  editing=true
  document.getElementById('garage').classList.add('on')
  persist();sync();redraw()
 }
 function sync(){
  try{if(typeof garage!=='undefined'&&garage.displayId)current=garage.displayId}catch(e){}
  const p=document.getElementById('garageSpray')
  if(!p||!current)return
  const d=def(current)||{p:'',u:.5,v:.55,s:1,r:0,tint:'',on:0}
  p.querySelectorAll('[data-pat]').forEach(b=>b.classList.toggle('on',b.dataset.pat===d.p&&!!d.on))
  p.querySelectorAll('[data-tint]').forEach(b=>b.classList.toggle('on',b.dataset.tint===(d.tint||'')))
  p.querySelector('#sprSize').value=Math.round((d.s||1)*100)
  p.querySelector('#sprSizeV').textContent=Math.round((d.s||1)*100)
  p.querySelector('#sprRot').value=d.r||0
  p.querySelector('#sprRotV').textContent=d.r||0
  const st=p.querySelector('#sprState')
  if(st)st.textContent=d.on&&d.p?('已喷 · '+(PATTERNS.find(x=>x.id===d.p)||{}).name):'未喷'
 }
 function redraw(){
  // 喷漆时直接软件光栅画车库大图：所见即所得，也不依赖 car3d/照片缓存。
  try{
   const hero=document.getElementById('garageHero')
   const wantPaint=editing||(typeof garage!=='undefined'&&garage.displayId&&active(garage.displayId))
   if(hero&&wantPaint&&typeof garage!=='undefined'&&garage.render&&garage.current&&garage.paint){
    if(!hero.width){hero.width=900;hero.height=450}
    garage.render(hero,garage.current,garage.paint)
    return
   }
  }catch(e){}
  try{if(typeof garage!=='undefined'&&garage.redraw)garage.redraw()}catch(e){}
 }
 // 点车身定位：把画布坐标反算成车身归一化 (u,v)
 function bindHeroPointer(){
  const hero=document.getElementById('garageHero')
  if(!hero||hero.dataset.sprBound==='1')return
  hero.dataset.sprBound='1'
  let dragging=false
  const place=e=>{
   const bb=window.__carBBox
   if(!bb||!current)return false
   const r=hero.getBoundingClientRect()
   const px=(e.clientX-r.left)*(hero.width/r.width)
   const py=(e.clientY-r.top)*(hero.height/r.height)
   const span=bb.right-bb.left,hspan=bb.high-bb.low
   if(!span||!hspan)return false
   let u=((px-bb.ox)/bb.scale-bb.left)/span
   let v=((bb.oy-py)/bb.scale-bb.low)/hspan
   u=Math.max(-.15,Math.min(1.15,u));v=Math.max(-.15,Math.min(1.15,v))
   const d=ensure(current)
   if(!d.p){return false}          // 没选图案就只移动视角
   d.u=+u.toFixed(3);d.v=+v.toFixed(3);d.on=1
   editing=true
   persist();redraw()
   return true
  }
  hero.addEventListener('pointerdown',e=>{
   if(!def(current)||!(def(current)||{}).p)return
   dragging=true
   try{hero.setPointerCapture(e.pointerId)}catch(_){}
   if(place(e)){e.preventDefault();e.stopPropagation()}
  },true)
  hero.addEventListener('pointermove',e=>{
   if(!dragging)return
   if(place(e)){e.preventDefault();e.stopPropagation()}
  },true)
  hero.addEventListener('pointerup',e=>{
   if(!dragging)return
   dragging=false
   try{hero.releasePointerCapture(e.pointerId)}catch(_){}
   e.stopPropagation()
  },true)
 }
 function init(){
  if(typeof garage==='undefined')return false
  try{current=garage.current.id}catch(e){}
  panel();sync()
  // 换车时同步到新车
  const btn=document.getElementById('garageButton')
  if(btn&&btn.dataset.sprBound!=='1'){
   btn.dataset.sprBound='1'
   const prev=btn.onclick
   btn.onclick=e=>{
    if(prev)prev.call(btn,e)
    setTimeout(()=>{try{current=garage.current.id}catch(_){};panel();sync()},30)
   }
  }
  return true
 }
 return {init,get,active,redraw,sync,PATTERNS,TINTS,
  get editing(){return editing},
  setCar(id){current=id;sync()},
  get state(){return JSON.parse(JSON.stringify(store))},
  toggle(){const d=ensure(current);d.on=d.on?0:1;persist();sync();redraw()}}
})()
