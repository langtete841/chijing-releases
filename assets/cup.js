const cup=(()=>{
 const panel=document.createElement('dialog')
 panel.id='cup59'
 const css=document.createElement('style')
 css.textContent='#cup59{box-sizing:border-box;position:fixed;inset:0;margin:auto;padding:18px 22px;width:min(530px,94vw);height:fit-content;max-height:94dvh;overflow:auto;background:linear-gradient(133deg,#152c40,#07121e 74%);color:#eef7ff;border:1px solid #638599;border-radius:17px;font:15px system-ui;text-align:left;touch-action:pan-y}#cup59::backdrop{background:#010812a8}#cup59 h2{margin:0 0 8px;font-size:23px;color:#ffd195}#cup59 p{margin:9px 0;color:#b4d1df}#cup59 div{display:flex;gap:8px;margin:8px 0}#cup59 button{flex:1;background:#213c50;border:1px solid #537388;color:white;padding:8px 3px;border-radius:8px;font:bold 15px system-ui;min-height:37px;position:static;margin:0;transform:none}#cup59 button[aria-pressed=true],#cup59 .go{background:#ffac50;color:#171c24}#cup59 input{width:65%;vertical-align:middle;accent-color:#67dbff}#cup59 table{border-collapse:collapse;width:100%;font-size:14px}#cup59 td{padding:5px 2px;border-bottom:1px solid #ffffff20}#cup59 td:last-child{text-align:right}#cup59 tr:first-child{color:#ffc35f}#cup59 tr.mine{color:#67e8ff}@media(max-height:430px){#cup59{padding:10px 16px}#cup59 td{padding:3px}#cup59 h2{font-size:19px}#cup59 p{margin:5px 0}}'
 document.head.append(css);document.body.append(panel)
 let level=0,sense=1.28,seconds=60
 try{level=[0,1,2][+localStorage.cjLevel59]??0;sense=Math.min(1.65,Math.max(.8,+localStorage.cjSteer59||1.28))}catch{}
 const names=['简单','困难','地狱']
 function open(){
 panel.innerHTML='<h2>冲刺与比赛</h2><p>对手难度 · 所有路线生效</p><div id="levels"></div><label>转向 <input type="range" min="80" max="165" aria-label="转向灵敏度"><output></output></label><p>60 秒拼积分，3 分钟按赛道里程排位。</p><div><button id="quick59">60 秒冲刺</button><button class="go" id="long59">3 分钟正式赛</button></div><div><button id="back59">保存并返回</button></div>'
 const row=$('levels')
 function update(){Array.from(row.children).forEach((b,i)=>b.setAttribute('aria-pressed',i===level))}
 names.forEach((n,i)=>{let b=document.createElement('button');b.textContent=n;b.onclick=()=>{level=i;update();try{localStorage.cjLevel59=i}catch{}};row.append(b)});update()
 const s=panel.querySelector('input');s.value=Math.round(sense*100)
 s.oninput=()=>{sense=s.value/100;panel.querySelector('output').textContent=s.value+'%';try{localStorage.cjSteer59=sense}catch{}};s.oninput()
 $('quick59').onclick=()=>select(60);$('long59').onclick=()=>select(180)
 $('back59').onclick=()=>panel.close();panel.showModal()
 }
 function select(n){panel.close();api.pending=n;api.select()}
 function standings(){
 const rows=rivals.list.map(c=>({name:c.rival.name.split(' · ')[1],car:c.rival.id,meters:c.prog-sprintStart*SAMPLE_M,me:false}))
 rows.push({name:'你',car:garage.current.id,meters:(progress-sprintStart)*SAMPLE_M,me:true})
 return rows.sort((a,b)=>b.meters-a.meters).map((r,i)=>({...r,rank:i+1,vehicle:garage.vehicles.find(v=>v.id===r.car)?.name||r.car}))
 }
 function finish(){
 if(typeof fx!=='undefined'&&fx.celebration&&!fx.celebration.active&&fx.finale)fx.finale()
 const rows=standings(),place=rows.find(r=>r.me).rank
 show('result');$('title').textContent='第 '+place+' 名';$('meta').textContent='3 分钟正式赛 · '+api.name;$('stats').textContent=meters()+' 米 · 碰撞 '+bumps+' 次';$('cta').textContent='再赛一次'
 const clipN=typeof settlement!=='undefined'?settlement.prepareReplay():0
 // 回放入口始终出现（有高光就按高光播，没有就走“最后 12 秒”兜底），不会整局消失
 panel.innerHTML='<h2>正式赛结束　·　第 '+place+' 名</h2><p>'+api.name+'　/　03:00　/　'+atlasRoutes[activeAtlas()].name+'</p><table></table><div><button id="replay59" class="go">▶ '+(clipN?'优秀操作回放（'+clipN+' 段 · 多视角）':'录像回放')+'</button></div><div><button id="back59">返回菜单</button><button id="retry59" class="go">再赛一次</button></div>'
 if(clipN)$('replay59').onclick=()=>{panel.close();settlement.startReplay(()=>{show('result');panel.showModal()})}
 else $('replay59').onclick=()=>{panel.close();show('result')}
 const table=panel.querySelector('table')
 for(const r of rows){let tr=table.insertRow();if(r.me)tr.className='mine';for(let a of [r.rank,r.name,r.vehicle,Math.round(r.meters)+' m'])tr.insertCell().textContent=a}
 $('retry59').onclick=()=>newSprint();$('back59').onclick=()=>panel.close();panel.showModal()
 }
 function fountain(g,project,x,y,z,sign,r,t,high){
 const base=project(x,y+.1,z)
 if(!base||base[0]<-80||base[0]>g.canvas.width+80)return
 g.save();g.globalCompositeOperation='lighter'
 const height=3.7+1.6*Math.sin(t*3.927)
 for(let i=0;i<(high?5:3);i++){
 const side=(i%3-1)*.42+sign*.25,depth=(i-2)*.36
 const point=u=>project(x+(r[1]*side+r[0]*depth)*u,y+.1+height*u*(2-u),z+(r[1]*depth-r[0]*side)*u)
 const top=point(1)
 if(!top)continue
 g.strokeStyle='#8fe6ff';g.globalAlpha=.21;g.lineWidth=Math.max(1,base[2]*.07)
 g.beginPath();g.moveTo(base[0],base[1]);g.quadraticCurveTo(base[0],top[1],top[0],top[1]);g.stroke()
 for(let j=0;j<(high?7:4);j++){
 const u=(t*1.25+j*.286+i*.39)%1.96,v=point(u)
 if(!v)continue
 g.globalAlpha=.74-u*.29;g.fillStyle='#c5f5ff';g.fillRect(v[0],v[1],Math.max(1,v[2]*.045),Math.max(1,v[2]*.104))
 }
 g.globalAlpha=.075;g.fillStyle='#bbe9fe';g.beginPath();g.arc(top[0],top[1],top[2]*(.46+.12*i),0,Math.PI*2);g.fill()
 }
 g.restore()
 }
 const api={open,finish,standings,fountain,hide(){if(panel.open)panel.close()},pending:0,begin(){seconds=api.pending||(sprint?seconds:60);api.pending=0},
 get formal(){return sprint&&seconds===180},get seconds(){return seconds},get name(){return names[level]},get modal(){return panel.open},
 get sense(){return sense},get level(){return level},get factor(){return [.36,.51,.67][level]},get grid(){return [[10,7],[14,9],[19,11]][level]},get accel(){return [3.2,5.4,7.8][level]}}
 window.ChijingRace59={snapshot:()=>({version:1,map:MAP.id,region,section:sprintSection,mode,seconds:sprint?seconds:null,elapsed,car:garage.current.id,sample:idx,speed,yaw,x:X,y:Y,z:Z,standings:sprint?standings():[]}),input:()=>({throttle:!!pedal(),brake:!!keys.s,steer:Number(!!keys.d)-Number(!!keys.a),drift:!!(keys[' ']||keys.swipe),nitro:burst>0})}
 return api
})()
