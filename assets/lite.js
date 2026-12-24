function flat(trees,range,car){
 const g=canvas.getContext('2d',{alpha:false})
 const grain=document.createElement('canvas')
 grain.width=grain.height=192
 let p=grain.getContext('2d')
 for(let i=0;i<4000;i++){p.fillStyle=i%2?'#fff1':'#0002';p.fillRect(Math.random()*192,Math.random()*192,1.2,1.4)}
 const pools=document.createElement('canvas')
 pools.width=512;pools.height=512
 const b=pools.getContext('2d')
 b.save();b.translate(0,512);b.scale(1,-1);b.drawImage(range,0,0,512,512);b.restore()
 b.globalCompositeOperation='destination-in'
 const bitmap=b.createImageData(512,512)
 for(let y=0;y<512;y++)for(let x=0;x<512;x++){
  const n=sin(.037*x+.054*y)+.8*cos(.021*y-.023*x)+.7*sin(.13*x+.17*y)+.33*cos(x*.32-y*.61)
  bitmap.data[(y*512+x)*4+3]=clamp(34+n*31+Math.random()*58,0,137)
 }
 const mask=document.createElement('canvas');mask.width=mask.height=512;mask.getContext('2d').putImageData(bitmap,0,0);b.drawImage(mask,0,0)
 const wet=g.createPattern(pools,'repeat')
 const fill=g.createPattern(grain,'repeat')
 const crowns=[]
 for(let k=0;k<4;k++){
  let c=document.createElement('canvas');c.width=c.height=384
  c.getContext('2d').drawImage(trees,k%2*627+10,Math.floor(k/2)*627+10,607,607,0,0,384,384)
  crowns.push(c)
 }
 const trafficPaint=['hue-rotate(194deg) brightness(0.82)','grayscale(1) brightness(1.312)','hue-rotate(-25deg) brightness(0.82)','hue-rotate(130deg) brightness(0.82)'].map(filter=>{
  let c=document.createElement('canvas');c.width=320;c.height=182
  let b=c.getContext('2d');b.filter=filter;b.drawImage(car,0,0,320,182);return c
 })
 function shade(y,h,c1,c2){let l=g.createLinearGradient(0,y,0,y+h);l.addColorStop(0,c1);l.addColorStop(1,c2);return l}
 function path(c,x,y,x1,y1,x2,y2,x3,y3,x4,y4,x5,y5){
  g.fillStyle=c;g.beginPath();g.moveTo(x,y);g.lineTo(x1,y1);g.lineTo(x2,y2)
  if(x3!==undefined)g.lineTo(x3,y3)
  if(x4!==undefined){g.lineTo(x4,y4);g.lineTo(x5,y5)}
  g.closePath();g.fill()
 }
 const sides=[-1,1],tracks=[1.31,3.55],rails=[.38,.78],lights=[.6,3.4],views=[[0,0,380],[418,0,409],[836,0,320]]
 // Cached ribbons for the low-power night sky.
 const polarSky=document.createElement('canvas');polarSky.width=1024;polarSky.height=256
 const a=polarSky.getContext('2d')
 const curtain=a.createLinearGradient(0,0,0,150)
 curtain.addColorStop(0,'#8867ff00');curtain.addColorStop(.45,'#7996f780');curtain.addColorStop(.93,'#44f9b4df');curtain.addColorStop(1,'#4affb900')
 a.fillStyle=curtain
 for(let x=0;x<1024;x++){
  a.globalAlpha=.46+.19*sin(x*1.6)+.24*sin(x*.13)
  a.save();a.translate(x,-24+sin(x*.022)*19+cos(x*.041)*8);a.fillRect(0,0,1,150);a.restore()
 }
 a.globalAlpha=.65;a.fillStyle='#fff'
 for(let i=0;i<210;i++)a.fillRect((i*2197)%1024,(i*95)%121,1.4,1.4)
 const section=Array.from({length:63},()=>({x:0,y:0,s:0,i:0}))
 const layerPts=[]
 const lamps=new Float32Array(3*132),cars=[],matrix=new DOMMatrix()
 // Landmark silhouettes for the Canvas renderer. The 3D view builds gate/lighthouse geometry
 // in terrain.js; without this the light renderer announced a discovery with no landmark on
 // screen at all. Same sample, same lateral offset, one flat silhouette per landmark kind.
 function liteBeacon(x,y,s,lm){
  const glow=region===1?'#ffd08a':region===2?'#7ef0ff':'#eaf9ff'
  const body=region===1?'#f1e7d8':region===2?'#1b2440':'#dfeef8'
  const accent=region===1?'#e2453a':region===2?'#5ad9ff':'#9fd8f2'
  const post=(bx,top,wid,col)=>{g.fillStyle=col;g.fillRect(bx-wid*s,y-top*s,wid*2*s,top*s)}
  if(lm.id==='frost-peak'||lm.id==='coast-lighthouse'){
   const peak=lm.id==='frost-peak',bands=peak?4:6,top=peak?11:13,wid=peak?1.5:.95,bx=x+13*s
   for(let k=0;k<bands;k++){
    const y0=y-top*s*k/bands,y1=y-top*s*(k+1)/bands
    const r0=wid*s*(1-k/bands*.45),r1=wid*s*(1-(k+1)/bands*.45)
    g.fillStyle=k%2?accent:body
    g.beginPath();g.moveTo(bx-r0,y0);g.lineTo(bx+r0,y0);g.lineTo(bx+r1,y1);g.lineTo(bx-r1,y1);g.closePath();g.fill()
   }
   g.fillStyle=glow;g.beginPath();g.arc(bx,y-top*s-wid*s*.3,wid*s*.53,0,PI*2);g.fill()
  }else if(lm.id==='frost-icefield'){
   for(const k of [-1,1])for(let j=0;j<3;j++){
    const bx=x+k*(7+j*2.6)*s,h=4.6+j*1.3
    post(bx,h,.4,body);post(bx,h+.24,.52,glow)
   }
  }else{
   // Gate: two posts, a beam and a lit sign between them.
   for(const k of [-1,1])post(x+k*6.4*s,4.7,.14,body)
   g.fillStyle=glow;g.fillRect(x-6.7*s,y-4.78*s,13.4*s,.3*s)
   g.fillStyle=body;g.fillRect(x-2.9*s,y-4.4*s,5.8*s,1.1*s)
   g.fillStyle=glow;g.fillRect(x-2.2*s,y-4.2*s,4.4*s,.5*s)
  }
 }
 return ()=>{
 let [falls,snow,dusk,tunnel,rain]=climate(idx)
 let W=canvas.width,H=canvas.height,menu=mode==='menu',wide=W>H
 let horizon=(wide?.421:.479)*H,mid=(menu&&wide?.701:.5)*W
 let zoom=(menu?1.45:view==2?.88:1)*min(H,W*.83)*(1-.081*force)
 let size=max(W*1.08,H*1.67),height=size/3,start=horizon-height*.9
 g.fillStyle=region===3?shade(0,horizon,'#7fa6c4','#e2ecf3'):shade(0,horizon,'#4487c8','#c6dfed');g.fillRect(0,0,W,H)
 let pan=-(size-W)*(.52+sin(heading)*.4)
 if(MAP.id==='fuji'){size=max(W*1.24,H*1.6);height=size*.46;start=horizon-height*.9;pan=-(size-W)*(.45+.41*sin(heading-atan2(...road(0).slice(0,2))))}
 const panorama=regionSky(range)
 // Nearest-neighbour sampling would cut each panorama blit from 1.32 to 0.32 ms, but it visibly
 // changes the sky (the smooth gradient bands, 5% of the frame moved by >8 levels in the A/B),
 // which is not a trade worth 3 ms on the fallback renderer. Smoothing stays on.
 g.drawImage(panorama,0,0,panorama.width,panorama.height*.9,pan,start,size,height*.9)
 if(region===1&&weather!==3&&tunnel<1){
  const startDir=road(0),diff=angle(atan2(startDir[0],startDir[1])-.21-heading)
  const sx=W*.5+zoom*diff,sy=horizon-.105*zoom
  g.save();g.globalCompositeOperation='lighter';g.globalAlpha=(1-tunnel)*(1-.82*rain)
  fx.glow(g,3,sx,sy,zoom*.45,zoom*.42,.68)
  fx.glow(g,3,sx,sy,zoom*.49,zoom*.012,.5)
  g.fillStyle='#ffdc92';g.beginPath();g.arc(sx,sy,zoom*.021,0,2*PI);g.fill();g.restore()
 }
 g.save();g.translate(0,horizon);g.scale(1,-1);g.drawImage(panorama,0,0,panorama.width,panorama.height*.9,pan,start-horizon,size,height*.9);g.restore()
 g.fillStyle=shade(horizon,H-horizon,region===1?'#da846b44':region===2?'#0b105344':region===3?'#c6d6e155':'#14898585',region===1?'#305675':region===2?'#081636':region===3?'#46596b':'#097973');g.fillRect(0,horizon,W,H-horizon)
 views[0][1]=falls;views[1][1]=snow;views[2][1]=dusk
 for(let [y,alpha,cut] of views){
  if(alpha<=0)continue
  g.save();g.globalAlpha=alpha
  g.drawImage(vistas,0,y+1,1254,cut,pan,0,size,horizon)
  g.translate(0,horizon);g.scale(1,-1);g.globalAlpha=alpha*.72
  g.drawImage(vistas,0,y+1,1254,cut,pan,-H*.61,size,H*.61);g.restore()
 }
 const china=MAP.id==='jiuzhou'
 const scenery=i=>MAP.id==='fuji'?([1,1,1,1,6,6,0,0][sector(i)]):MAP.id==='xueling'?(sectionAt(i/N).id==='cl'?3:4):china?(sectionAt(i/N).id==='sub'?5:0):sector(i)
 if(china){
  const [row,next,blend]=cities.view(idx)
  g.save()
  for(const [r,opacity] of [[row,1],[next,blend]]){
   if(!opacity)continue
   g.globalAlpha=opacity
   g.drawImage(cityAtlas,0,cityAtlas.height*r/5+2,cityAtlas.width,cityAtlas.height*.2-4,pan,0,size,horizon*1.16)
   g.save();g.translate(0,horizon);g.scale(1,-1);g.globalAlpha=opacity*.72
   g.drawImage(cityAtlas,0,cityAtlas.height*r/5+2,cityAtlas.width,cityAtlas.height*.17,pan,-H*.6,size,H*.6);g.restore()
  }
  const show=fest.frame(sceneTime)
  if(show){
   g.globalAlpha=1;g.fillStyle='rgba(6,5,20,'+(.68*fest.dark)+')';g.fillRect(0,0,W,horizon)
   g.drawImage(show,0,0,W,horizon)
   g.save();g.translate(0,horizon);g.scale(1,-.72);g.globalAlpha=.35
   g.drawImage(show,0,0,W,horizon);g.restore()
  }
  if(row===4){
   g.globalAlpha=.34
   for(let j=0;j<46;j++){
    const x=(j*.618%1)*W,y=horizon*(.22+.72*((sceneTime*.82+j*.154)%1))
    g.fillStyle='#ffe3bc';g.fillRect(x,y,2,4+j%13)
   }
  }
  if(tunnel>0){
   g.globalAlpha=tunnel;g.drawImage(reefAtlas,pan,0,size,H)
   for(let j=0;j<38;j++){
    const x=(sceneTime*(16+j%4*8)+j*197)%(W+60)-30,y=H*(.12+.24*((j*17)%37)/37)+sin(sceneTime+j)*5,r=3+j%7
    g.fillStyle=j%3?'#ffc883':'#8ad6f5';g.beginPath();g.ellipse(x,y,r,r*.45,0,0,2*PI);g.fill()
    path(g.fillStyle,x-r*.6,y,x-r*1.55,y-r*.6,x-r*1.55,y+r*.6)
   }
  }
  g.restore()
 }else if(tunnel>0){
  g.fillStyle='rgba(13,23,36,'+tunnel+')';g.fillRect(0,0,W,H)
 }
 let [a,b]=road(idx),p0=at(idx)
 let ahead=(X-p0[0])*a+(Z-p0[2])*b,offset=(X-p0[0])*b-(Z-p0[2])*a
 let rot=angle(heading+look*.6-atan2(a,b))
 // Sample by distance along the active road so the horizon remains stable on hairpins.
 let camHeight=menu?1.84:view===2?4.3:view===1?1.13:view===3?1.5:2.5
 let follow=menu?5.1:view===2?10:view===1?0:view===3?8.4:7.6
 matrix.a=size/512;matrix.d=H*.91/512;matrix.e=pan;matrix.f=horizon;wet.setTransform(matrix)
 matrix.a=matrix.d=1;matrix.e=0;matrix.f=(progress*SAMPLE_M+ahead)*16%192;fill.setTransform(matrix)
 let asphalt=shade(horizon,H-horizon,'#505864','#121a27')
 let count=0
 // Every sample costs ~20 path fills, and beyond ~50 m the rows land 1–2 px apart on screen.
 // Stepping the far half of the list (each quad then spans two or three rows) removes a third
 // of the fills with no visible seam; the road under and just ahead of the car stays 1:1.
 for(let j=-5;j<58;j+=j>40?3:j>24?2:1){
  let i=(idx+j+N)%N,point=at(i),z=SAMPLE_M*j-ahead+follow
  if(z<.6)continue
  let scale=zoom/z,side=(point[0]-p0[0])*b-(point[2]-p0[2])*a
  let x=mid+scale*(side-offset-clamp(rot,-.6,.6)*(z-follow)*.64)
  // Same elevation the 3D renderer reads from the route, so crests and dips match.
  let y=horizon+scale*(camHeight-(point[1]-p0[1]))
  const slot=section[count++];slot.x=x;slot.y=y;slot.s=scale;slot.i=i
 }
 if(count<2)return
 // On tall screens the first visible road sample can end above the lower edge.
 // Continue its perspective along the near segment so the water cannot show through.
 const nearRow=section[0],nextRow=section[1]
 if(nearRow.y<H){
  const extra=(H+2-nearRow.y)/max(1,nearRow.y-nextRow.y)
  nearRow.x+=(nearRow.x-nextRow.x)*extra
  nearRow.s+=(nearRow.s-nextRow.s)*extra
  nearRow.y=H+2
 }
 let first=section[count-1]

 let lampCount=0
 cars.length=0;for(const npc of traffic)if(npc.gap> -1.8&&npc.gap<55)cars.push(npc)
 const tint=scenery(idx)
 if(tint!==3&&(!china||tint!==5)){g.fillStyle=region===2?'#1d2038':region===1?'#7b4e3f':region===3?'#c4d4e0':tint==4?'#91a6b5':'#5e4e33';g.fillRect(first.x+5*first.s,first.y,W,H)}
 // ---- pass 2: road surface and markings, one fill per layer ------------------------------
 // Each quad spans y+1.6 → Y2-.4, so adjacent rows never overlap, and rows of one layer are
 // coplanar. A whole layer can therefore be accumulated across every sample and filled once:
 // 1468 path fills per frame became ~370 (measured with lite-profile.mjs). Order inside a
 // layer stays far → near, and the layer order below is exactly the order the old per-sample
 // loop drew them in (ground → shoulder → asphalt → wet → tunnel → shadow → grain → markings).
 let layerStyle=null;layerPts.length=0
 function flushLayer(){
  if(!layerPts.length){layerStyle=null;return}
  g.fillStyle=layerStyle;g.beginPath()
  for(let i=0;i<layerPts.length;i+=8){
   g.moveTo(layerPts[i],layerPts[i+1]);g.lineTo(layerPts[i+2],layerPts[i+3])
   g.lineTo(layerPts[i+4],layerPts[i+5]);g.lineTo(layerPts[i+6],layerPts[i+7]);g.closePath()
  }
  g.fill();layerPts.length=0;layerStyle=null
 }
 function lay(style,x1,y1,x2,y2,x3,y3,x4,y4){
  if(style!==layerStyle){flushLayer();layerStyle=style}
  layerPts.push(x1,y1,x2,y2,x3,y3,x4,y4)
 }
 function band(j,style,l,r){
  const A=section[j],B=section[j+1]
  lay(style,A.x+l*A.s,A.y+1.6,A.x+r*A.s,A.y+1.6,B.x+r*B.s,B.y-.4,B.x+l*B.s,B.y-.4)
 }
 for(let j=count-2;j>=0;j--){
  const {x,y,s,i}=section[j],{x:X2,y:Y2,s:S}=section[j+1],zone=scenery(i)
  if(zone!==3&&(!china||zone!==5))lay(region===2?'#181a30':region===1?'#724738':region===3?'#ccdbe5':zone===4?'#d8e8ef':'#66552c',x+s*5,y+1,W,y+1,W,Y2-.5,X2+5*S,Y2-.5)
 }
 flushLayer()
 for(let j=count-2;j>=0;j--){
  const {x,y,s,i}=section[j],{x:X2,y:Y2,s:S}=section[j+1],zone=scenery(i)
  if(region!==1&&(zone===1||zone===6))lay('#5c482d',0,y+1,x-s*5,y+1,X2-5*S,Y2-.5,0,Y2-.5)
 }
 flushLayer()
 const shoulder=region===3?'#93a8b8':'#967f60'
 for(let j=count-2;j>=0;j--){band(j,shoulder,-6.24,-5.53);band(j,shoulder,5.53,6.24)}
 flushLayer()
 for(let j=count-2;j>=0;j--)band(j,asphalt,-5.59,5.59)
 flushLayer()
 for(let j=count-2;j>=0;j--)if(scenery(section[j].i)!==5)band(j,region===2?'#112346a8':wet,-5.59,5.59)
 flushLayer()
 for(let j=count-2;j>=0;j--)if(scenery(section[j].i)===5)band(j,'#111a2aaa',-5.59,5.59)
 flushLayer()
 for(let j=count-2;j>=0;j--){
  if(region!==2&&scenery(section[j].i)!==5)continue
  for(const h of sides){band(j,h===1?'#ff259443':'#20abe84d',h*4.4-.41,h*4.4+.41);band(j,'#52cbff24',h*3.8-.16,h*3.8+.16)}
 }
 flushLayer()
 for(let j=count-2;j>=0;j--){const i=section[j].i;if(i%9<3||i%17==0)band(j,'#000d242a',-5.59,5.59)}
 flushLayer()
 for(let j=count-2;j>=0;j--)band(j,fill,-5.59,5.59)
 flushLayer()
 for(let j=count-2;j>=0;j--)for(const k of sides)band(j,'#f6efe3',k*4.97-.079,k*4.97+.079)
 flushLayer()
 for(let j=count-2;j>=0;j--)for(const k of sides)for(const m of tracks)band(j,'#141b231d',k*m-.31,k*m+.31)
 flushLayer()
 for(let j=count-2;j>=0;j--)if(section[j].i%4<2)band(j,'#ffc05c',-.076,.076)
 flushLayer()
 // ---- pass 3: roadside props, still per sample, far → near (they stand up and overlap) ----
 for(let j=count-2;j>=0;j--){
  const {x,y,s,i}=section[j],{x:X2,y:Y2,s:S}=section[j+1],zone=scenery(i)
  for(let k of sides){
   let l=x+k*5.84*s,n=X2+k*5.84*S
   if(china&&zone===5){
    path('#103858',l,y,n,Y2,n,Y2-S,l,y-s)
    path('#6af5ff',l,y-s,n,Y2-S,n,Y2-.94*S,l,y-.94*s)
    if(i%4===0){
     g.strokeStyle='#1c5273';g.lineWidth=Math.max(1,s*.15)
     g.beginPath();g.ellipse(x,y-s,5.84*s,5.5*s,0,PI,2*PI);g.stroke()
    }
    continue
   }
   if(zone===5){
    path(i%3?'#172333':'#233142',l,y,n,Y2,n,Y2-5.4*S,l,y-5.4*s)
    path(i%4?'#101925':'#263448',l,y-5.4*s,n,Y2-5.4*S,X2,Y2-5.4*S,x,y-5.4*s)
    for(let ht of lights)path(ht<1?'#38d8ff':'#ffa324',l,y-ht*s,n,Y2-ht*S,n,Y2-(ht+.1)*S,l,y-(ht+.1)*s)
    if(i%4<2){lamps[lampCount++]=x+k*2.58*s;lamps[lampCount++]=y-5.42*s;lamps[lampCount++]=s}
    if(i%4<2)path('#fff5da',x+k*2.4*s,y-5.4*s,x+k*2.8*s,y-5.4*s,X2+k*2.8*S,Y2-5.4*S,X2+k*2.4*S,Y2-5.4*S)
    continue
   }
   if(i%7===0&&k*bend(i)<-.21&&s>3){
    let bx=l,by=y-1.53*s
    g.fillStyle='#10171f';g.fillRect(bx-.56*s,by-.43*s,1.12*s,.86*s)
    for(let sy of sides)path('#ffbc2c',bx-k*.42*s,by,bx,by,bx+k*.36*s,by+sy*s*.365,bx-k*.04*s,by+sy*s*.365)
   }
   if(i%12===0&&s>3){
    g.fillStyle='#323737';g.fillRect(l-.045*s,y-1.52*s,.09*s,1.52*s)
    lamps[lampCount++]=l;lamps[lampCount++]=y-1.5*s;lamps[lampCount++]=s
   }
   if(zone===3){
    let q=(i-1075)%64,H1=2+12*((q-32)/32)**2,H2=2+12*((q-31)/32)**2
    path('#ae4221',l,y-H1*s,n,Y2-H2*S,n,Y2-(H2+.15)*S,l,y-(H1+.15)*s)
    if(i%2===1){g.fillStyle='#695342';g.fillRect(l-.027*s,y-H1*s,.058*s,H1*s)}
    if(q===0){g.fillStyle='#9a3621';g.fillRect(l-.51*s,y-16*s,1.02*s,16*s);g.fillRect(x-5.85*s,y-14.55*s,11.7*s,1.25*s)}
   }
   if(i%2==0){g.fillStyle='#422e22';g.fillRect(l-.061*s,y-.92*s,.123*s,.92*s);g.fillStyle='#ffc765';g.fillRect(l-.061*s,y-.9*s,.123*s,.081*s)}
   for(let v of rails)path(region===2&&v>.6?(k>0?'#ffa5f7':'#73e6ff'):region===3?'#8ea3b3':'#5c432f',l,y-v*s,n,Y2-v*S,n,Y2-(v-.09)*S,l,y-(v-.09)*s)
   if(!region&&s>8){
    for(let m=0;m<4;m++){
     let xx=x+k*(4.7+sin(i*3.51+m)*.78)*s,yy=y+(Y2-y)*m*.25
     path(m%2?'#dd7512':'#efaf49',xx,yy,xx+.11*s,yy-.026*s,xx+.16*s,yy+.016*s,xx+.05*s,yy+.035*s)
    }
   }
   if(region===1&&k===-1&&i%190===38){
    const bx=x-16*s
    g.fillStyle='#413849';g.fillRect(bx-4*s,y-s,8*s,20*s)
    for(let a=0;a<5;a++){
     let r=(2-a*.15)*s;g.fillStyle=a%2?'#ce4c38':'#fff1d3'
     g.fillRect(bx-r,y-(a+1)*3*s,2*r,3.02*s)
    }
    g.fillStyle='#25213b';g.fillRect(bx-2*s,y-15.6*s,4*s,.6*s)
    g.fillStyle='#fff7b1';g.fillRect(bx-s,y-17.6*s,2*s,2*s)
    path('#a43b37',bx-1.8*s,y-17.6*s,bx,y-19*s,bx+1.8*s,y-17.6*s)
   }
   if(region===2&&i%17===6&&k===(i%2?-1:1)){
    const bx=x+k*21*s,ht=10+(i*31%33)
    g.fillStyle='#1b1f42';g.fillRect(bx-5*s,y-ht*s,10*s,ht*s)
    g.fillStyle=i%3?'#5edfff':'#f787e3'
    for(let a=0;a<ht;a+=6)g.fillRect(bx-5*s,y-(ht-a)*s,10*s,s*.24)
    g.fillStyle='#b2d9ff99'
    for(let a=1;a<ht;a+=1.5)for(let win=0;win<7;win++){
     if((i*win+Math.floor(a*17))%5>2)g.fillRect(bx+(win*1.33-4.53)*s,y-(ht-a)*s,s*.59,s*.4)
    }
   }
   if(region===2&&zone!==1&&zone!==4||region===1&&k===-1)continue
   if(china&&sectionAt(i/N).id==='plane'){
    const ht=s*(19+i%4)
    if(i%2===0){
     g.save()
     g.translate(x+k*8*s,y)
     g.transform(1,0,k*.16,1,0,0)
     g.drawImage(planeTree,-ht*.56,-ht,ht*1.12,ht)
     g.restore()
    }
    continue
   }
   if(china&&i%5||zone===3||k===-1&&zone!==1&&zone!==6)continue
   let t=s*((zone==1||zone==6?11:5)+((i*37)%61)*.092)
   let tx=x+k*(8.35+(i*7)%5)*s
   if(tx+t*.37>=0&&tx-t*.37<W){
    g.drawImage(crowns[region===3?2:!region&&zone==4?2:zone==1?0:zone==6?1:(i*13+Math.floor(i/3))%4],tx-t*.37,y-t,t*.74,t)
    g.drawImage(crowns[2],x+k*6.75*s-t*.172,y-t*.23,t*.34,t*.247)
   }
  }
  const span=wrap(section[j+1].i-i)
  if(s>1.3)for(let k=0;k<span;k++){
   const lm=MAP.id==='car1'&&landmarks.beacon(i+k),f=k/span
   if(lm)liteBeacon(x+(X2-x)*f,y+(Y2-y)*f,s+(S-s)*f,lm)
  }
  for(let npc of cars)if(wrap(npc.sample-i)<span){
   let f=wrap(npc.sample-i)/span,r=s+(S-s)*f,tx=x+(X2-x)*f+r*npc.lane,ty=y+(Y2-y)*f
   g.save();g.translate(tx,ty);g.fillStyle='#080b10a6';g.fillRect(-r*1.12,-.14*r,2.24*r,.26*r)
   g.drawImage(trafficPaint[npc.paint-1],-1.24*r,-1.293*r,2.48*r,1.4*r);g.restore()
  }
 }
 if(rain+dusk+snow>0){g.fillStyle='rgba(24,53,86,'+.28*rain+')';g.fillRect(0,0,W,H)
  g.fillStyle='rgba(212,239,255,'+.15*snow+')';g.fillRect(0,0,W,H)
  g.fillStyle='rgba(112,36,48,'+.18*dusk+')';g.fillRect(0,0,W,H)}
 if(region===1){g.fillStyle='#ff854c24';g.fillRect(0,0,W,H)}
 if(region===3){g.fillStyle='#dbe9f622';g.fillRect(0,0,W,H)}
 if(region===2){g.fillStyle='#18245864';g.fillRect(0,horizon,W,H-horizon)}
 if(weather===3||region===3&&nightRoad()){
  g.save();g.globalCompositeOperation='multiply'
  g.fillStyle=shade(0,H,'#436798','#263654');g.fillRect(0,0,W,H);g.restore()
  g.fillStyle='rgba(7,28,55,.23)';g.fillRect(0,0,W,H)
 }
 if(region===3&&nightRoad()&&tunnel<1){
  g.save();g.globalCompositeOperation='screen';g.globalAlpha=1-tunnel
  g.drawImage(polarSky,-W*(.15+.12*sin(heading+elapsed*.027)),0,W*1.3,horizon);g.restore()
 }
 if(nightRoad()||tunnel+rain+dusk>.08){
  g.save();g.globalCompositeOperation='lighter'
  let bright=nightRoad()?1:min(1,tunnel+rain*.63+dusk*.42)
  g.globalAlpha=bright
  let beamY=horizon+zoom*camHeight/(follow+8)
  for(let k of sides){
   g.save();g.translate(mid+k*zoom*.06,beamY);g.scale(1,.45)
   let r=zoom*.206,beam=g.createRadialGradient(0,0,0,0,0,r)
   beam.addColorStop(0,'rgba(170,214,255,.30)');beam.addColorStop(1,'rgba(176,226,255,0)')
   g.fillStyle=beam;g.fillRect(-r,-r,r*2,r*2);g.restore()
  }
  for(let i=0;i<min(lampCount,24);i+=3){
   const x=lamps[i],y=lamps[i+1],s=lamps[i+2]
   let r=s*.72,bulb=g.createRadialGradient(x,y,0,x,y,r)
   bulb.addColorStop(0,'#fff9d5');bulb.addColorStop(.14,'#ffcf6f66');bulb.addColorStop(1,'#ffbd5400')
   g.fillStyle=bulb;g.fillRect(x-r,y-r,2*r,2*r)
  }
  g.restore()
 }
 let w=min(W*(wide?.5:.82),zoom*(menu?.518:.427)),bottom=horizon+zoom*camHeight/follow
 if(view===1&&!menu){
  path(garage.paint.hex,0,H,0,H*.974,W*.15,H*.937,W*.85,H*.937,W,H*.974,W,H)
 }else{
  if(!wide)bottom=H*(menu?.704:.695)
  bottom=min(H*.904,bottom)
  g.save();g.translate(mid,bottom);g.rotate(-turn*.045);g.transform(1,0,clamp(angle(yaw-heading),-.28,.28)*.47,1,0,0)
  g.save();g.scale(w,w*.18)
  const contact=g.createRadialGradient(0,-.16,0,0,-.16,.61)
  contact.addColorStop(0,'#01060cf5');contact.addColorStop(.65,'#030914c9');contact.addColorStop(1,'#07121b00')
  g.fillStyle=contact;g.fillRect(-.62,-.8,1.24,1.26);g.restore()
  const sprite=garage.sprite,crop=garage.current.crop,photo=garage.usingHero
  const spriteScale=garage.current.spriteWidth?min(1.55,.95/garage.current.spriteWidth):1
  const ht=photo?w*crop[3]/crop[2]:w*.54
  g.shadowBlur=0;g.save();g.scale(1,-1);g.globalAlpha=region===3?.07:.17
  if(photo)g.drawImage(sprite,crop[0],crop[1],crop[2],crop[3],-w/2,-ht*.56,w,ht*.57)
  else g.drawImage(sprite,-w*.5*spriteScale,-w*.411*spriteScale,w*spriteScale,w*.445*spriteScale)
  g.restore()
  for(const sign of sides){
   fx.glow(g,2,sign*w*.319,w*.055,w*.132,w*.23,keys.s?.47:nightRoad()?.27:.12)
  }
  if(photo)g.drawImage(sprite,crop[0],crop[1],crop[2],crop[3],-w/2,-ht+w*.012,w,ht)
  else g.drawImage(sprite,-w*.5*spriteScale,-w*.507*spriteScale,w*spriteScale,w*.54*spriteScale)
  if(photo&&(nightRoad()||keys.s)){
   const id=garage.current.id
   g.save();g.globalCompositeOperation='lighter';g.globalAlpha=keys.s?.86:.48
   g.strokeStyle='#ff2517';g.lineWidth=max(1,w*.013)
   for(const sign of sides){
    g.save();g.scale(sign*w,w);g.beginPath()
    if(id==='p1'){
     g.moveTo(.16,-.185);g.quadraticCurveTo(.49,-.14,.403,-.31);g.quadraticCurveTo(.385,-.338,.28,-.32)
    }else if(id==='svj'){
     g.moveTo(.195,-.275);g.lineTo(.405,-.28);g.lineTo(.35,-.235)
    }else{
     g.arc(.284,-.32,.031,0,2*PI);g.moveTo(.399,-.32);g.arc(.368,-.32,.031,0,2*PI)
    }
    g.lineWidth=.012;g.stroke();g.restore()
   }
   g.restore()
  }
  fx.vehicle(g,0,0,w,force,angle(yaw-heading),nightRoad()||tunnel>.5,true)
  g.restore()
 }
 }
}
