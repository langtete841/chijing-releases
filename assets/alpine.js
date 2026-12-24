// Reconstructed alpine scenery. Cached panoramas and chunk-local roadside meshes.
const alpine=(()=>{
 const skies=new Map()
 function setFuji(im){
  const c=document.createElement('canvas');c.width=2048;c.height=1000
  const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,0,0,c.width,c.height)
  skies.set('fuji',c)
 }
 function sky(id){
  if(skies.has(id))return skies.get(id)
  const c=document.createElement('canvas');c.width=1536;c.height=512
  const g=c.getContext('2d'),fuji=id==='fuji'
  const grad=g.createLinearGradient(0,0,0,512)
  grad.addColorStop(0,fuji?'#4b93bb':'#6389a7');grad.addColorStop(.55,fuji?'#b2d8df':'#d0e4ed');grad.addColorStop(1,'#e5ece9')
  g.fillStyle=grad;g.fillRect(0,0,1536,512)
  const poly=(pts,color)=>{g.fillStyle=color;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill()}
  // Quiet haze behind the silhouette avoids hard joins at the panorama seam.
  for(let layer=0;layer<3;layer++){
   let pts=[[0,512]]
   for(let x=0;x<=1536;x+=16){const y=340-layer*20-Math.sin(x*.006+layer)*24-Math.sin(x*.019+layer)*13;pts.push([x,y])}
   pts.push([1536,512]);poly(pts,['#b5cbd4','#a2bdca','#8faebd'][layer])
  }
  if(fuji){
   const pts=[[330,390],[420,365],[503,321],[575,274],[636,226],[688,171],[722,122],[749,97],[780,96],[806,124],[835,173],[883,220],[949,277],[1011,318],[1100,364],[1210,392]]
   poly(pts,'#778fa8')
   poly([[749,97],[780,96],[806,124],[835,173],[883,220],[949,277],[830,229],[784,157],[754,128],[695,201],[636,226],[688,171],[722,122]],'#e7eef1')
   poly([[780,96],[806,124],[835,173],[883,220],[949,277],[837,227],[802,186]],'#b7cbdc')
   poly([[749,100],[759,125],[735,160],[716,175],[728,143]],'#ffffff')
   g.lineWidth=2;g.strokeStyle='rgba(89,115,142,.45)'
   for(let k=0;k<11;k++){g.beginPath();g.moveTo(740+k*6,155+k%3*11);g.lineTo(520+k*50,340);g.stroke()}
   for(let l=0;l<3;l++){
    const y=385+l*31;let p=[[0,512],[0,y]]
    for(let x=0;x<=1536;x+=16)p.push([x,y-Math.sin(x*.011+l*2)*13-Math.cos(x*.025)*5]);p.push([1536,512]);poly(p,['#718e91','#5c7d7c','#486c65'][l])
   }
   let seed=914;const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
   for(let j=0;j<200;j++){const x=r()*1536,y=436+r()*64;g.fillStyle=j%3?'rgba(224,185,197,.56)':'rgba(249,216,224,.65)';g.beginPath();g.ellipse(x,y,3+r()*9,2+r()*4,0,0,Math.PI*2);g.fill()}
  }else{
   for(let l=0;l<3;l++){
    const p=[[0,512]],ridge=[]
    for(let x=0;x<=1536;x+=32){const h=180+l*51+Math.sin(x*.012+l)*42+Math.sin(x*.031+l)*20;ridge.push([x,h]);p.push([x,h])}
    p.push([1536,512]);poly(p,['#9cb7cb','#819fb7','#5c829c'][l])
    for(let k=1;k<ridge.length-1;k++)if(ridge[k][1]<ridge[k-1][1]&&ridge[k][1]<ridge[k+1][1]){
     const [x,y]=ridge[k];poly([[x-38,y+38],[x,y],[x+37,y+32],[x+15,y+25],[x+3,y+38],[x-10,y+26]],l===2?'#e4f0f3':'#edf5f6')
    }
   }
   const lake=g.createLinearGradient(0,392,0,512);lake.addColorStop(0,'#abcdd8');lake.addColorStop(1,'#7daebf');g.fillStyle=lake;g.fillRect(0,410,1536,102)
   g.strokeStyle='rgba(236,249,250,.43)';g.lineWidth=1
   for(let k=0;k<26;k++){g.beginPath();g.moveTo((k*173)%1536,420+k*3.3);g.lineTo((k*173)%1536+75+k%4*42,420+k*3.3);g.stroke()}
  }
  skies.set(id,c);return c
 }
 function build(i,point,quad,rand){
  const id=typeof MAP!=='undefined'?MAP.id:''
  if(id!=='fuji'&&id!=='xueling')return
  const sec=sectionAt(i/N).id
  const base=point(i,0),v=point(i+1,0),dx=v[0]-base[0],dz=v[2]-base[2],len=Math.hypot(dx,dz)||1,tx=dx/len,tz=dz/len
  const p=(x,y,z)=>[base[0]+tz*x+tx*z,base[1]+y,base[2]-tx*x+tz*z]
  const face=(color,...verts)=>quad(1,...verts.map(v=>p(...v)),color)
  function box(x,y,z,w,h,d,col){
   const lo=[[x-w,y,z-d],[x+w,y,z-d],[x+w,y,z+d],[x-w,y,z+d]],hi=lo.map(a=>[a[0],y+h,a[2]])
   for(let k=0;k<4;k++){const j=(k+1)%4;face(col,lo[k],lo[j],hi[j],hi[k])}face(col,...hi)
  }
  function crown(x,y,z,r,col){
   const ring=[];for(let j=0;j<7;j++){const a=j*Math.PI*2/7;ring.push([x+Math.cos(a)*r,y,z+Math.sin(a)*r])}
   for(let j=0;j<7;j++){const k=(j+1)%7;face(col,ring[j],ring[k],[x,y+r*.85,z],[x,y+r*.85,z]);face(col,ring[k],ring[j],[x,y-r*.5,z],[x,y-r*.5,z])}
  }
  if(id==='fuji'){
   if(sec==='tr'&&i%32===0){
    const x=19
    for(const d of [-2.3,2.3]){box(x+d,0,0,.23,6.2,.24,[169,48,35]);box(x+d,0,0,.32,.4,.34,[70,58,53])}
    box(x,4.65,0,3.05,.24,.25,[172,48,32]);box(x,5.9,0,3.5,.34,.4,[181,49,33]);box(x,6.24,0,3.75,.18,.48,[44,43,40]);box(x,5.05,0,.2,.85,.16,[153,49,34])
    box(x,5.28,-.45,.27,.55,.04,[234,190,92])
   }
   if((sec==='tr'||sec==='on')&&i%92===0){
    const x=29,w=sec==='tr'?6:8,wood=[104,64,42],roof=[52,61,65]
    box(x,0,0,w,.5,4.5,[153,145,129]);box(x,.5,0,w-.4,4.2,4,[221,207,174])
    for(let j=-3;j<=3;j++){
     box(x+j*1.7,.5,-4.08,.1,4.3,.12,wood)
     if(j%2===0)box(x+j*1.7,1.4,-4.12,.53,1.8,.04,[243,213,152])
    }
    for(const s of [-1,1])face(roof,[x+s*(w+1),4.6,-5],[x+s*(w+1),4.6,5],[x,7,5],[x,7,-5])
    box(x,6.9,0,.2,.25,5.3,sec==='tr'?[203,166,79]:roof)
    face([172,143,102],[x-w,4.7,-4],[x+w,4.7,-4],[x,6.7,-4],[x,6.7,-4])
    if(sec==='on'){
     box(x+12,0,0,4,.55,3,[105,116,115]);box(x+12,.56,0,3.6,.04,2.6,[108,178,184])
     for(let j=0;j<4;j++)box(x-4+j*2.5,2.3,-4.4,.65,.9,.13,[175,49,40])
    }
   }
   if(i%24===0)for(const s of [-1,1]){
    const x=s*10.7;box(x,0,0,.14,1.45,.14,[91,88,80]);box(x,1.45,0,.34,.62,.34,[178,171,147]);box(x,2.07,0,.5,.15,.5,[83,88,84]);box(x,1.6,-.35,.2,.25,.02,[255,225,158])
   }
  }else{
   if(sec==='cl')return
   if(i%37===0)crown(19+rand()*8,1.1,0,1.5+rand()*2,[174,211,224])
   if(sec==='sl'&&i%38===0){
    const x=25;box(x,0,0,4,3.1,3,[101,78,63]);box(x,0,0,4.3,.3,3.3,[149,157,160])
    for(const s of [-1,1]){
     face([225,237,241],[x+s*4.7,3, -3.5],[x+s*4.7,3,3.5],[x,5.6,3.5],[x,5.6,-3.5])
     box(x+s*2,1.15,-3.04,.55,.85,.04,[250,216,148])
    }
    face([124,96,77],[x-4,3,-3],[x+4,3,-3],[x,5.4,-3],[x,5.4,-3]);box(x+2.1,3.9,.8,.4,2,.4,[113,119,119])
    for(let j=0;j<4;j++)box(x-3+j*2,1.2,-3.1,.06,1,.07,[78,67,59])
    box(x+3.2,0,-3.12,.6,2,.07,[83,68,58])
   }
  }
 }
 return {sky,build,setFuji}
})()
