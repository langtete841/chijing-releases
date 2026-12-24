// Screen-space effects layer. Everything lives in fixed-size pools created once, is drawn on
// the HUD canvas that already exists, and never allocates per frame. `level` scales counts and
// sizes so phones can trade detail for frame time without losing the feedback itself.
const fx=(()=>{
 const mobile=navigator.maxTouchPoints>0
 const pool=Array.from({length:mobile?34:68},()=>({x:0,y:0,vx:0,vy:0,t:0,max:1,kind:0}))
 let level=1,manual=-1,head=0,hit=0,pulse=0,win=false
 try{
  const v=Number(localStorage.getItem('cjFx')??-1)
  if(v===0||v===1)manual=v,level=v
 }catch{}
 const rnd=(a,b)=>a+Math.random()*(b-a)
 function setLevel(v,save){
  level=clamp(v,0,1);manual=level
  if(save!==false)try{localStorage.setItem('cjFx',level>=.99?1:0)}catch{}
  return level
 }
 function setAuto(){manual=-1;return level}
 function toggle(){setLevel(level>.5?0:1);return level}
 // Automatic tier: follows the frame time with hysteresis so it never flaps. A manual
 // choice (特效 高/低) pins it; the auto path only runs while manual < 0.
 let ema=1/60,cool=0
 function auto(dt){
  if(!(dt>0))return level
  ema=ema*.88+min(dt,.2)*.12
  if(manual>=0)return level
  cool-=dt
  if(cool>0)return level
  if(ema>.022&&level>.5){level=0;cool=2.5}
  else if(ema<.0185&&level<.5){level=1;cool=3.5}
  return level
 }
 // Particles use CSS pixels, not screen fractions. Keep input feedback at every quality.
 function spray(kind,power){
  let count=kind===0?20:kind===1?8:14
  if(mobile)count=Math.ceil(count*.5)
  if(!level||!full)count=Math.ceil(count*.5)
  for(let i=0;i<count;i++){
   const p=pool[head];head=(head+1)%pool.length
   p.kind=kind;p.t=p.max=kind===2?.52:rnd(.2,.43)
   const side=i%2?1:-1
   p.x=side*rnd(12,64);p.y=kind===2?-64:-12
   p.vx=side*rnd(60,220)*power;p.vy=-rnd(65,197)*power
  }
 }
 function start(){pulse=.72;win=false;spray(2,.9);gate=.36;gateHue=1}
 function burstHit(power){hit=.24; spray(0,.6+.6*power)}
 function burstGraze(){hit=.1;spray(1,.7)}
 function sparkle(){collect=.48;spray(2,1)}
 function settle(ok){pulse=.52;win=ok;if(ok)sparkle()}
 function reset(){collect=pass=gate=pulse=hit=0;for(const p of pool)p.t=0;celebTimer=0;celebActive=false;celebKind=-1;for(const c of celebPool)c.active=false}
 // Horizon-style roadside spray pool (pink / blue / purple / orange), zero per-frame allocations.
 const SPRAY_COLORS=['#ff3fa4','#29b8ff','#9b59ff','#ff8c24']
 const celebPool=Array.from({length:mobile?96:168},()=>({s:0,lane:0,y:0,vs:0,vlane:0,vy:0,age:0,max:1,delay:0,size:1,col:0,kind:0,active:false}))
 let celebHead=0,celebTimer=0,celebKind=-1,celebTotal=0,celebActive=false,celebLastDur=0
 const celebEvents={0:0,1:0,2:0}
 function celebrate(kind=0){
  const k=kind===2?2:kind===1?1:0
  celebKind=k;celebEvents[k]=(celebEvents[k]||0)+1;celebTotal++
  const sm=(typeof SAMPLE_M==='number'&&SAMPLE_M>0)?SAMPLE_M:2
  const baseS=(typeof idx==='number'?idx:0)
  const stations=k===2?[7,13,19,25,32,39]:k===1?[10,20,30]:[8,16,24,32]
  const dur=k===2?3.6:k===1?2.4:3.0
  let count=k===2?(mobile?68:132):k===1?(mobile?28:52):(mobile?44:84)
  // 低画质只减少粒子数量，绝不关闭喷雾（流畅档减半，每个检查点/终点至少保留 10 粒）。
  const tier=typeof visual!=='undefined'?visual.tier:2
  count=Math.round(count*(tier>=3?1.12:tier===2?1:tier===1?.8:.5))
  if(!level)count=Math.round(count*.7)
  count=Math.max(10,count)
  const delayMax=k===2?1.65:k===1?.95:1.35
  const lifeMin=k===2?1.5:k===1?1.15:1.35
  const lifeMax=k===2?2.1:k===1?1.55:1.85
  celebTimer=Math.max(celebTimer,dur);celebLastDur=dur;celebActive=true
  for(let i=0;i<count;i++){
   const c=celebPool[celebHead];celebHead=(celebHead+1)%celebPool.length
   const side=i%2?1:-1
   const distM=stations[i%stations.length]+rnd(-1.8,1.8)
   c.s=baseS+distM/sm
   c.lane=side*rnd(5.6,k===2?9.4:8.4)
   c.y=rnd(.15,.9)
   c.vs=rnd(-.25,.55)/sm
   c.vlane=side*rnd(.5,k===2?2.8:2.1)
   c.vy=rnd(k===2?4.2:3.1,k===2?9.6:k===0?7.4:5.8)
   c.delay=rnd(0,delayMax)
   c.age=0;c.max=rnd(lifeMin,lifeMax)
   c.size=rnd(k===2?1.15:.85,k===2?2.25:k===0?1.75:1.35)
   c.col=i%SPRAY_COLORS.length
   c.kind=k;c.active=true
  }
  // 合成音效与喷雾同步：检查点短促、终点最强最长。无外部音频文件。
  if(k===1||k===2)try{if(typeof roadfx!=='undefined')roadfx.sfx(k===2?'finish':'checkpoint')}catch(e){window.__roadfxErr=String(e)}
  return {kind:k,count,duration:dur,total:celebTotal}
 }
 function update(dt){
  collect=max(0,collect-dt);pass=max(0,pass-dt);gate=max(0,gate-dt)
  pulse=max(0,pulse-dt);hit=max(0,hit-dt)
  for(const p of pool)if(p.t>0){
   p.t-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=(p.kind===2?140:550)*dt
  }
  if(celebTimer>0)celebTimer=max(0,celebTimer-dt)
  let anyActive=false
  for(const c of celebPool)if(c.active){
   if(c.delay>0){c.delay-=dt;anyActive=true;continue}
   c.age+=dt
   if(c.age>=c.max){c.active=false;continue}
   c.s+=c.vs*dt;c.lane+=c.vlane*dt;c.y+=c.vy*dt
   c.vy-=1.55*dt
   anyActive=true
  }
  celebActive=anyActive||celebTimer>0
 }
 // Soft additive kernels are baked once. Colour is carried by the highlights themselves.
 const palette=['#198cff','#49eeff','#ff3d1d','#ffa21f','#7b4aff','#ff359e','#cff7ff','#3cffba']
 const sprites=palette.map(c=>{
  const el=document.createElement('canvas');el.width=el.height=128
  const g=el.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64)
  r.addColorStop(0,c);r.addColorStop(.13,c+'cf');r.addColorStop(.42,c+'52');r.addColorStop(1,c+'00')
  g.fillStyle=r;g.fillRect(0,0,128,128);return el
 })
 const spraySprites=SPRAY_COLORS.map(c=>{
  const el=document.createElement('canvas');el.width=el.height=128
  const g=el.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64)
  r.addColorStop(0,c+'e8');r.addColorStop(.28,c+'9c');r.addColorStop(.62,c+'38');r.addColorStop(1,c+'00')
  g.fillStyle=r;g.fillRect(0,0,128,128);return el
 })
 function glow(g,i,x,y,rx,ry,alpha){
  if(alpha<.006)return
  const prev=g.globalAlpha
  g.globalAlpha=prev*min(1,alpha)
  g.drawImage(sprites[i],x-rx,y-ry,2*rx,2*ry)
  g.globalAlpha=prev
 }
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 let pass=0,passSide=1,collect=0,gate=0,gateHue=1
 function overtake(side){pass=.46;passSide=side}
 function crossGate(kind){gate=.46;gateHue=kind===0?1:kind===1?3:4}
 // A ribbon is tapered at its trailing edge, with one reflected streak underneath.
 function ribbon(g,x,y,dx,dy,r,color,opacity,bow){
  g.save();g.translate(x,y);g.globalAlpha=opacity;g.fillStyle=color
  g.beginPath();g.moveTo(-r,0);g.quadraticCurveTo(dx*.49+bow-r*.58,dy*.58,dx,dy)
  g.quadraticCurveTo(dx*.49+bow+r*.58,dy*.58,r,0);g.fill();g.restore()
 }
 function plume(g,x,y,scale,port,power,angleY){
  const t=elapsed*21+port*4,heat=power*(.94+.06*sin(t))
  const len=scale*(.61+.075*sin(t)+.047*sin(t*2.7))*heat
  const width=scale*(garage.current.id==='p1'?.124:.092)
  g.save();g.translate(x,y);g.rotate(angleY)
  glow(g,0,0,len*.56,width*3.7,len*1.2,heat*.92)
  glow(g,1,0,0,width*5,width*1.46,heat*.85)
  glow(g,6,0,0,width*7,width*.28,heat*.55)
  for(let j=0;j<3;j++){
   const k=j===0?1.39:j===1?1:.64
   const r=width*(1.3-.32*j),l=len*k,side=width*.27*sin(t+j)
   g.globalAlpha=heat*(j?.94:.7)
   g.fillStyle=wonders.found('phantom')?(j===0?'#173bff':j===1?'#436aff':'#bfdcff'):j===0?'#5634ff':j===1?'#008aff':'#9effff'
   g.beginPath();g.moveTo(-r*.72,-1)
   g.bezierCurveTo(-r*1.43,l*.23,-r*.35,l*.52,side,l)
   g.bezierCurveTo(r*.38,l*.61,r*1.42,l*.18,r*.72,-1);g.fill()
  }
  g.fillStyle='#ffffff';g.beginPath();g.ellipse(0,len*.11,width*.5,len*.23,0,0,PI*2);g.fill()
  if(level&&!reduce.matches)for(let j=0;j<(mobile?6:12);j++){
   const life=(elapsed*(2.2+j%3)+j*.618)%1
   const px=width*(.9+life)*(j%2?1:-1)*(.45+.54*sin(j*7))
   g.globalAlpha=heat*(1-life);g.fillStyle=j%3?'#59dcff':'#f0fcff'
   g.fillRect(px,len*(.23+life*1.54),max(.78,width*.11),len*(.06+.17*life))
  }
  g.restore()
 }
 // Attach highlights to the rear plane rather than fixed screen coordinates.
 function vehicle(g,x,y,bw,power,tilt,night,lit){
  const id=garage.current.id,brake=!!keys.s,turning=clamp(tilt,-.48,.48)
  const rich=level&&!reduce.matches,run=abs(speed)>5
  const boost=power*(reduce.matches?.42:1)
  const streak=clamp(max(boost*.9,slip*.8,pass*1.7),0,1)
  const lampH=id==='p1'?.237:id==='svj'?.255:.315
  g.save();g.globalCompositeOperation='lighter'
  const tailY=y-bw*lampH
  for(let side=-1;side<=1;side+=2){
   const lx=x+side*bw*(id==='p1'?.334:.32)
   const ly=tailY+side*turning*bw*.12
   const glowAmt=brake?.91:night?.38:.15
   glow(g,2,lx,ly,bw*.188,bw*.061,glowAmt)
   glow(g,2,lx,ly,bw*.29,bw*.011,glowAmt*.91)
   if(brake||night||streak>.07)glow(g,2,x+side*bw*.35,y+bw*.092,bw*.16,bw*.36,brake?.48:.15)
   if(streak>.05&&run&&rich){
    const dx=(side*(.15+.17*streak)-turning*1.27)*bw,dy=bw*(.17+.44*streak)
    ribbon(g,lx,ly,dx,dy,bw*.047,'#ff0a22',streak*.22,0)
    ribbon(g,lx,ly,dx,dy,bw*.013,'#ff2814',streak*.72,0)
    ribbon(g,lx,ly+.018*bw,dx*.8,dy*.62,bw*.005,'#ff8657',streak*.85,0)
   }
   if(run&&(boost>.05||slip>.16)){
    const wx=x+side*bw*.405,dx=(side*.44-turning*1.42)*bw,dy=bw*.61
    const tint=slip>boost?3:1,amt=max(boost,slip)
    glow(g,tint,wx,y,bw*.13,bw*.24,.31*amt)
    if(rich&&slip>.26){
     const amount=slip*.88
     for(let i=0;i<(mobile?9:18);i++){
      const u=(elapsed*(2.2+(i%4)*.15)+i*.61803)%1
      const px=wx+dx*u*(.64+.44*sin(i*37)),py=y+dy*u*(.65+.24*sin(i*3.4))-.12*bw*sin(PI*u)
      g.globalAlpha=(1-u)*amount;g.strokeStyle=i%3?'#ff9230':'#fff1a6'
      g.lineWidth=max(1,bw*.008);g.beginPath();g.moveTo(px,py);g.lineTo(px+dx*.055,py+dy*.035);g.stroke()
     }
     g.globalAlpha=1
    }
    if(rich){
     ribbon(g,wx,y,dx,dy,bw*.035,palette[tint],.32*amt,0)
     ribbon(g,wx,y,dx,dy,bw*.007,'#ffeedd',.57*amt,0)
    }
   }
  }
  if(power>.04){
   glow(g,0,x,y+bw*.14,bw*.68,bw*.26,power*.69)
   glow(g,1,x,y+bw*.07,bw*.52,bw*.034,power*.54)
   if(lit)for(const port of garage.current.exhausts){
    if(garage.current.goals){
     const point=garage.ports[garage.current.exhausts.indexOf(port)]
     const scale=bw*min(1.55,.95/garage.current.spriteWidth)
     plume(g,x+point[0]*scale,y+point[1]*scale,bw*.44,port,power,-port*.42+turning)
     continue
    }
    const h=id==='p1'?.176:id==='svj'?.196:.119
    plume(g,x+port*bw*.46,y-bw*h,bw*.44,port,power,-port*.42+turning)
   }
  }
  g.restore()
 }
 function jets(g,cam,w,h,power,night){
  const car=garage.current,d=cam.dir,e=cam.eye,n=hypot(d[0],d[2])
  const f=h*.5*cam.scale*(1-.025*clamp(abs(speed)/55,0,1)-.025*force)
  const a=sin(yaw),b=cos(yaw),tilt=angle(yaw-heading)
  for(let j=-1;j<car.exhausts.length;j++){
   const port=j<0?0:car.exhausts[j],back=car.goals?.21-car.tail:2.22,dx=port*b-back*a,dz=-port*a-back*b
   const height=j<0?0:car.goals?car.exhaustY+(car.id==='apollo'&&port===0?.17:0):car.id==='p1'?.72:car.id==='svj'?.52:.33
   const u=X+dx-e[0],v=Y+height+gradient[0]*dx+gradient[1]*dz-e[1],z=Z+dz-e[2]
   const depth=u*d[0]+v*d[1]+z*d[2]
   if(depth<1)continue
   const s=f/depth,x=w*.5+s*(u*d[2]-z*d[0])/n,y=h*.5-s*(v*n-d[1]*(u*d[0]+z*d[2])/n)
   if(j<0)vehicle(g,x,y,s*2.05,power,tilt,night,false)
   else if(power>.05&&!streaming())plume(g,x,y,s,port,power,clamp(tilt*1.75-port*.39,-1,1))
  }
 }
 function sweep(g,w,h,base,k,power){
  if(hit>0||pulse>0||gate>0||pass>0){
   const color=hit>0?2:pulse>0?(win?7:3):gate>0?gateHue:1
   const amount=max(hit*3,pulse*1.4,gate*1.25,pass*1.45)
   for(let side=-1;side<=1;side+=2){
    if(pass>0&&!hit&&!pulse&&!gate&&side!==passSide)continue
    const x=side<0?0:w
    glow(g,color,x,h*.53,w*.24,h*.85,amount)
    glow(g,color,x,h*.52,w*.46,h*.016,amount*.72)
   }
  }
  if(collect>0){
   const t=1-collect/.48
   glow(g,3,w*.5,base-78*k,180*k,14*k,collect*1.65)
   glow(g,3,w*.5,base-78*k,105*k,90*k,collect*.7)
   g.strokeStyle='#ffb93c';g.lineWidth=1.6*k;g.globalAlpha=collect*1.5
   g.beginPath();g.ellipse(w*.5,base-53*k,k*(37+t*138),k*(18+t*47),0,PI,PI*2);g.stroke()
  }
  g.globalAlpha=1
  if(power<.04||reduce.matches)return
  const burstIn=smooth(clamp((burst-2.14)/.51,0,1)),intensity=min(1,power*(1+burstIn))
  const x0=w*(.5+look*.16),y0=h*.414
  const count=level?(mobile?34:68):14
  for(let i=0;i<count;i++){
   const a=i*2.39996,q=(elapsed*(1.7+i%5*.26)+i*.577)%1
   const x=cos(a)*w,y=sin(a)*h,dist=.235+.39*q*q
   const len=(.06+.18*q+.09*burstIn)*(i%3===1?.48:1)
   if(abs(x)*dist<w*.203&&abs(y)*dist<h*.28)continue
   const px=x0+x*dist,py=y0+y*dist
   g.strokeStyle=i%6===0?'#9849ff':i%3?'#50c7ff':'#e6fcff'
   g.globalAlpha=intensity*(.1+.59*q)
   g.lineWidth=k*(i%4===0?2.8:1.3)
   g.beginPath();g.moveTo(px,py);g.lineTo(px+x*len,py+y*len);g.stroke()
  }
  g.globalAlpha=1
  for(let side=-1;side<=1;side+=2){
   const x=side<0?0:w
   glow(g,0,x,h*.55,w*.22,h*.73,intensity*.56)
   glow(g,4,x,h*.76,w*.41,h*.34,intensity*.38)
  }
 }
 function roadside(g,w,h,cam){
  if(reduce.matches||!cam||mode!=='play')return
  const stride=Math.max(1,Math.round(180/SAMPLE_M)),origin=Math.floor(idx/stride)*stride
  const d=cam.dir,n=Math.hypot(d[0],d[2])||1,f=h*.5*cam.scale
  const project=(x,y,z)=>{
   x-=cam.eye[0];y-=cam.eye[1];z-=cam.eye[2]
   const depth=x*d[0]+y*d[1]+z*d[2]
   if(depth<2||depth>115)return null
   return [w*.5+f/depth*(x*d[2]-z*d[0])/n,h*.5-f/depth*(y*n-d[1]*(x*d[0]+z*d[2])/n),f/depth]
  }
  g.save();g.beginPath();g.rect(0,h*.12,w,h*.79);g.clip()
  for(let station=-1;station<=1;station++){
   const index=wrap(origin+station*stride),p=at(index),r=road(index)
   const t=(sceneTime+index*.017)%4.8
   if(t>2.15&&Math.floor(index/stride)%2===0)continue
   const confetti=Math.floor(index/stride)%2===0,count=level?(mobile?12:22):6
   for(const sign of [-1,1]){
    const x=p[0]+r[1]*sign*7.2,z=p[2]-r[0]*sign*7.2
    if(!confetti){cup.fountain(g,project,x,p[1],z,sign,r,t,level);continue}
    for(let j=0;j<count;j++){
     const q=(j*.6180339)%1,age=t-j*.024
     if(age<0||age>1.45)continue
     const height=confetti?age*(7+q*3)-3.2*age*age:age*6
     const spread=age*(confetti?2.6:1.15),a=j*2.39996
     const v=project(x+Math.cos(a)*spread,p[1]+.12+height,z+Math.sin(a)*spread)
     if(!v)continue
     g.globalAlpha=(1-age/1.5)*(confetti?.9:.12)
     if(confetti){
      g.fillStyle=palette[j%palette.length]
      g.save();g.translate(v[0],v[1]);g.rotate(a+age*4)
      g.fillRect(-v[2]*.055,-v[2]*.13,Math.max(1,v[2]*.11),Math.max(2,v[2]*.26));g.restore()
     }else{
      g.fillStyle='#d5edf2';g.beginPath();g.ellipse(v[0],v[1],v[2]*(.1+age*.28),v[2]*(.16+age*.35),0,0,Math.PI*2);g.fill()
     }
    }
   }
  }
  g.restore()
 }
 function drawCelebration(g,w,h,cam){
  if(!celebActive||!cam||typeof at!=='function'||typeof road!=='function')return
  const d=cam.dir,n=Math.hypot(d[0],d[2])||1,f=h*.5*cam.scale
  const project=(x,y,z)=>{
   x-=cam.eye[0];y-=cam.eye[1];z-=cam.eye[2]
   const depth=x*d[0]+y*d[1]+z*d[2]
   if(depth<2||depth>130)return null
   return [w*.5+f/depth*(x*d[2]-z*d[0])/n,h*.5-f/depth*(y*n-d[1]*(x*d[0]+z*d[2])/n),f/depth]
  }
  // Keep top HUD bar and bottom controls / speedometer clear.
  g.save()
  g.beginPath();g.rect(0,h*.14,w,h*.68);g.clip()
  g.globalCompositeOperation='lighter'
  const showConfetti=!reduce.matches&&level
  for(const c of celebPool){
   if(!c.active||c.delay>0)continue
   const u=c.age/c.max
   const si=Math.floor(c.s),frac=c.s-si
   const p=at(si),q=at(si+1),r=road(si)
   const wx=p[0]+(q[0]-p[0])*frac+r[1]*c.lane
   const wy=p[1]+(q[1]-p[1])*frac+c.y
   const wz=p[2]+(q[2]-p[2])*frac-r[0]*c.lane
   const v=project(wx,wy,wz)
   if(!v)continue
   const px=v[0],py=v[1],sc=v[2]
   // Exclude central car silhouette zone so spray never covers the player car.
   if(Math.abs(px-w*.5)<w*.15&&py>h*.50)continue
   const fade=Math.sin(u*Math.PI)
   const boost=c.kind===2?.92:c.kind===0?.78:.64
   const rad=Math.min(w*.13,Math.max(8,sc*c.size*(.9+u*1.75)))
   const alpha=clamp(fade*boost*(.95-.35*u),0,.88)
   g.globalAlpha=alpha
   g.drawImage(spraySprites[c.col],px-rad,py-rad*.88,rad*2,rad*1.76)
   if(showConfetti&&((c.col+(c.kind))&1)===0){
    const sz=Math.max(2,Math.min(7,sc*.13))
    g.globalAlpha=alpha*.95
    g.fillStyle=SPRAY_COLORS[(c.col+1)%SPRAY_COLORS.length]
    g.fillRect(px-sz*.5,py-sz*.5,sz,sz*1.6)
   }
  }
  g.restore()
 }
 function streaming(){
  return full&&view!==1&&window.ChijingFX4?.pool&&effects.particles&&effects.jets
 }
 function draw(g,w,h,cam,speedN,power,sparse){
  // 覆盖层不阻塞主循环：帧时间超标（sparse）时只画彩色喷雾和 HUD 反馈。
  if(!sparse)roadside(g,w,h,cam)
  drawCelebration(g,w,h,cam)
  const k=clamp(min(w/900,h/480),.55,1.6),base=h*(view===1?.63:view===2?.73:w<h?.68:.78)
  g.save();g.globalCompositeOperation='lighter'
  if(full&&view!==1&&!sparse)jets(g,cam,w,h,power,nightRoad()||inTunnel())
  sweep(g,w,h,base,k,power)
  for(const p of pool)if(p.t>0){
   if(p.kind!==2&&streaming())continue
   const x=w*.5+p.x*k,y=base+p.y*k
   g.globalAlpha=p.t/p.max;g.strokeStyle=p.kind===2?'#ffce49':'#ff8626';g.lineWidth=2*k
   g.beginPath()
   if(p.kind===2){
    const r=k*(3+sin(p.t*21)*2)
    g.moveTo(x-r,y);g.lineTo(x+r,y);g.moveTo(x,y-1.4*r);g.lineTo(x,y+1.4*r)
   }else{g.moveTo(x,y);g.lineTo(x-p.vx*k*.042,y-p.vy*k*.042)}
   g.stroke()
  }
  g.restore()
 }
 return {impacts:pool,update,draw,reset,glow,vehicle,overtake,crossGate,burstHit,burstGraze,sparkle,settle,setLevel,setAuto,toggle,auto,start,celebrate,finale:()=>{celebrate(2);settle(true)},
  get celebration(){return {active:celebActive,lastKind:celebKind,duration:celebLastDur,remaining:+celebTimer.toFixed(2),total:celebTotal,events:{...celebEvents},colors:[...SPRAY_COLORS]}},
  get reduced(){return reduce.matches},get ema(){return ema},get level(){return level},get manual(){return manual}}
})()
