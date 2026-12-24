// 完赛结算：排行榜弹窗 + 优秀操作回放。
// 录制：比赛时以 10Hz 记录玩家轨迹帧（位置/朝向/速度/漂移/氮气），
// 完赛后按超车、漂移、氮气、极速挑高光片段，回放时把状态写回全局变量，
// 复用原渲染与 4 个视角（跟车/驾驶舱/高位/低斜后45°）多视角观看。
const settlement=(()=>{
 const VIEW_NAMES=['跟车视角','驾驶舱','高位跟车','低斜后45°']
 let frames=[],events=[],prevPassed=0,prevElapsed=0,recAcc=0,topSpeed=0
 let clips=[],clipIdx=0,clipT=0,playing=false,rate=1
 let state='idle' // idle | board | replay
 let saved=null,onExitReplay=null,boardInfo=null,showTimer=0

 const css=document.createElement('style')
 css.textContent=[
  '#settle{position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;background:#01081266;animation:settleIn .28s ease-out both}',
  '@keyframes settleIn{from{opacity:0}to{opacity:1}}',
  '#settleCard{animation:settleCardIn .34s cubic-bezier(.2,.8,.3,1) both}',
  '@keyframes settleCardIn{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}',
  '@media(prefers-reduced-motion:reduce){#settle,#settleCard{animation:none}}',
  '#settle[hidden],#replayBar[hidden]{display:none!important}',
  '#settleCard{width:min(520px,94vw);max-height:94dvh;overflow:auto;background:linear-gradient(133deg,#152c40f5,#07121ef5 74%);color:#eef7ff;border:1px solid #638599;border-radius:17px;padding:18px 22px;font:15px system-ui;touch-action:pan-y}',
  '#settleCard h2{margin:0 0 4px;font-size:24px;color:#ffd195}',
  '#settleCard .sub{color:#b4d1df;margin:0 0 10px;font-size:13px}',
  '#settleCard table{border-collapse:collapse;width:100%;font-size:14px}',
  '#settleCard td{padding:6px 2px;border-bottom:1px solid #ffffff20}',
  '#settleCard td:last-child{text-align:right;color:#cfe2f0}',
  '#settleCard tr.mine{color:#67e8ff;font-weight:700}',
  '#settleCard tr:first-child td:first-child{color:#ffc35f}',
  '#settleStats{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 4px}',
  '#settleStats span{background:#ffffff14;border:1px solid #ffffff2a;border-radius:9px;padding:6px 10px;font-size:13px}',
  '#settleBtns{display:flex;gap:8px;margin-top:14px}',
  '#settleBtns button{flex:1;min-height:44px;border-radius:9px;font:bold 15px system-ui}',
  '#settleReplay{background:linear-gradient(105deg,#ffb049,#ff7927);color:#171c24;border:0}',
  '#settleGo{background:#213c50;border:1px solid #537388;color:white}',
  '#replayBar{position:fixed;z-index:40;left:50%;transform:translateX(-50%);bottom:max(12px,env(safe-area-inset-bottom));width:min(860px,96vw);background:#07121ee8;border:1px solid #638599;border-radius:14px;padding:10px 14px;color:#eef7ff;font:14px system-ui}',
  '#replayTop{display:flex;align-items:center;gap:10px}',
  '#replayTitle{font-weight:800;color:#ffd195;white-space:nowrap}',
  '#replayProg{flex:1;height:6px;background:#ffffff2a;border-radius:3px;overflow:hidden}',
  '#replayProg i{display:block;height:100%;width:0;background:#ff9a3c}',
  '#replayBtns{display:flex;gap:7px;margin-top:9px;flex-wrap:wrap}',
  '#replayBtns button{flex:1;min-width:76px;min-height:40px;border-radius:8px;background:#213c50;border:1px solid #537388;color:white;font:bold 14px system-ui;padding:0 6px}',
  '#replayBtns button.go{background:linear-gradient(105deg,#ffb049,#ff7927);color:#171c24;border:0}',
  '@media(max-height:430px){#settleCard{padding:12px 16px}#settleCard td{padding:4px 2px}#settleCard h2{font-size:20px}}',
  '#medalWall{width:min(740px,94vw);max-height:calc(100dvh - 36px);padding:20px 22px;color:#eef7ff;background:linear-gradient(155deg,#182436f7,#09121efa 72%);border:1px solid #ffd26b88;border-radius:18px;overflow:auto;touch-action:pan-y;font:14px system-ui;box-shadow:0 24px 90px #000b}',
  '#medalWall::backdrop{background:#040d18d6;backdrop-filter:blur(6px)}',
  '#medalWall header{display:flex;align-items:center;justify-content:space-between;gap:10px;position:sticky;top:0;background:#111d2bf2;padding:2px 0 10px;z-index:2;border-bottom:1px solid #ffd26b33}',
  '#medalWall header span{font:800 18px system-ui;color:#ffd56b;letter-spacing:.08em}',
  '#medalWall header button{height:34px;padding:0 14px;border-radius:9px;background:#20364b;border:1px solid #6c8da3;color:#fff;font:600 13px system-ui}',
  '#mwSummary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:14px 0}',
  '@media(max-width:560px){#mwSummary{grid-template-columns:repeat(2,minmax(0,1fr))}}',
  '.mw-tier{border-radius:13px;padding:12px 10px;text-align:center;background:#ffffff0a;border:1px solid #ffffff22}',
  '.mw-tier.gold{border-color:#ffd26b88;background:linear-gradient(160deg,#5a3e0d55,#182230)}',
  '.mw-tier.silver{border-color:#d4e2f088;background:linear-gradient(160deg,#3d4d5e55,#14202e)}',
  '.mw-tier.bronze{border-color:#e09a6388;background:linear-gradient(160deg,#5c321455,#151f2b)}',
  '.mw-tier.egg{border-color:#c68bff88;background:linear-gradient(160deg,#3c1f5c66,#141b2c)}',
  '.mw-icon{display:block;width:44px;height:44px;margin:0 auto 6px}',
  '.mw-count{font:800 28px/1.1 system-ui;color:#fff}',
  '.mw-label{font:700 13px system-ui;margin-top:2px;color:#e6f1fa}',
  '.mw-sub{font:500 11px system-ui;color:#9eb8cb;margin-top:3px}',
  '.mw-sec{margin:16px 0 8px;font:700 12px system-ui;letter-spacing:.12em;color:#ffd56b}',
  '.mw-how{display:grid;gap:7px;margin-bottom:10px}',
  '.mw-how div{padding:8px 11px;border-radius:10px;background:#ffffff09;border-left:3px solid #ffd26b;font:500 12.5px/1.55 system-ui;color:#d6e6f2}',
  '.mw-how div.silver{border-color:#c9d8e8}.mw-how div.bronze{border-color:#d98c54}.mw-how div.egg{border-color:#c68bff}',
  '.mw-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
  '@media(max-width:540px){.mw-grid{grid-template-columns:1fr}}',
  '.mw-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 11px;border-radius:10px;background:#ffffff07;border:1px solid #ffffff1a;font:500 12.5px system-ui}',
  '.mw-item strong{font-weight:700;color:#fff}.mw-item span{color:#9eb8cb;font-size:12px}',
  '.mw-item.on{border-color:#ffd26b66;background:#ffd26b14}.mw-item.on span{color:#ffd982}',
  '.mw-item.egg-on{border-color:#c68bff66;background:#c68bff14}.mw-item.egg-on span{color:#e1beff}'
 ].join('')
 document.head.append(css)
 const root=document.createElement('div');root.id='settle';root.hidden=true
 root.innerHTML='<div id="settleCard"><h2 id="settleTitle">完赛</h2><p class="sub" id="settleSub"></p><table id="settleTable"></table><div id="settleStats"></div><div id="settleBtns"><button id="settleReplay">▶ 优秀操作回放</button><button id="settleAgain" hidden>再来一局</button><button id="settleGo">继续下一圈</button></div></div>'
 document.body.append(root)
 const bar=document.createElement('div');bar.id='replayBar';bar.hidden=true
 bar.innerHTML='<div id="replayTop"><span id="replayTitle">回放</span><div id="replayProg"><i></i></div><span id="replayClock">0.0s</span></div><div id="replayBtns"><button id="rpPrev">⏮ 上一段</button><button id="rpPlay" class="go">⏸ 暂停</button><button id="rpNext">下一段 ⏭</button><button id="rpView">视角 · 跟车视角</button><button id="rpRate">慢放 0.5×</button><button id="rpExit">退出回放</button></div>'
 document.body.append(bar)
 const wall=document.createElement('dialog');wall.id='medalWall'
 wall.setAttribute('aria-labelledby','mwTitle')
 wall.innerHTML='<header><span id="mwTitle">🏅 勋章墙 / MEDAL WALL</span><button id="mwClose" type="button">返回</button></header><div id="mwSummary"></div><div class="mw-sec">奖牌获得方式</div><div class="mw-how"><div><strong>🥇 金牌：</strong>单圈零碰撞 + 干净超车 ≥ 8 次 + 漂移 ≥ 500 分，且每 6.4 公里限时 165 秒；或在目标链达成金牌评价。</div><div class="silver"><strong>🥈 银牌：</strong>单圈零碰撞 + 干净超车 ≥ 8 次 + 漂移 ≥ 200 分（未达金牌条件）；或在目标链达成银牌评价。</div><div class="bronze"><strong>🥉 铜牌：</strong>单圈干净超车 ≥ 8 次即可获得；或在目标链完成基础目标。</div><div class="egg"><strong>🥚 彩蛋奖牌：</strong>每局驾驶 60 秒内必触发一次秘境彩蛋（极光/巨鲸/UFO/幽灵车/另一个自己），每次触发奖励 1 枚彩蛋奖牌并永久累计。</div></div><div class="mw-sec">环线奖牌进度</div><div class="mw-grid" id="mwRoutes"></div><div class="mw-sec">彩蛋奖牌记录</div><div class="mw-grid" id="mwEggs"></div>'
 document.body.append(wall)
 const el=id=>document.getElementById(id)

 // ---------- 录制 ----------
 function resetRec(){frames=[];events=[];prevPassed=typeof passed==='number'?passed:0;prevElapsed=0;recAcc=0;topSpeed=0}
 function record(dt){
  if(state!=='idle')return
  if(typeof elapsed!=='number'||typeof X!=='number')return
  if(elapsed+0.01<prevElapsed)resetRec() // 新一圈/重开：清掉上一段
  prevElapsed=elapsed
  if(typeof speed==='number')topSpeed=Math.max(topSpeed,Math.abs(speed))
  if(typeof passed==='number'&&passed>prevPassed){events.push({t:elapsed,kind:'overtake',score:3});prevPassed=passed}
  recAcc+=dt
  if(recAcc<0.1)return
  recAcc=0
  frames.push([elapsed,X,Y,Z,yaw,course,heading,speed,idx,progress,
   typeof slip==='number'?slip:0,typeof force==='number'?force:0,
   gradient?gradient[0]:0,gradient?gradient[1]:0])
  if(frames.length>3600)frames.splice(0,600) // 最长保留约 6 分钟
 }

 // ---------- 高光挑选 ----------
 function pickHighlights(fs,ev){
  if(!fs||fs.length<20)return []  // 短局（不足 2 秒）由 showLap 的兜底片段接管
  const t0=fs[0][0],t1=fs[fs.length-1][0]
  const cand=[]
  for(const e of ev||[])cand.push({t:e.t,label:'干净超车',score:e.score||3})
  let driftBest=null,boostBest=null,speedBest=null
  for(const f of fs){
   if(f[10]>.32&&Math.abs(f[7])>14&&(!driftBest||f[10]*Math.abs(f[7])>driftBest.v))driftBest={t:f[0],v:f[10]*Math.abs(f[7])}
   if(f[11]>.45&&(!boostBest||f[11]>boostBest.v))boostBest={t:f[0],v:f[11]}
   if(!speedBest||Math.abs(f[7])>speedBest.v)speedBest={t:f[0],v:Math.abs(f[7])}
  }
  if(driftBest)cand.push({t:driftBest.t,label:'漂移过弯',score:2.6})
  if(boostBest)cand.push({t:boostBest.t,label:'氮气冲刺',score:2.2})
  if(speedBest&&speedBest.v>30)cand.push({t:speedBest.t,label:'极速 '+Math.round(speedBest.v*3.6)+' km/h',score:2})
  cand.push({t:t1-1,label:'冲线时刻',score:1.8})
  cand.sort((a,b)=>b.score-a.score)
  const picked=[]
  for(const c of cand){
   if(picked.length>=3)break
   if(picked.some(p=>Math.abs(p.t-c.t)<9))continue
   picked.push(c)
  }
  picked.sort((a,b)=>a.t-b.t)
  return picked.map(c=>({label:c.label,
   start:Math.max(t0,c.t-3),end:Math.min(t1,c.t+4)}))
   .filter(c=>c.end-c.start>=2)
 }

 // ---------- 排行榜 ----------
 function lapRows(lapTime){
  const rows=typeof rivals!=='undefined'?rivals.freeze():[]
  const me=rows.find(r=>r.me)||{m:0}
  return rows.map(r=>{
   const gapM=(r.m||0)-(me.m||0),v=Math.max(12,Math.abs(r.car?.speed||20))
   const result=r.me?timeStr(lapTime):Number.isFinite(r.finish)?
    timeStr(Math.max(0,lapTime+r.finish-me.finish))+' · 已完赛':
    '+'+(Math.abs(gapM)/v).toFixed(1)+'s · 差 '+Math.round(Math.abs(gapM))+'m'
   return {name:r.name,me:r.me,gapM:gapM,result}
  })
 }
 function showBoard(info){
  boardInfo=info;state='board'
  el('settleTitle').textContent=info.title||('🏁 第 '+info.pos+' 名完赛')
  el('settleSub').textContent=info.sub||''
  const table=el('settleTable');table.innerHTML=''
  info.rows.forEach((r,i)=>{
   const tr=table.insertRow();if(r.me)tr.className='mine'
   for(const v of [(i+1)+'',r.name,r.result])tr.insertCell().textContent=v
  })
  el('settleStats').innerHTML=info.stats.map(s=>'<span>'+s+'</span>').join('')
  el('settleReplay').hidden=!clips.length
  el('settleAgain').hidden=!info.online
  el('settleGo').textContent=info.online?'返回菜单':info.goLabel||'继续下一圈'
  if(info.online)onlineScore(multiplayer.state.summary)
  bar.hidden=true;root.hidden=false
 }
 function snapshot(){
  clips=pickHighlights(frames,events)
  // 回放兜底：高光为空（事件少、刚起步、短赛）时取最后 12 秒，保证至少 1 段可播。
  if(!clips.length)clips=fallbackClips(frames)
  const snap={frames,events,topSpeed}
  resetRec()
  return snap
 }
// 回放兜底：高光挑选为空（事件少、刚起步、短赛）时，取最后一段可播录像，
// 保证正常跑完一局至少 1 段，回放入口不会整局消失。
 function fallbackClips(fs){
  if(!fs||fs.length<4)return []
  const t0=fs[0][0],t1=fs[fs.length-1][0]
  const from=Math.max(t0,t1-12)
  if(t1-from<1.5)return []
  return [{label:'最后 12 秒',start:from,end:t1}]
 }
 let online=false
 function onlineScore(summary){
  if(online&&boardInfo)el('settleSub').textContent=(summary||'本地名次 · 联机积分待确认')+' · '+boardInfo.sub
 }
 function closeOnline(){
  if(!online)return
  clearTimeout(showTimer)
  if(state==='replay')exitReplay()
  online=false;root.hidden=true;bar.hidden=true;state='idle';boardInfo=null
 }
 function showLap(o){
  const sprintMode=!!(o&&o.sprint)
  online=!sprintMode&&typeof multiplayer!=='undefined'&&multiplayer.state.state==='racing'
  if(online)multiplayer.localFinish()
  const lapTime=typeof last==='number'&&last>0?last:elapsed
  const snap=snapshot()
  // 冲刺是计分制，没有圈速
  const stats=sprintMode?['得分 '+(o&&o.score||0)+' 分']:['圈速 '+timeStr(lapTime)]
  if(!sprintMode&&typeof best==='number'&&best>0)stats.push('最佳 '+timeStr(best))
  stats.push('极速 '+Math.round(snap.topSpeed*3.6)+' km/h')
  if(typeof passed==='number')stats.push('超车 '+passed+' 次')
  if(typeof driftScore==='number'&&driftScore>0)stats.push('漂移 '+Math.floor(driftScore)+' 分')
  if(typeof bumps==='number')stats.push('碰撞 '+bumps+' 次')
  if(typeof wonders!=='undefined')stats.push('彩蛋奖牌 '+(wonders.eggMedals||0)+' 枚')
  if(!sprintMode&&o&&o.coins)stats.push('金币 +'+o.coins)
  state='board' // 立即冻结物理，弹窗稍后出现看清冲线
  clearTimeout(showTimer)
  // 排行榜必须“画出来”：名次表算失败也不能让弹窗消失，退化成只有玩家一行。
  let rows=[]
  try{rows=lapRows(lapTime)}catch(e){
   window.__settleRowsErr=String((e&&e.stack)||e)
   rows=[{name:'你',me:true,gapM:0,result:timeStr(lapTime)}]
  }
  const mine=rows.findIndex(r=>r.me)
  const info={
   online,pos:mine>=0?mine+1:1,rows,
   sub:(sprintMode?(o&&o.label||'冲刺成绩'):'本圈排行榜')+'（对手成绩为按差距估算）· 高光 '+clips.length+' 段',
   stats,goLabel:(o&&o.goLabel)||'继续下一圈',
   title:sprintMode?'🏁 '+(o&&o.label||'冲刺完成'):null,sprint:sprintMode}
  // 同步渲染排行榜：不依赖 setTimeout/rAF，完赛当帧必定可见（淡入由 CSS 负责）。
  showBoardOnce(info)
  replayFrames=snap.frames
 }
 function showBoardOnce(info){
  try{showBoard(info)}
  catch(e){window.__settleErr=String((e&&e.stack)||e)}
 }
 // 正式赛（cup）已有排行榜弹窗时，只准备回放数据
 function prepareReplay(){
  const snap=snapshot();replayFrames=snap.frames
  return clips.length
 }

 // ---------- 回放 ----------
 let replayFrames=[]
 function frameAt(t){
  const fs=replayFrames
  if(!fs.length)return null
  if(t<=fs[0][0])return fs[0]
  if(t>=fs[fs.length-1][0])return fs[fs.length-1]
  let lo=0,hi=fs.length-1
  while(hi-lo>1){const mid=(lo+hi)>>1;if(fs[mid][0]<=t)lo=mid;else hi=mid}
  const a=fs[lo],b=fs[hi],f=(t-a[0])/Math.max(1e-6,b[0]-a[0])
  const ang=(u,v)=>u+Math.atan2(Math.sin(v-u),Math.cos(v-u))*f
  const out=a.slice()
  for(const i of [0,1,2,3,7,9,10,11,12,13])out[i]=a[i]+(b[i]-a[i])*f
  for(const i of [4,5,6])out[i]=ang(a[i],b[i])
  out[8]=f<.5?a[8]:b[8]
  return out
 }
 function applyFrame(f){
  if(!f)return
  elapsed=f[0];X=f[1];Y=f[2];Z=f[3];yaw=f[4];course=f[5];heading=f[6]
  speed=f[7];idx=f[8];progress=f[9]
  if(typeof slip!=='undefined')slip=f[10]
  if(typeof force!=='undefined')force=f[11]
  if(typeof gradient!=='undefined'&&gradient){gradient[0]=f[12];gradient[1]=f[13]}
 }
 function startClip(i){
  clipIdx=Math.max(0,Math.min(clips.length-1,i));clipT=0;playing=true
  el('rpPlay').textContent='⏸ 暂停'
  el('replayTitle').textContent='🎬 '+(clipIdx+1)+'/'+clips.length+' · '+clips[clipIdx].label
  applyFrame(frameAt(clips[clipIdx].start))
 }
 function startReplay(exitCb){
  if(!clips.length||!replayFrames.length)return false
  onExitReplay=exitCb||null
  saved={X,Y,Z,yaw,course,heading,speed,idx,progress,elapsed,
   slip:typeof slip==='number'?slip:0,mode:typeof mode==='string'?mode:'play'}
  state='replay';root.hidden=true;bar.hidden=false
  if(typeof mode!=='undefined')mode='play'
  if(typeof syncCar3d==='function')syncCar3d()
  updateViewBtn();startClip(0)
  return true
 }
 function exitReplay(){
  bar.hidden=true
  if(saved){
   X=saved.X;Y=saved.Y;Z=saved.Z;yaw=saved.yaw;course=saved.course
   heading=saved.heading;speed=saved.speed;idx=saved.idx
   progress=saved.progress;elapsed=saved.elapsed
   if(typeof slip!=='undefined')slip=saved.slip
   if(typeof mode!=='undefined')mode=saved.mode
   saved=null
  }
  if(typeof syncCar3d==='function')syncCar3d()
  if(onExitReplay){const cb=onExitReplay;onExitReplay=null;state='idle';cb()}
  else if(boardInfo)showBoard(boardInfo)
  else state='idle'
 }
 function tick(dt){
  if(state!=='replay'||!playing||!clips.length)return
  const clip=clips[clipIdx],dur=clip.end-clip.start
  clipT+=dt*rate
  if(clipT>=dur){
   if(clipIdx<clips.length-1){startClip(clipIdx+1);return}
   clipT=dur;playing=false;el('rpPlay').textContent='↻ 重播'
  }
  applyFrame(frameAt(clip.start+clipT))
  bar.querySelector('#replayProg i').style.width=(dur?clipT/dur*100:0)+'%'
  el('replayClock').textContent=clipT.toFixed(1)+' / '+dur.toFixed(1)+'s'
 }
 function updateViewBtn(){
  el('rpView').textContent='视角 · '+(VIEW_NAMES[typeof view==='number'?view:0]||'跟车视角')
 }
 el('settleReplay').onclick=()=>startReplay(null)
 el('settleAgain').onclick=()=>{if(online)multiplayer.rematch()}
 el('settleGo').onclick=()=>{
  if(online){multiplayer.exitToMenu();return}
  clearTimeout(showTimer)
  root.hidden=true;state='idle';bar.hidden=true
  // 冲刺：点了之后直接再跑一局（与主菜单“再跑一次”一致）
  if(boardInfo&&boardInfo.sprint){boardInfo=null;try{newSprint()}catch(e){}return}
  boardInfo=null
 }
 el('rpPrev').onclick=()=>startClip(clipIdx-1)
 el('rpNext').onclick=()=>startClip(clipIdx+1)
 el('rpPlay').onclick=()=>{
  if(!playing&&clips.length&&clipT>=clips[clipIdx].end-clips[clipIdx].start){startClip(0);return}
  playing=!playing;el('rpPlay').textContent=playing?'⏸ 暂停':'▶ 播放'
 }
 el('rpView').onclick=()=>{if(typeof nextView==='function')nextView();updateViewBtn()}
 el('rpRate').onclick=()=>{rate=rate===1?.5:1;el('rpRate').textContent=rate===1?'慢放 0.5×':'正常速度 1×'}
 el('rpExit').onclick=exitReplay

 // ---------- 勋章墙 ----------
 function medalSvg(kind){
  const fill=kind==='gold'?['#ffe485','#e69d1b','#8c4f00']:kind==='silver'?['#f4f9ff','#9eb1c4','#4b5f73']:kind==='bronze'?['#f0b37d','#ba6c35','#63300d']:['#eccbff','#9b54eb','#3d1968']
  const glyph=kind==='egg'?'★':kind==='gold'?'1':kind==='silver'?'2':'3'
  const rib=kind==='gold'?'#ff5e3a':kind==='silver'?'#3b82f6':kind==='bronze'?'#c2642a':'#7c3aed'
  return '<svg class="mw-icon" viewBox="0 0 48 48" aria-hidden="true">'
   +'<path d="M16 4h6l4 13h-6zM32 4h-6l-4 13h6z" fill="'+rib+'" opacity=".9"/>'
   +'<circle cx="24" cy="29" r="14" fill="'+fill[1]+'" stroke="'+fill[0]+'" stroke-width="2.5"/>'
   +'<circle cx="24" cy="29" r="10" fill="'+fill[0]+'" opacity=".28"/>'
   +'<text x="24" y="34" text-anchor="middle" font-size="15" font-weight="900" fill="'+fill[2]+'" font-family="system-ui">'+glyph+'</text>'
   +'</svg>'
 }
 function medalStats(){
  let lapGold=0,lapSilver=0,lapBronze=0,chainGold=0,chainSilver=0,chainBronze=0
  const routes=[]
  const list=(typeof atlasRoutes!=='undefined'&&Array.isArray(atlasRoutes))?atlasRoutes:[]
  for(const r of list){
   let tier=0
   try{tier=Math.max(0,Math.min(3,Number(localStorage.getItem('cjTour1.'+r.key+'.medal'))||0))}catch(e){}
   if(tier===3)lapGold++;else if(tier===2)lapSilver++;else if(tier===1)lapBronze++
   routes.push({name:r.name,tier,key:r.key})
  }
  try{
   const prof=JSON.parse(localStorage.getItem('cjProfile1')||'null')
   if(prof&&prof.medals&&typeof prof.medals==='object'){
    for(const k in prof.medals){
     const m=prof.medals[k]
     if(!m||typeof m!=='object')continue
     chainGold+=Number(m.gold)||0
     chainSilver+=Number(m.silver)||0
     chainBronze+=Number(m.bronze)||0
    }
   }
  }catch(e){}
  const eggs=(typeof wonders!=='undefined'&&typeof wonders.list==='function')?wonders.list():[]
  let eggMedals=0
  if(typeof wonders!=='undefined'&&typeof wonders.eggMedals==='number')eggMedals=wonders.eggMedals
  else try{const w=JSON.parse(localStorage.getItem('cjWonders1')||'null');eggMedals=Number(w&&w.eggMedals)||0}catch(e){}
  return {
   gold:lapGold+chainGold,silver:lapSilver+chainSilver,bronze:lapBronze+chainBronze,eggMedals,
   lap:{gold:lapGold,silver:lapSilver,bronze:lapBronze},
   chain:{gold:chainGold,silver:chainSilver,bronze:chainBronze},
   routes,eggs
  }
 }
 function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
 function openMedalWall(){
  const s=medalStats()
  el('mwSummary').innerHTML=
   '<div class="mw-tier gold">'+medalSvg('gold')+'<div class="mw-count">'+s.gold+'</div><div class="mw-label">金牌</div><div class="mw-sub">环线 '+s.lap.gold+' · 目标链 '+s.chain.gold+'</div></div>'
   +'<div class="mw-tier silver">'+medalSvg('silver')+'<div class="mw-count">'+s.silver+'</div><div class="mw-label">银牌</div><div class="mw-sub">环线 '+s.lap.silver+' · 目标链 '+s.chain.silver+'</div></div>'
   +'<div class="mw-tier bronze">'+medalSvg('bronze')+'<div class="mw-count">'+s.bronze+'</div><div class="mw-label">铜牌</div><div class="mw-sub">环线 '+s.lap.bronze+' · 目标链 '+s.chain.bronze+'</div></div>'
   +'<div class="mw-tier egg">'+medalSvg('egg')+'<div class="mw-count">'+s.eggMedals+'</div><div class="mw-label">彩蛋奖牌</div><div class="mw-sub">已发现 '+s.eggs.filter(e=>e.found).length+'/'+Math.max(5,s.eggs.length)+' 种</div></div>'
  const rEl=el('mwRoutes');rEl.innerHTML=''
  for(const r of s.routes){
   const d=document.createElement('div')
   d.className='mw-item'+(r.tier?' on':'')
   const label=r.tier===3?'🥇 金牌':r.tier===2?'🥈 银牌':r.tier===1?'🥉 铜牌':'未获得'
   d.innerHTML='<strong>'+esc(r.name)+'</strong><span>'+label+'</span>'
   rEl.append(d)
  }
  const eEl=el('mwEggs');eEl.innerHTML=''
  for(const e of s.eggs){
   const d=document.createElement('div')
   d.className='mw-item'+(e.found?' egg-on':'')
   d.innerHTML='<strong>'+esc(e.found?e.name:'？？？')+'</strong><span>'+(e.found?'🏅 '+(e.medals||e.count)+' 枚':'未触发')+'</span>'
   eEl.append(d)
  }
  if(typeof mode!=='undefined'&&mode==='play'){try{show('pause')}catch(e){}}
  if(!wall.open&&wall.showModal)wall.showModal()
  return s
 }
 function initMedalWall(){
  for(const id of ['medalWallBtn','careerMedalWallBtn']){
   const b=el(id)
   if(b){b.disabled=false;b.onclick=()=>openMedalWall()}
  }
  const close=el('mwClose')
  if(close)close.onclick=()=>{if(wall.open)wall.close();if(typeof dirty!=='undefined')dirty=true}
  return true
 }
 if(typeof document!=='undefined'){
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initMedalWall)
  else initMedalWall()
 }

 return {record,resetRec,showLap,closeOnline,onlineScore,prepareReplay,startReplay,tick,
  pickHighlights,lapRows,openMedalWall,initMedalWall,medalStats,
  get blocking(){return state!=='idle'},
  get replaying(){return state==='replay'},
  get clipCount(){return clips.length},
  _test:{setFrames(fs,ev){replayFrames=fs;clips=pickHighlights(fs,ev||[]);return clips},
   frameAt,showBoard,get state(){return state}}}
})()
