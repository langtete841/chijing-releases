// Free drive only. Sprint scoring, records and the 90 Hz driving model remain independent.
const eventNames=['区间测速','漂移区间','限时三门']
const eventColors=['#67edff','#ffad56','#cfacff']
const events=[],markers=[],coins=[]
const tour={points:0,count:0,chain:0,chainTime:0,hit:0,active:null,run:0,drift:0,gates:0,
 result:'',details:'',resultTime:0,pass:'',passTime:0,success:false}
function buildTour(){
 events.length=markers.length=coins.length=0
 for(let i=0;i<8;i++){
 const kind=i%3,start=sections[i]+Math.round(88/SAMPLE_M),length=min(Math.round(450/SAMPLE_M),sections[i+1]-sections[i]-87)
 const e={i,kind,start,end:start+length,length,goal:kind===0?95+i*3:kind===1?10+i:15,done:false}
 events.push(e)
 markers.push({sample:start,label:eventNames[kind],e})
 for(let k=kind===2?1:3;k<=3;k++){
  markers.push({sample:start+Math.round(length*k/3),label:kind===2?'检查点 0'+k:'终点',e})
 }
 // Three collectibles per section, spread out so they respawn on every lap.
 for(let k=0;k<3;k++){
  const at=[34,Math.round(length*.4),Math.floor(length*.73)][k]
  const lane=[1.05,i%2?-3:3,i%2?3:-3][k]
  const token={sample:start+at,lane,taken:false,e}
  coins.push(token);markers.push(token)
 }
}
}
buildTour()
const coinTotal=coins.length
function metric(k,v){return k===0?v+' km/h':k===1?v+' 分':v+' 秒'}
// Preserve legacy circuit keys; independent maps use their stable string IDs.
const tourRegion=()=>MAP.id==='car1'?region:MAP.id
function recordKey(id,key){return 'cjTour1.'+id+'.'+key}
function readBest(id,key){
 try{return +localStorage.getItem(recordKey(id,key))||0}catch{return 0}
}
// Medal levels reuse the tier rule that reportLap() already applies to a finished lap.
const medalNames=['','铜牌','银牌','金牌']
// localStorage is synchronous: read it once per region instead of once per HUD frame.
let medalCacheRegion=-1,medalCache=0
function bestMedal(){
 if(medalCacheRegion!==tourRegion()){medalCacheRegion=tourRegion();medalCache=clamp(readBest(tourRegion(),'medal'),0,3)}
 return medalCache
}
function medalName(level){return medalNames[clamp(level,0,3)]||''}
function writeBest(key,value,lower=false){
 const old=readBest(tourRegion(),key)
 if(!value||old&&(lower?old<=value:old>=value))return false
 try{localStorage.setItem(recordKey(tourRegion(),key),value);if(key==='medal')medalCacheRegion=-1;return true}catch{return false}
}
function resetTour(){
 tour.points=tour.count=tour.chain=tour.chainTime=tour.resultTime=tour.passTime=tour.hit=0
 tour.active=null
 for(const e of events)e.done=e.start<idx
 for(const c of coins)c.taken=false
}
function earn(points,text){
 tour.points+=points
 writeBest('points',tour.points)
 tour.pass=text+'  +'+points;tour.passTime=1.65
}
function cleanPass(){
 tour.chain=tour.hit!==bumps?1:min(5,tour.chain+1);tour.chainTime=8
 earn(100*tour.chain,'超车 ×'+tour.chain+'  氮气 +16')
}
function settle(e,timeout){
 const k=e.kind
 const score=k===0?Math.floor(e.length*SAMPLE_M*3.6/max(tour.run,.001)):k===1?Math.floor(driftScore-tour.drift):Math.round(tour.run*100)/100
 const win=!timeout&&(k===2?tour.gates===3:score>=e.goal)
 const pts=win?500+(k===2?Math.floor((e.goal-score)*30):score):0
 const fresh=win&&writeBest(e.i,score,k===2)
 if(win){tour.points+=pts;writeBest('points',tour.points)}
 tour.active=null;tour.resultTime=3.6;tour.success=win;fx.settle(win)
 tour.result=eventNames[k]+(win?'  完成  +'+pts:'  失败')
 const pb=readBest(tourRegion(),e.i)
 tour.details=(timeout?'超时':metric(k,score))+(fresh?'   新纪录':pb?'   最佳 '+metric(k,pb):'   目标 '+metric(k,e.goal))
}
function stepTour(dt,move,offset){
 tour.resultTime-=dt;tour.passTime-=dt;tour.chainTime-=dt
 if(tour.hit!==bumps||tour.chainTime<=0)tour.chain=0
 tour.hit=bumps
 if(move>0){
  const s=sector(idx),e=events[s]
  if(!e.done&&idx>=e.start&&idx-move<e.start){
   fx.crossGate(e.kind);e.done=true;tour.active=e;tour.run=tour.gates=tour.resultTime=0;tour.drift=driftScore
  }
  for(let j=3*s;j<3*s+3;j++){
   const c=coins[j]
   if(!c.taken&&idx>=c.sample&&idx-move<c.sample&&abs(c.lane-offset)<1.85){
    c.taken=true;tour.count++;earn(150,'金币 +10');writeBest('gems',tour.count);fx.sparkle()
    // Cosmetics wallet: ten coins per pickup, coins respawn each lap so this is repeatable.
    try{if(typeof garage!=='undefined'&&garage.addCoins)garage.addCoins(10)}catch(e){}
   }
  }
 }
 const e=tour.active
 if(!e)return
 tour.run+=dt
 const limit=e.kind===2?e.goal:32
 if(tour.run>limit||idx<e.start-10||idx>e.end+3){settle(e,true);return}
 if(e.kind===2&&tour.gates<3&&idx>=e.start+Math.round(e.length*(tour.gates+1)/3)){tour.gates++;fx.crossGate(2);if(typeof fx!=='undefined'&&fx.celebrate)fx.celebrate(1)}
 if(idx>=e.end)settle(e,false)
}
function nextEvent(){
 let i=sector(idx)
 if(events[i].done||idx>events[i].start)i=(i+1)%8
 return events[i]
}
function mapTargets(x,y){
 const e=tour.active||nextEvent()
 const p=at(tour.active?e.end:e.start)
 const scale=minimapScale()
 ctx.fillStyle=eventColors[e.kind];ctx.beginPath();ctx.arc(x+p[0]*scale,y-p[2]*scale,5.5,0,PI*2);ctx.fill()
 if(MAP.id==='car1'&&typeof landmarks!=='undefined'){
  for(const l of landmarks.list){
   if(l.region!==region)continue
   const q=at(l.at),lx=x+q[0]*scale,ly=y-q[2]*scale
   ctx.fillStyle=l.found?'#ffd77a':'#7f92a4'
   ctx.beginPath();ctx.arc(lx,ly,l.found?3.4:2.6,0,PI*2);ctx.fill()
  }
 }
}
// Match the current renderer's projection. Markers use the same samples as the scoring gates.
function drawMarkers(cam,w,h){
 const roadDir=road(idx),p=at(idx),a=roadDir[0],b=roadDir[1],dx=X-p[0],dz=Z-p[2]
 const fwd=dx*a+dz*b,side=dx*b-dz*a,angleBias=clamp(angle(heading+look*.6-atan2(a,b)),-.6,.6)*.64
 const zoom=(view===2?.88:1)*min(h,w*.83)*(1-.081*force),back=view===2?10:view===1?0:7.6
 const eye=cam.eye,d=cam.dir,n=hypot(d[0],d[2]),rightX=d[2]/n,rightZ=-d[0]/n
 const focal=h*.5*cam.scale*(1-.025*clamp(abs(speed)/55,0,1)-.025*force)
 ctx.save()
 ctx.textAlign='center';ctx.textBaseline='middle'
 for(let j=markers.length-1;j>=0;j--){
  const m=markers[j],gap=wrap(m.sample-idx)
  if(gap>55||gap<1||m.taken)continue
  const token=m.lane!==undefined
  if(!token&&(m.sample===m.e.start?m.e.done:tour.active!==m.e))continue
  const q=at(m.sample),r=road(m.sample),lane=m.lane||0
  let x,y,s
  if(full){
   const u=q[0]+lane*r[1]-eye[0],v=q[1]-eye[1],z=q[2]-lane*r[0]-eye[2]
   const depth=u*d[0]+v*d[1]+z*d[2]
   if(depth<3)continue
   s=focal/depth
   x=w*.5+s*(u*rightX+z*rightZ)
   y=h*.5-s*(v*n-d[1]*(u*d[0]+z*d[2])/n)
  }else{
   const z=gap*SAMPLE_M-fwd+back
   if(z<3)continue
   s=zoom/z
   x=w*.5+s*((q[0]-p[0])*b-(q[2]-p[2])*a-side-angleBias*(z-back)+lane)
   y=h*(w>h?.421:.479)+s*((view===2?4.3:view===1?1.13:2.5)-(q[1]-p[1]))
  }
  if(x< -s*6||x>w+s*6)continue
  ctx.globalAlpha=clamp((56-gap)/9,0,1)*clamp(gap/4,0,1)
  if(token){
   const size=clamp(s*.7,4,31),phase=elapsed*3+m.sample
   const cy=y-s*(1.18+.085*sin(phase))
   ctx.save();ctx.globalCompositeOperation='lighter'
   fx.glow(ctx,3,x,y,size*1.81,size*.46,.93)
   fx.glow(ctx,3,x,cy,size*2.64,size*2.64,.75)
   fx.glow(ctx,3,x,cy,size*3.8,size*.14,.74)
   if(fx.level&&size>6){
    ctx.strokeStyle='#ffc450';ctx.lineWidth=1.5
    ctx.beginPath();ctx.arc(x,cy,size*1.31,phase,phase+1.76);ctx.stroke()
    ctx.beginPath();ctx.arc(x,cy,size*1.31,phase+PI,phase+PI+1.76);ctx.stroke()
   }
   ctx.globalCompositeOperation='source-over'
   ctx.translate(x,cy);ctx.scale(size*(.86+.14*cos(phase)),size);ctx.rotate(PI*.25)
   ctx.fillStyle='#fe9a17';ctx.strokeStyle='#fff7bc';ctx.lineWidth=.106
   ctx.fillRect(-.71,-.71,1.42,1.42);ctx.strokeRect(-.71,-.71,1.42,1.42)
   ctx.beginPath();ctx.moveTo(-.64,-.64);ctx.lineTo(.64,-.64);ctx.lineTo(-.64,.64)
   ctx.fillStyle='#ffe278';ctx.fill()
   ctx.fillStyle='#a44b08';ctx.fillRect(-.38,-.38,.76,.76)
   ctx.fillStyle='#fff3a3';ctx.fillRect(-.25,-.25,.5,.5)
   ctx.restore()
  }else{
   const color=eventColors[m.e.kind],top=y-4.7*s,hw=5.23*s
   const hue=m.e.kind===0?1:m.e.kind===1?3:4
   ctx.save()
   ctx.globalCompositeOperation='lighter'
   fx.glow(ctx,hue,x,y,hw*1.32,max(3,s*.42),.58)
   fx.glow(ctx,hue,x,top,hw*1.43,max(4,s*.56),.29)
   for(let sign=-1;sign<=1;sign+=2){
    const px=x+sign*hw
    fx.glow(ctx,hue,px,y-2.35*s,s*.64,s*4.5,.65)
    fx.glow(ctx,hue,px,y,s*.85,s*1.83,.74)
    fx.glow(ctx,hue,px,top,s*1.1,s*1.1,.82)
   }
   ctx.restore()
   ctx.lineJoin='bevel'
   ctx.beginPath()
   ctx.moveTo(x-hw,y);ctx.lineTo(x-hw,top+.66*s);ctx.lineTo(x-hw+.64*s,top)
   ctx.lineTo(x+hw-.64*s,top);ctx.lineTo(x+hw,top+.66*s);ctx.lineTo(x+hw,y)
   ctx.lineWidth=max(3,s*.32);ctx.strokeStyle='#102338d9';ctx.stroke()
   ctx.lineWidth=max(1.7,s*.154);ctx.strokeStyle=color;ctx.stroke()
   if(s>7){
    ctx.lineWidth=max(.72,s*.042);ctx.strokeStyle='#ffffff';ctx.stroke()
    ctx.fillStyle=color
    for(let sign=-1;sign<=1;sign+=2)for(let k=0;k<3;k++){
     const u=x+sign*(hw-.52*s),v=y-s*(.5+k*.51+elapsed*1.4%.51)
     ctx.beginPath();ctx.moveTo(u+sign*s*.18,v);ctx.lineTo(u,v-.2*s);ctx.lineTo(u-sign*s*.18,v)
     ctx.lineTo(u-sign*s*.18,v-.15*s);ctx.lineTo(u,v-.35*s);ctx.lineTo(u+sign*s*.18,v-.15*s);ctx.fill()
    }
    for(let k=-10;k<10;k++)if((k+10)%2===0)ctx.fillRect(x+k*hw*.1,y-.075*s,hw*.1,max(1.5,s*.07))
   }
   const f=clamp(s*.82,10,20)
   ctx.font='bold '+f+'px system-ui'
   ctx.fillStyle='#081932ed';ctx.fillRect(x-f*3,top-f*1.45,6*f,1.45*f)
   ctx.fillStyle=color;ctx.fillText(m.label,x,top-f*.73)
  }
 }
 ctx.restore()
}
// The challenge card is a compact top-band panel. The chase camera pitches about 13
// degrees down, so the road ahead starts near 25% of the viewport height: the card is
// kept above that line and away from the touch controls, the minimap and the dial.
function tourHud(w,h,anchors){
 const active=tour.active,e=active||nextEvent(),k=e.kind
 const portrait=w<h,compact=w<680||h<420,ultra=portrait&&w<355
 const padX=insetX+(portrait?16:18),padTop=insetY
 const cardH=compact?38:42,gap=6
 // The chase camera pitches ~13 degrees down; the narrower portrait field of view puts
 // the horizon lower, so the two orientations allow different amounts of top band.
 const budget=padTop+h*(portrait?.34:.245)
 const panel=anchors&&anchors.panel
 const navBottom=anchors&&anchors.nav?anchors.nav:padTop+40
 const avoid=(anchors&&anchors.avoid)||[]
 const panelRight=panel?panel.x+panel.w:padX+(w-padX*2)*.46
 const panelBottom=panel?panel.y+panel.h:padTop+44
 // First slot that fits inside the top band and touches nothing: beside the status panel
 // (top aligned), beside it under the nav row, under the panel, under the nav row.
 const slots=[[panelRight+10,panel?panel.y:padTop+8],[panelRight+8,navBottom+gap],[padX,panelBottom+gap],[padX,navBottom+gap]]
 let x=padX,y=panelBottom+gap,width=min(portrait?w-padX*2:300,max(160,w-padX*2)),placed=false
 for(const [sx,sy] of slots){
  const besideNav=!portrait&&sy<navBottom&&sx>panelRight
  const sw=min(300,w-sx-padX,besideNav?navBox.x-sx-7:Infinity)
  if(sw<158||sy+cardH>budget)continue
  if(avoid.some(b=>sx<b.x+b.w-2&&b.x<sx+sw-2&&sy<b.y+b.h-2&&b.y<sy+cardH-2))continue
  x=sx;y=sy;width=sw;placed=true;break
 }
 // On short landscape screens the navigation and lap panel can fill the whole
 // top band. Put the compact card against the left edge below them, away from
 // the road vanishing point, instead of drawing a full-width fallback over it.
 if(ultra){
  x=panelRight+6;y=panel?panel.y:padTop+8;width=max(100,w-x-padX)
 }else if(!placed){
  x=portrait?padX:panelRight+6;y=max(panelBottom,navBottom)+gap
  width=portrait?min(w-padX*2,245):min(215,max(148,w*.34),w-x-padX)
 }
 const color=tour.resultTime>0?(tour.success?'#7effbd':'#ff997b'):eventColors[k]
 let title=eventNames[k],desc,ratio=0
 if(tour.resultTime>0){title=tour.result;desc=tour.details;ratio=tour.resultTime/3.6}
 else if(active){
  const dist=clamp(idx-e.start,0,e.length)
  ratio=dist/e.length
  title+='  '+(k===2?tour.gates+'/3':(e.end-idx)*SAMPLE_M+' m')
  if(k!==2&&tour.run>22)title=eventNames[k]+'  '+Math.ceil(32-tour.run)+' s'
  desc=k===0?'均速 '+Math.floor(dist*7.2/max(.001,tour.run))+' / '+e.goal+' km/h':k===1?'漂移 '+Math.floor(driftScore-tour.drift)+' / '+e.goal+' 分':'剩余 '+max(0,e.goal-tour.run).toFixed(1)+' 秒'
 }else{
  title+='  '+wrap(e.start-idx)*SAMPLE_M+' m'
  desc=(k===0?'均速 ≥ ':k===1?'漂移 ≥ ':'三门 ≤ ')+metric(k,e.goal)
 }
 // Transient feedback rides inside the card so nothing is ever drawn below it.
 const extra=tour.passTime>0?tour.pass:performance.now()<noticeEnd?notice:tour.chain>0?'×'+tour.chain+'  '+Math.ceil(tour.chainTime)+' s':''
 ctx.save()
 ctx.fillStyle='#07162be6';ctx.beginPath();ctx.roundRect(x,y,width,cardH,9);ctx.fill()
 ctx.fillStyle=color;ctx.fillRect(x+9,y+cardH-2,(width-18)*ratio,2)
 ctx.textBaseline='middle'
 const f=compact||width<210?12:13,row1=y+cardH*.31,row2=y+cardH*.72
 const score=tour.points+' 分'
 ctx.font='bold '+f+'px system-ui'
 ctx.textAlign='left'
 const titleW=min(ctx.measureText(title).width,width*.6),scoreW=ctx.measureText(score).width
 const room=width-20-titleW-scoreW-14
 ctx.fillStyle=color;ctx.fillText(title,x+10,row1,width*.6)
 ctx.fillStyle='#fff';ctx.textAlign='right';ctx.fillText(score,x+width-10,row1,width*.36-7)
 if(!ultra&&extra&&room>40){ctx.fillStyle='#ffd489';ctx.textAlign='left';ctx.fillText(extra,x+10+titleW+7,row1,room)}
 ctx.font='600 '+(f-1)+'px system-ui';ctx.textAlign='left';ctx.fillStyle='#cfe0ea'
 ctx.fillText(desc,x+10,row2,ultra?width-20:width*.66)
 if(!ultra){
  const medal=medalName(bestMedal())
  const loot='◆ '+tour.count+'/'+coinTotal+(medal?'  '+medal[0]:'')
  ctx.textAlign='right';ctx.fillStyle=medal?'#ffd77a':'#ffda79';ctx.fillText(loot,x+width-10,row2,width*.3)
 }
 ctx.restore()
 return {x,y,w:width,h:cardH}
}
