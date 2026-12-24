// Long press on the existing 3D/Canvas toggle. No timers, DOM updates or frame history on the default path.
function installDiagnostics(args){
 let meter,stats,stamp=0,samples=[],openTimer,blocked=false
 function enable(enabled){
  if(!enabled){meter?.remove();visual.measure=null;meter=null;return}
  if(!meter){
   meter=document.createElement('div')
   meter.style.cssText='position:fixed;pointer-events:none;white-space:pre-wrap;max-width:calc(100vw - 24px);overflow-wrap:anywhere;bottom:max(6px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:99;background:#071019de;color:#bdf6de;padding:3px 9px;border-radius:4px;font:11px/1.4 monospace'
   document.body.append(meter)
  }
  samples=[];stamp=0;stats=0
  visual.measure=now=>{
   meter.hidden=mode!=='play'||!full
   if(meter.hidden){stamp=0;return}
   if(stamp&&now>stamp){
    samples.push(now-stamp)
    if(samples.length>180)samples.shift()
   }
   stamp=now
   if(now-stats<600||!samples.length)return
   stats=now
   const times=samples.slice().sort((a,b)=>a-b)
   const fps=1000*times.length/times.reduce((sum,n)=>sum+n,0)
   const p95=times[Math.ceil(times.length*.95)-1]
   meter.textContent=visual.tiers[visual.tier]+' '+canvas.width+'×'+canvas.height+'  '+fps.toFixed(1)+' FPS  P95 '+p95.toFixed(1)+' ms  '+visual.calls+' DC'
   if(window.ChijingRenderStatus){
    try{const r=window.ChijingRenderStatus(),c=r.car,d=c.download
     meter.textContent+='\n模型 '+c.actualPath+' '+(c.loaded||c.wanted)+' LOD '+(c.tier??'—')+'/'+c.requestedTier+' '+c.stage+(d?' HTTP '+d.http+' '+d.bytes+'/'+(d.expected??'—'):'')+(c.lastError?'\n'+c.lastError.slice(0,300):'')
    }catch(e){}
   }
  }
 }
 function settings(){
  let box=document.createElement('dialog')
  box.style.cssText='width:min(365px,92vw);padding:20px;border-radius:18px;color:#eaf2ff;background:#0e1a28;border:1px solid #ffffff36;font:14px/2 system-ui;max-height:90dvh;overflow:auto'
  box.innerHTML='<strong style="display:block;color:#ffa662;letter-spacing:2px">CHIJING　/　渲染检查</strong><label>车辆画质　<select style="padding:6px;color:white;background:#25384c;border:0;border-radius:5px"><option>自动</option>'+visual.tiers.map(s=>'<option>'+s+'</option>').join('')+'</select></label><label style="display:block;padding:12px 0"><input type="checkbox"> 记录帧率和帧时间</label><div style="display:flex;justify-content:space-between;gap:8px"><button>车辆检查</button><button>完成</button></div>'
  document.body.append(box)
  const tier=box.querySelector('select'),profile=box.querySelector('input'),[enter,apply]=box.querySelectorAll('button')
  tier.selectedIndex=visual.auto?0:1+visual.tier
  profile.checked=!!meter
  enter.hidden=mode!=='menu'
  function change(){
   // 车辆检查面板改档也要走统一的四档锁定入口，避免绕过锁定改出别的组合。
   const idx=tier.selectedIndex?tier.selectedIndex-1:1
   if(typeof qualityApi!=='undefined'&&qualityApi)qualityApi.apply(idx)
   else{stretch=1;visual.select(idx,false)}
   syncCar3d();enable(profile.checked);box.close()
  }
  apply.onclick=change
  enter.onclick=()=>{change();enable(false);installInspection(true)}
  box.onclose=()=>box.remove()
  box.addEventListener('keydown',e=>e.stopPropagation())
  box.showModal()
 }
 const button=$('quality')
 button.addEventListener('pointerdown',()=>{
  blocked=false;clearTimeout(openTimer)
  openTimer=setTimeout(()=>{blocked=true;settings()},1250)
 })
 for(const ev of ['pointerup','pointerleave','pointercancel'])button.addEventListener(ev,()=>clearTimeout(openTimer))
 button.addEventListener('click',e=>{if(blocked){e.stopImmediatePropagation();blocked=false}},true)
 if(args.get('meter')==='1')enable(true)
}
// Opt-in via ?inspect=1. Never write vehicle selection, paint, race results or unlocks.
function installInspection(forceOpen=false){
 const args=new URLSearchParams(location.search)
 const tier=visual.tiers.indexOf((args.get('quality')||'').toUpperCase())
 if(!forceOpen)installDiagnostics(args)
 if(!forceOpen&&tier!==-1){
  if(typeof qualityApi!=='undefined'&&qualityApi)qualityApi.apply(tier)
  else visual.select(tier,false)
 }
 if((!forceOpen&&args.get('inspect')!=='1')||!full)return
 visual.inspect=true;visual.auto=false
 document.querySelectorAll('dialog[open]').forEach(d=>d.close())
 mode='inspect';view=0;document.body.classList.remove('intro')
 const css=document.createElement('style')
 css.textContent=`
 body>:not(#scene,#lab,#labToggle,script,style){display:none!important}
 #scene{opacity:1!important;display:block!important;touch-action:none;cursor:grab}
 #scene:active{cursor:grabbing}
 #lab,#labToggle{position:fixed;z-index:1000;left:max(14px,env(safe-area-inset-left));color:#f5f7ff;background:#10171ee8;border:1px solid #ffffff30;border-radius:11px;font:13px/1.6 system-ui;letter-spacing:.04em}
 #lab{width:226px;top:58px;max-height:calc(100dvh - 74px);overflow:auto;padding:13px;touch-action:pan-y}
 #labToggle{top:12px;height:36px;padding:0 12px}
 #lab h2{margin:0 0 9px;font:bold italic 15px/1.5 system-ui;letter-spacing:.08em;color:#ffb271}
 #lab label{display:flex;align-items:center;justify-content:space-between;color:#cedae6;margin:6px 0}
 #lab select,#lab input[type=range]{width:137px;min-width:0;font:12px system-ui;border-radius:5px;border:0;background:#293541;color:#fff;padding:5px}
 #lab input{accent-color:#ff8b43;touch-action:none}
 #lab .switch{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}
 #lab p{white-space:pre-line;font:12px/1.7 monospace;color:#abe6e2;margin:8px 0}
 #lab a{color:white}
 `
 document.head.append(css)
 const panel=document.createElement('div'),toggle=document.createElement('button')
 panel.id='lab';toggle.id='labToggle'
 document.body.append(panel,toggle)
 toggle.textContent='隐藏面板　H'
 toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.textContent=panel.hidden?'显示面板　H':'隐藏面板　H'}
 panel.innerHTML='<h2>CHIJING　/　车辆检查</h2>'
 function choice(key,title,values,initial,change){
  const label=document.createElement('label'),sel=document.createElement('select')
  label.textContent=title;sel.id='lab-'+key
  values.forEach((v,i)=>sel.add(new Option(v,i)))
  sel.selectedIndex=initial;sel.onchange=()=>{change(+sel.value);dirty=true}
  label.append(sel);panel.append(label)
  return sel
 }
 const cars=garage.vehicles,paints=[...garage.colors,{name:'钛银',rgb:[.68,.7,.74]}]
 function setPaint(i){visual.paint=paints[i].rgb;visual.finish=paints[i].id==='white'?1:0;finish.selectedIndex=visual.finish}
 function model(i){
  visual.car=cars[i].id
  paint.selectedIndex=paints.findIndex(p=>p.id===cars[i].paint)
  setPaint(paint.selectedIndex)
  car3d.load(visual.car)
 }
 const scenes=[
  ['湖岸 · 秋日','car1',0,0],['山路 · 林间','car1',0,465],['公路 · 夕照','car1',1,42],
  ['九州 · 海底隧道','jiuzhou',0,1890],['南京 · 梧桐','jiuzhou',0,5600],
  ['富士山 · 樱花','fuji',0,190],['雪岭 · 冰湖','xueling',3,4700]
 ]
 function scene(i){
  const [,map,r,pos]=scenes[i]
  if(map!==MAP.id)enterMap(map,{force:true}) // ?inspect=1 开发工具，绕过地图解锁
  useRegion(r);idx=progress=pos;reset(false);traffic=[];speed=spin=turn=0
 }
 choice('car','车型',cars.map(v=>v.name),0,model)
 const paint=choice('paint','车色',paints.map(v=>v.name),0,setPaint)
 const finish=choice('finish','表面',['金属清漆','珠光','哑光'],0,i=>visual.finish=i)
 choice('tier','画质',visual.tiers,visual.tier,i=>{visual.select(i);car3d.load(visual.car)})
 choice('env','环境',scenes.map(s=>s[0]),0,scene)
 choice('sun','主光',['场景光','固定左侧','固定正顶','固定右侧'],0,i=>visual.sun=[null,[-1,.74,.22],[.05,1,.02],[1,.74,.22]][i])
 choice('debug','通道',['完整着色','线框','法线','粗糙度','金属度'],0,i=>visual.debug=i)
 const state={angle:.78,elevation:.17,distance:6.9,target:[0,.66,0],scale:3.45}
 const range=document.createElement('label')
 range.innerHTML='距离<input type="range" min="2.6" max="14" step=".05" value="6.9">'
 const slider=range.firstElementChild
 slider.oninput=()=>state.distance=+slider.value
 const box=document.createElement('div');box.className='switch'
 panel.append(range,box)
 for(const [key,text] of Object.entries({reflections:'反射',shadow:'阴影',post:'后处理',brake:'刹车灯',reverse:'倒车灯'})){
  const label=document.createElement('label'),field=document.createElement('input')
  label.textContent=text;field.type='checkbox';field.checked=visual[key];field.id='lab-'+key
  field.onchange=()=>{visual[key]=field.checked;dirty=true}
  label.append(field);box.append(label)
 }
 const stats=document.createElement('p');panel.append(stats)
 panel.append('拖动旋转，滚轮缩放　')
 const exit=document.createElement('a');exit.href=location.pathname;exit.textContent='退出';panel.append(exit)
 let pointer=null
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointer=[e.clientX,e.clientY]}
 canvas.onpointermove=e=>{
  if(!pointer||!canvas.hasPointerCapture(e.pointerId))return
  state.angle+=(pointer[0]-e.clientX)*.009;state.elevation=clamp(state.elevation+(e.clientY-pointer[1])*.005,-.05,1.36)
  pointer=[e.clientX,e.clientY]
 }
 canvas.onpointerup=canvas.onpointercancel=()=>pointer=null
 canvas.onwheel=e=>{e.preventDefault();slider.value=state.distance=clamp(state.distance*Math.exp(.001*e.deltaY),2.6,14)}
 window.addEventListener('keydown',e=>{e.stopImmediatePropagation();if(e.code==='KeyH')toggle.click()},{capture:true})
 function cameraFor({angle,elevation,distance,target,scale}){
  const [x,y,z]=target,dx=x*cos(yaw)+z*sin(yaw),dz=z*cos(yaw)-x*sin(yaw)
  const dir=[sin(yaw+angle)*cos(elevation),-sin(elevation),cos(yaw+angle)*cos(elevation)]
  const centre=[X+dx,Y+y+dx*gradient[0]+dz*gradient[1],Z+dz]
  return {eye:centre.map((v,k)=>v-distance*dir[k]),dir,scale}
 }
 visual.orbit=state;visual.cameraFor=cameraFor;visual.inspectScene=scene
 let previous=0,mean=0
 visual.inspectionFrame=ms=>{
  if(document.hidden)return
  if(full){car3d.setActive(true);rendererFn(cameraFor(state),0)}
  else rendererFn(camera(0),0)
  const s=car3d.status
  if(previous&&ms>previous)mean=mean?mean*.83+(ms-previous)*.17:ms-previous
  previous=ms
  stats.textContent=!full?'WebGL 暂不可用':s.failed?'模型加载失败 · 已回退':s.loading?'正在载入…':(s.triangles||0).toLocaleString()+' 三角面\n'+visual.calls+' 次绘制 · '+mean.toFixed(1)+' ms/帧'
 }
 scene(0);car3d.setActive(true);model(0)
}
