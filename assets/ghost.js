// Sample on first forward crossing, then replay against the timer, not player position.
// A record is [milliseconds, x in decimetres, z in decimetres] for each 16 m gate.
const ghost=(()=>{
 let STEP,COUNT,LEN
 let recording
 let path=null,recorded=0,cursor=0,bestTime=0,loaded=-1,delta=null
 const key=()=> 'cjGhost2.'+(MAP.id==='car1'?region:MAP.id)
 function load(){
  if(loaded===key())return
  STEP=16/SAMPLE_M;COUNT=N/STEP;LEN=(COUNT+1)*3
  recording=new Int32Array(LEN)
  loaded=key();path=null;bestTime=0
  try{
   const a=JSON.parse(localStorage.getItem(key()))
   if(!Array.isArray(a)||a.length!==LEN||a[0]!==0||!a.every(Number.isSafeInteger))return
   for(let j=3;j<LEN;j+=3)if(a[j]<=a[j-3])return
   path=new Int32Array(a);bestTime=a[LEN-3]/1000
  }catch{}
 }
 function reset(){
  load();cursor=recorded=0;delta=null
  recording[0]=0;recording[1]=Math.round(X*10);recording[2]=Math.round(Z*10)
 }
 function step(distance,x,z){
  if(sprint||training||distance<0||distance>N)return
  const i=Math.floor(distance/STEP)
  if(i!==recorded+1)return
  recorded=i
  const j=i*3
  recording[j]=Math.round(elapsed*1000)
  recording[j+1]=Math.round(x*10);recording[j+2]=Math.round(z*10)
  if(path)delta=(recording[j]-path[j])/1000
 }
 function commit(time){
  if(sprint||training||recorded!==COUNT||time<=0||time>best+.001&&best>0||path&&time>=bestTime)return false
  path=recording.slice();bestTime=time
  try{localStorage.setItem(key(),JSON.stringify(Array.from(path)))}catch{}
  return true
 }
 function draw(g,cam,w,h){
  if(!path||training||sprint||elapsed>=bestTime||elapsed<1)return
  const t=elapsed*1000
  while(cursor<COUNT-1&&path[(cursor+1)*3]<=t)cursor++
  const i=cursor*3,j=i+3,f=clamp((t-path[i])/(path[j]-path[i]),0,1),sample=(cursor+f)*STEP
  const gap=sample-progress
  if(gap<3||gap>45)return
  const d=cam.dir,n=hypot(d[0],d[2])
  const u=(path[i+1]+(path[j+1]-path[i+1])*f)*.1-cam.eye[0]
  const z=(path[i+2]+(path[j+2]-path[i+2])*f)*.1-cam.eye[2]
  const v=at(Math.round(sample))[1]-cam.eye[1],depth=u*d[0]+v*d[1]+z*d[2]
  if(depth<5)return
  const scale=h*.5*cam.scale*(1-.025*clamp(abs(speed)/55,0,1)-.025*force)/depth
  const x=w*.5+scale*(u*d[2]-z*d[0])/n,y=h*.5-scale*(v*n-d[1]*(u*d[0]+z*d[2])/n)
  if(x<0||x>w||y<0||y>h)return
  const bw=scale*2.12,bh=bw*.62,im=garage.sprite,c=garage.current.crop
  g.save();g.globalAlpha=.48*min(1,(gap-3)*.5,(45-gap)*.15)
  if(garage.usingHero)g.drawImage(im,c[0],c[1],c[2],c[3],x-bw/2,y-bh,bw,bh)
  else g.drawImage(im,x-bw/2,y-bh,bw,bh)
  g.fillStyle='#62edff';g.fillRect(x-bw*.45,y-1,bw*.9,2)
  g.font='bold 11px system-ui';g.textAlign='center';g.fillText('最佳圈',x,y-bh-6)
  g.restore()
 }
 return {load,step,commit,reset,draw,get delta(){return delta},get time(){return bestTime},
  get ready(){return !!path},get points(){return path?COUNT+1:0}}
})()
