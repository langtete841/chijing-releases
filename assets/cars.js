// Small, shared triangle models. Geometry and Canvas images are built once, outside the driving loop.
const garage=(()=>{
 const CAR_DARKEN=0.82
 const darkenHex=h=>'#'+h.slice(1).match(/../g).map(x=>Math.round(Math.min(255,parseInt(x,16)*CAR_DARKEN)).toString(16).padStart(2,'0')).join('')
 const darkenRgb=a=>a.map(v=>+(v*CAR_DARKEN).toFixed(4))
 const colors=[
  {id:'red',name:'赛车红',hex:'#ed2939',rgb:[0.93,0.075,0.1]},
  {id:'green',name:'荧光绿',hex:'#b5ed18',rgb:[0.59,0.88,0.025]},
  {id:'orange',name:'火山橙',hex:'#fe8d1b',rgb:[1,0.31,0.025]},
  {id:'white',name:'珍珠白',hex:'#e9edf0',rgb:[0.871,0.909,0.95]},
  {id:'blue',name:'冰川蓝',hex:'#35bce4',rgb:[0.034,0.53,0.82]},
  {id:'gray',name:'石墨灰',hex:'#626b79',rgb:[0.22,0.25,0.31]},
  {id:'ember',name:'熔岩橙',hex:'#ff6a1e',rgb:[1,0.36,0.09]},
  {id:'mint',name:'薄荷绿',hex:'#56e0a8',rgb:[0.16,0.79,0.55]},
  {id:'gold',name:'沙金',hex:'#d8ab49',rgb:[0.72,0.55,0.21]},
  {id:'violet',name:'暮紫',hex:'#9a6bff',rgb:[0.48,0.31,0.88]},
  {id:'ice',name:'霜冰蓝',hex:'#bfe6ff',rgb:[0.62,0.86,1]},
  {id:'asphalt',name:'极夜黑',hex:'#20252c',rgb:[0.09,0.109,0.14]},
  {id:'aurora',name:'极光青',hex:'#6ee7c8',rgb:[0.42,0.9,0.78]},
  {id:'abyss',name:'深海蓝',hex:'#12496e',rgb:[0.07,0.29,0.43]},
  {id:'purple',name:'星云紫',hex:'#58248c',rgb:[0.32,0.089,0.52]}
 ].map(c=>({...c,hex:darkenHex(c.hex),rgb:darkenRgb(c.rgb)}))
 const vehicles=[
  {id:'f8',brand:'FERRARI',name:'F8 Tributo',title:'法拉利',paint:'red',width:1.02,front:1.36,rear:-1.29,wheel:.35,tail:-2.34,nose:2.33,wing:false},
  {id:'svj',brand:'LAMBORGHINI',name:'Aventador SVJ',title:'兰博基尼',paint:'green',width:1.06,front:1.35,rear:-1.35,wheel:.35,tail:-2.49,nose:2.48,wing:true},
  {id:'p1',brand:'McLAREN',name:'P1',title:'迈凯伦',paint:'orange',width:1.02,front:1.35,rear:-1.32,wheel:.35,tail:-2.32,nose:2.30,wing:true},
  {id:'gt3',brand:'PORSCHE',name:'911 GT3 RS',title:'保时捷',paint:'white',width:.99,front:1.25,rear:-1.21,wheel:.35,tail:-2.22,nose:2.27,wing:true,goals:[8,1,0]},
  {id:'chiron',brand:'BUGATTI',name:'Chiron',title:'布加迪',paint:'blue',width:1.055,front:1.35,rear:-1.36,wheel:.35,tail:-2.34,nose:2.3,wing:false,goals:[24,3,1]},
  {id:'apollo',brand:'APOLLO',name:'Intensa Emozione',title:'太阳神阿波罗',paint:'purple',width:1.094,front:1.38,rear:-1.32,wheel:.35,tail:-2.47,nose:2.36,wing:true,goals:[40,5,3]}
 ]
 const dark=[22,29,39],chrome=[140,151,158],light=[226,246,255],red=[255,40,27]
 function model(v){
  const A=v.id==='apollo',B=v.id==='chiron',P=v.id==='gt3'
  v.exhausts=A?[-.10,.10,0]:P?[-.106,.106]:B?[-.33,-.13,.13,.33]:v.id==='p1'?[0]:v.id==='svj'?[-.22,.22]:[-.61,.61]
  v.exhaustY=A?.475:P?.245:B?.26:v.id==='p1'?.42:v.id==='svj'?.53:.28
  const groups=Array.from({length:9},()=>({xyz:[],colors:[]}))
  const triangles=[]
  for(const k of [4,5])groups[k].normals=[]
  function tri(k,a,b,c,col=dark){groups[k].xyz.push(...a,...b,...c);groups[k].colors.push(...col);triangles.push({k,a,b,c,col})
   if(k===4||k===5){
    const fallback=a.n||cross(a,b,c)
    groups[k].normals.push(...fallback,...(b.n||fallback),...(c.n||fallback))
   }}
  function quad(k,a,b,c,d,col){tri(k,a,b,c,col);tri(k,a,c,d,col)}
  function box(k,x,y,z,w,h,l,col){
   const p=[[x-w/2,y-h/2,z-l/2],[x+w/2,y-h/2,z-l/2],[x+w/2,y+h/2,z-l/2],[x-w/2,y+h/2,z-l/2],
            [x-w/2,y-h/2,z+l/2],[x+w/2,y-h/2,z+l/2],[x+w/2,y+h/2,z+l/2],[x-w/2,y+h/2,z+l/2]]
   for(const f of [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]])quad(k,...f.map(i=>p[i]),col)
  }
 // Smooth longitudinal sections. Width, bonnet and outer shoulder are independent.
 const S=v.id==='svj',M=v.id==='p1',F=v.id==='f8'
 const nose=v.nose,tail=v.tail
 const black=[8,10,14],carbon=[32,36,42],alloy=[162,174,185],white=[244,253,255]
 const mix=(a,b,t)=>a+(b-a)*t
 const sat=x=>Math.min(1,Math.max(0,x))
 const bell=(x,r)=>Math.exp(-x*x/(r*r))
 const cross=(a,b,c)=>{
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],w=c[1]-a[1],t=c[2]-a[2]
  const i=y*t-z*w,j=z*u-x*t,k=x*w-y*u,l=Math.hypot(i,j,k)||1
  return [i/l,j/l,k/l]
 }
 function surface(k,u,v,position,color){
  let previous
  for(let i=0;i<=u;i++){
   const row=[]
   for(let j=0;j<=v;j++){
    const a=i/u,b=j/v,p=position(a,b),d=.00015
    p.n=cross(p,position(a+d,b),position(a,b+d))
    if(i&&j)quad(k,previous[j-1],previous[j],p,row[j-1],color)
    row.push(p)
   }
   previous=row
  }
 }
 function oval(k,x,y,z,w,h,l,color){
  surface(k,10,5,(a,b)=>{
   const t=a*2*PI,q=(b-.5)*PI
   return [x+w*sin(t)*cos(q),y+h*sin(q),z+l*cos(t)*cos(q)]
  },color)
 }
 function patch(k,points,col){
  for(let i=1;i<points.length-1;i++)tri(k,points[0],points[i],points[i+1],col)
 }
 function strip(k,pts,width,col,axis=1){
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],c=b.slice(),d=a.slice()
   c[axis]+=width;d[axis]+=width
   quad(k,a,b,c,d,col)
  }
 }
 // Stable shoulder and bumper heights even where the hood dives beneath the fenders.
 function width(z){
  if(P)return v.width-.07*bell(z,.87)-.27*sat((z-1.51)/(nose-1.51))**2-.12*sat((-z-1.65)/(-tail-1.65))**2
  return v.width-(A?.185:B?.105:P?.062:M?.142:S?.052:.078)*bell(z,.94)-(.14+(M?.10:0))*sat((z-1.68)/(nose-1.68))**2
    -(S?.07:.113)*sat((-z-1.69)/(-tail-1.69))**2
 }
 function deck(z){
  return (P?.85:B?.805:.781)-.055*bell(z-.5,1.25)+.043*bell(z+1.1,.75)
    -(S?.329:M?.292:.274)*sat((z-.67)/(nose-.67))**1.45-.034*bell(z+2.28,.54)
 }
 function crown(z){
  return (P?.81:.76)+.112*bell(z-v.rear,.72)+.051*bell(z-v.front,.50)-.04*bell(z,.61)
    -(S?.375:.318)*sat((z-1.42)/(nose-1.42))**1.4-.055*bell(z-tail,.36)
 }
 function bonnet(z,u){
  const inner=S?.42:M?.32:.41
  const t=sat((u-inner)/(.83-inner)),shape=S?t:t*t*(3-2*t)
  return mix(deck(z)-.026*u*u,crown(z),shape)-.081*sat((u-.805)/.195)**2
 }
 function atTop(x,z,h=0){return [x,bonnet(z,abs(x)/width(z))+h,z]}
 function flank(z,y){
  const t=sat((y-.165)/(bonnet(z,1)-.165))
  return width(z)-.064*(1-t)**3+.02*sin(t*PI)-bell(z+.07,.8)*(.056+.025*M)*bell(t-.42,.3)
 }
 const wheelZ=[v.rear,v.front]
 function cut(z){
  const d=Math.min(abs(z-v.rear),abs(z-v.front))
  return d>.404?.158:.35+sqrt(Math.max(0,.404**2-d*d))
 }
 const sides=[-1,1]
 for(const side of sides){
  // Keep each wheel opening free of painted faces below its lip.
  for(const [lo,hi,steps] of [[tail,v.rear-.404,6],[v.rear-.404,v.rear+.404,16],[v.rear+.404,v.front-.404,13],[v.front-.404,v.front+.404,16],[v.front+.404,nose,8]]){
   const arch=steps===16
   const sample=a=>mix(lo,hi,arch?.5-.5*cos(a*PI):a)
   surface(4,steps,9,(a,t)=>{
    const z=sample(a),u=t*.99999
    return [side*width(z)*u,bonnet(z,u),z]
   })
   surface(4,steps,4,(a,t)=>{
    const z=sample(a),base=arch?cut(z):.158,y=mix(base,bonnet(z,1),t)
    return [side*flank(z,y),y,z]
   })
  }
  for(const z of wheelZ){
   surface(6,18,1,(a,b)=>{
    const t=a*PI,q=z+.404*cos(t),y=.35+.404*sin(t)
    return [side*(flank(q,y)-.26*b),y,q]
   },black)
   surface(4,18,2,(a,b)=>{
    const t=a*PI,r=.395+.022*b,q=z+r*cos(t),y=.35+r*sin(t)
    return [side*(flank(q,y)+.009+.007*sin(b*PI)),y,q]
   })
  }
  // Sculpted lower sill, door seams and deep air scoops.
  const skin=(z,y,d=.012)=>[side*(flank(z,y)+d),y,z]
  const bodyLine=(rows,d)=>rows.map(([z,y])=>skin(z,y,d))
  const skirt=[[-.97,.20],[-.63,M?.31:.23],[.50,.18],[1,.205],[1,.134],[-.97,.13]]
  patch(6,bodyLine(skirt,.046),carbon)
  strip(4,bodyLine(skirt.slice(0,4),.049),.022)
  const line=[[-.88,.706],[-.59,.647],[-.1,.603],[.33,.578],[.77,.587],[.946,.616]]
  strip(6,bodyLine(line,.013),.007,[50,37,34])
  strip(4,bodyLine(line,.015),.017)
  const seam=[[-.44,.679],[-.26,.48],[-.52,.265],[-.45,.217],[.57,.203],[.734,.245],[.795,.45],[.73,.612],[.605,.669]]
  for(let i=1;i<seam.length;i++){
   const [z,y]=seam[i-1],[zz,yy]=seam[i],len=Math.hypot(zz-z,yy-y)
   surface(6,5,1,(a,b)=>skin(mix(z,zz,a)+b*.008*(yy-y)/len,mix(y,yy,a)-b*.008*(zz-z)/len,.013),[42,35,35])
  }
  if(B){
   // Recess the side intake behind a contrasting curved blade.
   surface(6,22,5,(u,t)=>{
    const y=.235+u*.515,z=.57-t*(1.19+.16*sin(u*PI))
    return skin(z,y,.039)
   },[11,22,41])
   surface(6,40,1,(a,b)=>{
    const t=a*PI,z=.56-1.35*sin(t),y=.536+.308*cos(t)
    return skin(z+.028*b,y+.027*b,.063)
   },alloy)
   continue
  }
  const duct=P?[[-.92,.63],[-.65,.61],[-.77,.44],[-.86,.46]]:
   A?[[-.99,.69],[.44,.59],[-.32,.34],[-.84,.208]]:
   S?[[-.99,.664],[-.27,.61],[-.77,.282],[-.97,.30]]:
   M?[[-.91,.735],[-.46,.67],[.14,.58],[-.33,.51],[-.80,.30],[-.94,.35]]:
     [[-.93,.71],[-.47,.658],[-.29,.626],[-.68,.49],[-.92,.47]]
  patch(6,bodyLine(duct,.031),black)
  strip(6,bodyLine(duct.slice(0,3),.038),.02,[67,79,86])
  for(const q of [.65,.69,.73]){
   const z=-q
   strip(6,[skin(z,M?.44:S?.402:.55,.043),skin(z-.046,.634,.043)],.017,carbon,2)
  }
  strip(6,bodyLine([[-.245,.621],[-.078,.628]],.026),.022,black)
  strip(6,bodyLine([[-.24,.634],[-.08,.641]],.028),.007,chrome)
 }
 // Continuous canopy, curved across the roof as well as along the windscreen.
 const profile=P?[[-1.92,.83,.58],[-1.28,1.08,.62],[-.72,1.264,.63],[-.12,1.31,.62],[.48,1.22,.62],[1.11,.75,.73]]:
 B?[[-1.6,.83,.47],[-.88,1.15,.612],[-.41,1.236,.635],[.05,1.24,.65],[.49,1.14,.655],[1.27,.69,.725]]:
 A?[[-1.52,.84,.38],[-.94,1.014,.401],[-.48,1.124,.465],[-.04,1.118,.48],[.36,1.052,.53],[1.23,.65,.72]]:
 S?[[-1.58,.84,.48],[-.98,1.04,.55],[-.59,1.135,.57],[-.1,1.148,.55],[.26,1.108,.56],[1.18,.72,.738]]:
 M?[[-1.49,.82,.36],[-.85,1.093,.477],[-.42,1.195,.52],[-.08,1.21,.53],[.32,1.164,.55],[1.06,.70,.707]]:
 [[-1.42,.825,.49],[-.88,1.026,.548],[-.55,1.166,.577],[-.06,1.20,.59],[.35,1.148,.60],[1.04,.70,.73]]
 function profileAt(a,k){
  const j=Math.max(0,Math.min(profile.length-2,Math.floor(a))),f=a-j
  const p=profile[j][k],q=profile[j+1][k],m=(q-(profile[j-1]||profile[j])[k])*.5,n=((profile[j+2]||profile[j+1])[k]-p)*.5
  return p+f*(m+f*(3*(q-p)-2*m-n+f*(2*(p-q)+m+n)))
 }
 for(const side of sides){
  const canopy=(a,b)=>{
   const z=profileAt(a,0),w=profileAt(a,2),h=profileAt(a,1)
   const bow=(a>4?.13*(a-4):a<1?-.09*(1-a):0)*b*b
   return [side*w*b,h-(M?.085:.052)*b*b,z-bow]
  }
  const windowAt=(a,b)=>{
   const p=canopy(a,1),z=p[2],base=.765-.072*sat(z+.1)+.07*sat(-z-.4)
   return [side*(mix(abs(p[0]),.765+.045*bell(z+1,.45),b)+.024*sin(b*PI)),mix(p[1],base,b),z]
  }
  for(const [a,b,k] of [[0,1.62,5],[1.62,3.89,M?6:4],[3.89,5,5]]){
   surface(k,9,6,(u,t)=>canopy(mix(a,b,u),t),dark)
  }
  for(const [a,b,k] of [[0,1.87,4],[1.87,2,6],[2,4.81,5],[4.81,5,4]]){
   surface(k,k===5?13:6,4,(u,t)=>windowAt(mix(a,b,u),t))
  }
  surface(M?6:4,22,1,(u,t)=>{
   const p=windowAt(u*5,1)
   return [p[0]+side*.012,p[1]-.016+t*.02,p[2]]
  },black)
  surface(M?6:4,24,1,(u,t)=>{
   const p=canopy(u*5,1)
   return [p[0]+side*(.025*t-.009),p[1]+.009-.018*t,p[2]]
  },carbon)
  surface(6,1,1,(u,t)=>[side*(.73+.272*u),.751+.115*u,.573-.14*u+.062*t],carbon)
  oval(4,side*1.012,.874,.45,.124,.053,.079)
  oval(6,side*1.012,.876,.40,.112,.041,.036,black)
  // Contoured front LEDs follow the fender surface.
  function ribbon(points,w,col,h){
   for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[xx,zz]=points[i]
    const n=Math.ceil(Math.hypot(x-xx,z-zz)*30)
    surface(6,n,1,(a,t)=>{
     const len=Math.hypot(x-xx,z-zz)
     return atTop(side*(mix(x,xx,a)+w*(t-.5)*(zz-z)/len),mix(z,zz,a)-w*(t-.5)*(xx-x)/len,h)
    },col)
   }
  }
  if(P){
   const lamp=(u,t,h)=>atTop(side*(.672+t*.162*cos(u*2*PI)),1.824+t*.221*sin(u*2*PI),h)
   surface(6,32,5,(u,t)=>lamp(u,t,.02),black)
   surface(6,32,1,(u,t)=>lamp(u,.85+t*.09,.037),white)
   for(const x of [-.046,.046])for(const z of [-.069,.069])oval(6,...atTop(side*(.672+x),1.824+z,.037),.032,.022,.04,white)
   for(let i=0;i<6;i++)ribbon([[.8,1.12+i*.067],[.942,1.09+i*.067]],.038,carbon,.016)
   ribbon([[.19,1.05],[.37,1.61]],.19,black,.022)
   continue
  }
  if(B){
   ribbon([[.396,2.07],[.823,1.93]],.148,black,.023)
   for(let i=0;i<4;i++){const x=.425+.106*i,z=2.058-i*.035;ribbon([[x,z],[x+.074,z-.024]],.067,white,.044)}
   surface(6,30,1,(u,t)=>{
    const point=windowAt(.62+3.77*u,.04*t)
    return [point[0]+side*.012,point[1]+.006,point[2]]
   },alloy)
   continue
  }
  if(A){
   ribbon([[.33,2.19],[.76,2.05],[.929,1.54]],.15,carbon,.028)
   ribbon([[.345,2.19],[.746,2.06],[.911,1.56]],.033,white,.047)
   ribbon([[.746,2.06],[.553,1.83]],.025,white,.047)
   ribbon([[.17,1.13],[.38,1.94]],.195,black,.022)
   for(let i=0;i<3;i++)box(6,side*.96,.22+i*.08,2.06-i*.035,.185,.022,.39,carbon)
   continue
  }
  const lens=S?[[.43,2.152],[.726,2.092],[.88,1.655],[.668,1.786]]:
   M?[[.452,2.023],[.55,2.14],[.715,2.125],[.826,1.958],[.88,1.787],[.815,1.704],[.652,1.743]]:
   [[.447,2.065],[.734,2.054],[.865,1.55],[.762,1.63],[.611,1.88]]
  for(let i=1;i<lens.length-1;i++)surface(6,5,3,(a,b)=>{
   const x=mix(lens[0][0],mix(lens[i][0],lens[i+1][0],b),a),z=mix(lens[0][1],mix(lens[i][1],lens[i+1][1],b),a)
   return atTop(side*x,z,.012)
  },black)
  ribbon(S?[[.456,2.133],[.657,2.018],[.832,1.739]]:M?[[.46,2.039],[.56,2.121],[.694,2.105],[.803,1.96],[.849,1.794],[.807,1.74]]:[[.461,2.057],[.695,2.029],[.794,1.739]],.039,white,.03)
  if(S)ribbon([[.657,2.018],[.746,2.003]],.04,white,.03)
  const led=atTop(side*.688,1.933,.023)
  oval(6,...led,.052,.017,.048,alloy)
  oval(6,led[0],led[1]+.013,led[2],.033,.01,.031,white)
  for(let j=0;j<4;j++){
   const x=.71+.017*j,z=1.887-.042*j
   ribbon([[x,z],[x+.032,z+.012]],.014,alloy,.028)
  }
  ribbon([[.322,1.104],[.423,1.61],[.398,2.106]],.008,carbon,.005)
 }
 // Front fascia. Three separate air tunnels and a shaped splitter.
 function endPoint(s,x,y,d=0){
  const z=s>0?nose:tail
  return [x,y,z+s*(d+(s>0?.171:.108)*(1-(x/width(z))**2))]
 }
 for(const end of sides){
  const z=end>0?nose:tail
  surface(4,22,4,(a,b)=>{
   const x=(a*2-1)*width(z)
   return endPoint(end,x,mix(.153,bonnet(z,abs(a*2-1)),b))
  })
  surface(4,22,1,(a,b)=>{
   const x=(a*2-1)*width(z)
   return [x,bonnet(z,abs(a*2-1)),mix(z,endPoint(end,x,0)[2],b)]
  })
 }
 function panel(end,side,rows,col,d=.021,k=6){
  patch(k,rows.map(([x,y])=>endPoint(end,x*side,y,d)),col)
 }
 function tailLine(side,rows,w=.031){
  for(let j=1;j<rows.length;j++){
   const [x,y]=rows[j-1],[xx,yy]=rows[j],len=Math.hypot(xx-x,yy-y)
   surface(7,4,1,(t,u)=>endPoint(-1,side*(mix(x,xx,t)+(u-.5)*w*(yy-y)/len),mix(y,yy,t)-(u-.5)*w*(xx-x)/len,.072),red)
  }
 }
 for(const side of sides){
  const central=S?[[0,.16],[.23,.16],[.424,.32],[0,.286]]:M?[[0,.153],[.38,.164],[.50,.26],[.453,.32],[.233,.366],[0,.373]]:[[0,.151],[.30,.168],[.40,.28],[.361,.32],[.19,.344],[0,.355]]
  const intake=S?[[.333,.155],[.823,.158],[.844,.352],[.594,.322]]:M?[[.478,.166],[.704,.152],[.787,.29],[.676,.38],[.60,.336]]:[[.451,.185],[.825,.18],[.793,.333],[.591,.372],[.503,.302]]
  if(A){
   panel(1,side,[[.015,.1],[.385,.13],[.723,.402],[.518,.367],[.17,.21]],black,.081)
   panel(1,side,[[0,.126],[.91,.098],[.939,.163],[.405,.159]],carbon,.105)
   panel(1,side,[[.396,.164],[.865,.386],[.831,.296],[.68,.172]],carbon,.103)
  }
  panel(1,side,central,black,.025)
  panel(1,side,intake,black,.04)
  for(let i=0;i<3;i++)panel(1,side,[[.594,.196+i*.04],[.735,.196+i*.04],[.735,.204+i*.04],[.594,.204+i*.04]],carbon,.052)
  panel(1,side,[[0,.121],[.846,.117],[.85,.171],[.43,.193],[.286,.148],[0,.17]],carbon,.066)
  panel(1,side,[[.306,.172],[.431,.172],[.51,.31],[.496,.30]],carbon,.055)
  panel(-1,side,[[0,.138],[.85,.162],[.886,.37],[.58,.363],[.32,.434],[0,.428]],black,.042)
  panel(-1,side,[[0,.46],[.426,.451],[.88,.486],[.895,.694],[.49,.726],[0,.69]],black,.038)
  panel(-1,side,[[.31,.429],[.55,.403],[.79,.397],[.75,.415],[.47,.435]],carbon,.067)
  panel(-1,side,[[.6,.402],[.79,.396],[.8,.411],[.62,.42]],[158,18,21],.074)
  panel(-1,side,[[0,.26],[.178,.26],[.18,.363],[0,.363]],[40,51,59],.077)
  for(let j=0;j<6;j++){
   const x=.017+j*.024
   panel(-1,side,[[x,.282],[x+.014,.282],[x+.014,.332],[x,.332]],alloy,.08)
  }
  for(let j=0;j<4;j++){
   const y=.502+.043*j
   panel(-1,side,[[.03,y],[.84,y],[.84,y+.011],[.03,y+.011]],carbon,.055)
  }
  for(const x of [.19,.41,.72])box(6,x*side,.175,tail-.064,.024,.126,.283,carbon)
  if(A){
   panel(-1,side,[[.26,.72],[.83,.691],[.947,.59],[.96,.36],[.682,.279],[.44,.45]],black,.069)
   tailLine(side,[[.20,.564],[.56,.638],[.94,.695]],.037)
   tailLine(side,[[.56,.638],[.845,.476]],.033)
   tailLine(side,[[.32,.49],[.62,.56],[.88,.448]],.019)
   for(const x of [.24,.47,.68,.84])box(6,side*x,.208,tail-.04,.029,.16,.42,carbon)
  }else if(B){
   tailLine(side,[[0,.59],[.64,.59],[.92,.613]],.046)
   for(let j=0;j<9;j++)panel(-1,side,[[.36+j*.055,.21],[.38+j*.055,.21],[.42+j*.055,.395],[.4+j*.055,.395]],carbon,.084)
  }else if(P){
   tailLine(side,[[0,.658],[.68,.658],[.853,.615],[.752,.578],[.55,.585]],.036)
   panel(-1,side,[[0,.47],[.82,.47],[.87,.55],[0,.55]],dark,.075)
  }else if(F){
   for(const x of [.566,.781]){
    const circle=(t,r,d)=>endPoint(-1,side*(x+r*cos(2*PI*t)),.602+r*sin(2*PI*t),d)
    surface(6,24,1,(t,b)=>circle(t,.107*b,.078),[47,16,24])
    surface(7,24,1,(t,b)=>circle(t,.067+b*.026,.083),red)
    surface(6,16,1,(t,b)=>circle(t,.038*b,.086),[96,33,34])
   }
  }else if(S){
   for(const x of [.36,.543,.726]){
    tailLine(side,[[x+.151,.668],[x+.064,.595],[x,.595]],.029)
    tailLine(side,[[x+.064,.595],[x+.151,.538]],.025)
   }
  }else tailLine(side,[[.12,.668],[.52,.69],[.737,.67],[.844,.63],[.864,.552],[.808,.493],[.66,.474],[.47,.488]],.028)
 }
 // Hollow exhaust tips, rear deck and active-wing silhouettes.
 for(const x of v.exhausts){
  const pos=(a,r,d)=>endPoint(-1,x+r*cos(2*PI*a)*(M?1.65:1),v.exhaustY+(A&&x===0?.17:0)+r*sin(2*PI*a),d)
  surface(6,16,1,(a,b)=>pos(a,.093,.04+b*.093),chrome)
  surface(6,16,1,(a,b)=>pos(a,.078+b*.015,.134),alloy)
  surface(6,16,1,(a,b)=>pos(a,.078*b,.133),black)
 }
 for(const s of sides){
  surface(6,6,3,(u,t)=>atTop(s*(.036+.52*u),-1.45-.56*t,.014),black)
  for(let i=0;i<5;i++)surface(6,3,1,(u,t)=>atTop(s*(.04+.511*u),-1.48-i*.115-.033*t,.037),[62,67,73])
 }
 if(F)surface(6,8,3,(a,b)=>atTop((a-.5)*(.32+.15*b),1.52+.244*b,.012),black)
 if(M)oval(6,0,1.214,-.38,.128,.048,.28,black)
 if(B){
  // Horseshoe intake with a polished perimeter and a centre spine.
  surface(6,32,5,(u,t)=>endPoint(1,.231*t*cos(PI*u),.155+.363*t*sin(PI*u),.096),black)
  surface(6,32,1,(u,t)=>endPoint(1,(.233+t*.018)*cos(PI*u),.155+(.363+.02*t)*sin(PI*u),.099),alloy)
  surface(6,22,1,(u,t)=>atTop(.014*(2*t-1),1.24+u, .019),alloy)
  box(6,0,.758,tail+.054,1.78,.036,.157,carbon)
 }else if(A||P){
  const h=A?1.32:1.26,z=tail+.11
  for(const side of sides){
   const x=side*(A?.44:.58)
   patch(6,[[x,.766,z+.43],[x,h+.015,z-.1],[x,h+.035,z+.04],[x,.78,z+.65]],carbon)
   box(6,x,h+.015,z,.045,.048,.32,black)
   const edge=side*(A?1.083:.973)
   patch(6,[[edge,h-.14,z-.23],[edge,h+.126,z-.19],[edge,h+.082,z+.225],[edge,h-.06,z+.21]],carbon)
   if(A)patch(4,[[edge,h-.046,z-.18],[edge,h+.06,z-.15],[edge,h+.04,z+.19]])
  }
  for(let j=0;j<2;j++)surface(6,22,8,(a,b)=>{
   const x=a*2-1
   return [x*(A?1.085:.975),h-.102*j+.038*x*x+.025*sin(b*PI*2),z+.155*cos(b*PI*2)+j*.104]
  },carbon)
  if(A){
   for(const sign of sides)patch(6,[[sign*.018,1.14,-.16],[sign*.018,.8,-2.31],[sign*.018,1.29,-2.18],[sign*.018,1.19,-1.52]],carbon)
   oval(6,0,1.15,-.38,.172,.094,.34,carbon)
   oval(6,0,1.156,-.112,.125,.063,.093,black)
  }
 }else if(v.wing){
  const h=S?1.078:1.003,z=S?-2.22:-2.028
  for(const s of sides){
   const x=s*(S?.53:.408)
   box(6,x,(h+.78)/2,z,.039,h-.707,.105,[57,65,77])
   if(S)box(6,s*1.009,h+.045,z+.09,.027,.14,.32,carbon)
  }
  surface(S?6:4,16,6,(a,b)=>{
   const x=2*a-1
   return [x*(S?1.02:.922),h+.045*x*x+.025*sin(b*2*PI),z+.144*cos(b*2*PI)+x*x*.12]
  },[52,61,74])
 }else box(4,0,.753,tail+.045,1.713,.04,.125)
  // Bevelled tires, open split spokes, inset brake discs and hub caps.
  // Only the wheel group spins. The brake calipers stay attached to the car.
  const tire=.35,segments=28,spokes=v.id==='svj'?7:5
  const rim=v.id==='svj'?[142,154,170]:v.id==='f8'?[173,182,194]:[138,151,168]
  const cap=v.id==='f8'?[235,195,43]:v.id==='svj'?[197,165,81]:[236,110,28]
  const point=(x,r,t)=>[x,Math.sin(t)*r,Math.cos(t)*r]
  for(let i=0;i<segments;i++){
   const a=i*2*Math.PI/segments,b=(i+1)*2*Math.PI/segments
   quad(8,point(-.10,tire,a),point(.10,tire,a),point(.10,tire,b),point(-.10,tire,b),[19,22,27])
   for(const side of [-1,1]){
    const band=(x1,r1,x2,r2,col)=>quad(8,point(side*x1,r1,a),point(side*x1,r1,b),point(side*x2,r2,b),point(side*x2,r2,a),col)
    band(.10,tire,.14,.315,[27,31,37])
    band(.14,.315,.142,.255,[24,27,32])
    band(.143,.255,.143,.24,chrome);band(.143,.24,.143,.228,rim)
    band(.143,.228,.112,.215,[42,49,58])
    tri(8,[side*.109,0,0],point(side*.109,.208,a),point(side*.109,.208,b),[44,48,55])
    tri(8,[side*.153,0,0],point(side*.153,.052,a),point(side*.153,.052,b),cap)
   }
  }
  for(const side of [-1,1])for(let i=0;i<spokes;i++){
   const a=i*2*Math.PI/spokes,x=side*.148
   const spoke=(r1,r2,a1,a2,w1,w2)=>quad(8,point(x,r1,a1-w1),point(x,r1,a1+w1),point(x,r2,a2+w2),point(x,r2,a2-w2),rim)
   spoke(.045,.15,a,a,.32,.121)
   spoke(.13,.232,a,a-.13,.106,.051);spoke(.13,.232,a,a+.13,.106,.051)
  }
  for(const side of [-1,1])for(const z of [v.front,v.rear]){
   box(6,side*(v.width+.025),v.wheel+.02,z+.15,.045,.22,.095,v.id==='svj'?[232,183,24]:[217,42,30])
  }
  v.groups=groups
  v.triangles=triangles.filter(t=>t.k!==8)
  const wheels=triangles.filter(t=>t.k===8)
  for(const x of [-v.width+.08,v.width-.08])for(const z of [v.front,v.rear])for(const t of wheels){
   const move=p=>[p[0]+x,p[1]+v.wheel,p[2]+z]
   v.triangles.push({k:8,a:move(t.a),b:move(t.b),c:move(t.c),col:t.col})
  }
  const unique=new Map()
  for(const f of v.triangles){
   const n=f.a.n||cross(f.a,f.b,f.c)
   f.na=n;f.nb=f.b.n||n;f.nc=f.c.n||n
   f.key=(f.k<<24)|(f.col[0]<<16)|(f.col[1]<<8)|f.col[2]
   for(const p of [f.a,f.b,f.c])if(!unique.has(p))unique.set(p,unique.size*3)
  }
  // Pack the studio mesh once. No triangle graphs or per-pixel objects live in the driving loop.
  v.vertices=new Float32Array(unique.size*3)
  for(const [point,i] of unique)v.vertices.set(point,i)
  v.faces=new Uint32Array(v.triangles.length*4)
  v.normals=new Float32Array(v.triangles.length*9)
  v.triangles.forEach((f,i)=>{
   v.faces.set([unique.get(f.a),unique.get(f.b),unique.get(f.c),f.key],i*4)
   v.normals.set(f.na,i*9);v.normals.set(f.nb,i*9+3);v.normals.set(f.nc,i*9+6)
  })
  delete v.triangles
  for(const g of groups){
   g.xyz=new Float32Array(g.xyz);g.colors=new Uint8Array(g.colors)
   if(g.normals)g.normals=new Float32Array(g.normals)
  }

 }
 vehicles.forEach(model)
 let index=0,paintIndex=-1,storageOK=true,previewView=0
 // Cosmetic wallet. Separate keys from cjTour1.*, so best-gem and medal records stay
 // read-only history and can never be spent by accident.
 let coinBank=0,unlocked={}
 try{coinBank=Math.max(0,Number(localStorage.getItem('cjCoins1'))||0)}catch(e){}
 try{unlocked=JSON.parse(localStorage.getItem('cjUnlocks1')||'{}')||{}}catch(e){unlocked={}}
 try{
  const wallet=JSON.parse(localStorage.getItem('cjWallet2'))
  if(wallet&&Number.isSafeInteger(wallet.coins)&&wallet.coins>=0&&wallet.owned&&typeof wallet.owned==='object'){
   coinBank=wallet.coins;unlocked=wallet.owned
  }
 }catch{}
 function walletSave(){
  try{localStorage.setItem('cjWallet2',JSON.stringify({coins:coinBank,owned:unlocked}));return true}catch(e){return false}
 }
 function addCoins(n){coinBank=Math.min(999999,coinBank+max(0,n|0));walletSave();return coinBank}
 function spend(n){n=max(0,n|0);if(n>coinBank)return false;coinBank-=n;if(walletSave())return true;coinBank+=n;return false}
 function isLocked(c){return false}
 function unlock(c){
  if(c.wonder)return !isLocked(c)
  if(!c.cost)return true
  if(unlocked[c.id])return true
  if(coinBank<c.cost)return false
  coinBank-=c.cost;unlocked[c.id]=1;if(walletSave())return true
  delete unlocked[c.id];coinBank+=c.cost;return false
 }
 // Best records are monotonic. A challenge counts once regardless of repeats.
 function milestones(){
  let wins=0,medals=0,gold=0
  try{
   for(const {key:r} of atlasRoutes){
    const prefix='cjTour1.'+r+'.',tier=Number(localStorage.getItem(prefix+'medal'))
    if([1,2,3].includes(tier))medals++
    if(tier===3)gold++
    for(let i=0;i<8;i++){
     const score=Number(localStorage.getItem(prefix+i))
     if(Number.isFinite(score)&&score>0)wins++
    }
   }
  }catch{}
  return [wins,medals,gold]
 }
 // 成就解锁：后三辆车 goals=[不同挑战完成数,获牌环线数,金牌环线数]，全达成才可选，不能买。
 function available(v,stats){if(!v||!v.goals)return true;stats=stats||milestones();return v.goals.every((n,i)=>!n||(stats[i]||0)>=n)}
 let raw=null,saved=null
 try{raw=localStorage.getItem('chijingGarage')}catch{storageOK=false}
 try{saved=JSON.parse(raw)}catch{}
 if(saved){index=Math.max(0,vehicles.findIndex(v=>v.id===saved.car));paintIndex=colors.findIndex(c=>c.id===saved.paint)}
 if(!available(vehicles[index],milestones())){index=0;paintIndex=-1}
 const finishes=vehicles.map(v=>{
  const id=saved&&saved.finishes&&saved.finishes[v.id],i=colors.findIndex(c=>c.id===id)
  return i<0?colors.findIndex(c=>c.id===v.paint):i
 })
 if(paintIndex<0)paintIndex=finishes[index]
 finishes[index]=paintIndex
 function save(){
  try{localStorage.setItem('chijingGarage',JSON.stringify({car:vehicles[index].id,paint:colors[paintIndex].id,finishes:Object.fromEntries(vehicles.map((v,i)=>[v.id,colors[finishes[i]].id]))}));storageOK=true}catch{storageOK=false}
 }
 // Software studio for the garage and the two cached, transparent driving sprites.
 // Rasterize the same mesh as WebGL. Shade only visible pixels, using interpolated normals.
 const draft=document.createElement('canvas')
 let depth,mask,lighting,rgba
 const screen=new Float32Array(Math.max(...vehicles.map(v=>v.vertices.length)))
 function render(c,v,paint,angle=.73,braking=false){
  const spriteView=c===sprite||c===brakeSprite
  const w=c.width,h=c.height,g=c.getContext('2d'),ca=cos(angle),sa=sin(angle)
  const pitch=spriteView?.214:.202,cp=cos(pitch),sp=sin(pitch),persp=spriteView?0:.079
  if(draft.width!==w||draft.height!==h){
   draft.width=w;draft.height=h
   rgba=draft.getContext('2d').createImageData(w,h)
   depth=new Float32Array(w*h);mask=new Uint32Array(w*h);lighting=new Float32Array(w*h*3)
  }
  depth.fill(-100);mask.fill(0)
  let left=10,right=-10,low=10,high=-10
  function project(p){
   const z=p[0]*sa+p[2]*ca,alt=p[1]-.58,d=z*cp+alt*sp,k=1/(1-d*persp)
   const x=(p[0]*ca-p[2]*sa)*k,y=(alt*cp-z*sp)*k
   left=min(left,x);right=max(right,x);low=min(low,y);high=max(high,y)
   p.sx=x;p.sy=y;p.sd=d
  }
  const vertices=v.vertices,faces=v.faces,normals=v.normals
  for(let i=0;i<vertices.length;i+=3){
   const px=vertices[i],py=vertices[i+1]-.58,pz=vertices[i+2]
   const z=px*sa+pz*ca,d=z*cp+py*sp,k=1/(1-d*persp)
   const x=(px*ca-pz*sa)*k,y=(py*cp-z*sp)*k
   left=min(left,x);right=max(right,x);low=min(low,y);high=max(high,y)
   screen[i]=x;screen[i+1]=y;screen[i+2]=d
  }
  const scale=min(w*(spriteView?.915:.935)/(right-left),h*(spriteView?.85:.82)/(high-low))
  const ox=w/2-(left+right)*.5*scale,oy=h*(spriteView?.93:.901)+low*scale
  for(let face=0,normal=0;face<faces.length;face+=4,normal+=9){
   const a=faces[face],b=faces[face+1],d=faces[face+2]
   const x0=ox+screen[a]*scale,y0=oy-screen[a+1]*scale,x1=ox+screen[b]*scale,y1=oy-screen[b+1]*scale,x2=ox+screen[d]*scale,y2=oy-screen[d+1]*scale
   const den=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
   if(abs(den)<.0001)continue
   const xMin=max(0,Math.floor(min(x0,x1,x2))),xMax=min(w-1,Math.ceil(max(x0,x1,x2)))
   const yMin=max(0,Math.floor(min(y0,y1,y2))),yMax=min(h-1,Math.ceil(max(y0,y1,y2)))
   const da=(y1-y2)/den,db=(y2-y0)/den
   for(let y=yMin;y<=yMax;y++){
    let u=da*(xMin+.5-x2)+(x2-x1)*(y+.5-y2)/den
    let t=db*(xMin+.5-x2)+(x0-x2)*(y+.5-y2)/den
    for(let x=xMin;x<=xMax;x++,u+=da,t+=db){
     const q=1-u-t
     if(u<-.00001||t<-.00001||q<-.00001)continue
     const z=u*screen[a+2]+t*screen[b+2]+q*screen[d+2],i=y*w+x
     if(z<depth[i])continue
     depth[i]=z;mask[i]=faces[face+3]
     const j=i*3
     lighting[j]=u*normals[normal+0]+t*normals[normal+3]+q*normals[normal+6]
     lighting[j+1]=u*normals[normal+1]+t*normals[normal+4]+q*normals[normal+7]
     lighting[j+2]=u*normals[normal+2]+t*normals[normal+5]+q*normals[normal+8]
    }
   }
  }
  const pixels=rgba.data,base=parseInt(paint.hex.slice(1),16)
  pixels.fill(0)
  // ---- 车身喷漆（贴花）：只在车漆像素（material>>>24===4）上叠加 ----
  let dc=null,dcSpan=1,dcH=1,dcCx=0,dcCy=0,dcHalf=1,dcCos=1,dcSin=0,dcInv=1
  try{
   dc=(typeof spray!=='undefined'&&spray.get)?spray.get(v.id):null
   if(dc&&dc.data){
    dcSpan=max(.0001,right-left);dcH=max(.0001,high-low)
    dcCx=ox+(left+dcSpan*dc.u)*scale
    dcCy=oy-(low+dcH*dc.v)*scale
    dcHalf=max(6,dcSpan*scale*dc.s*.5)
    dcCos=cos(dc.r);dcSin=sin(dc.r)
    dcInv=1/(2*dcHalf)
   }else dc=null
  }catch(e){dc=null}
  for(let i=0;i<w*h;i++){
   const material=mask[i]
   if(!material)continue
   const k=material>>>24,j=i*3,nx=lighting[j],ny=lighting[j+1],nz=lighting[j+2]
   const len=sqrt(nx*nx+ny*ny+nz*nz)||1
   const along=(nx*sa+nz*ca)/len,up=ny/len
   const facing=along*cp+up*sp,sign=facing<0?-1:1
   const x=(nx*ca-nz*sa)/len*sign,y=up*sign,f=abs(facing)
   const height=.58+sp*depth[i]+cp*(oy-Math.floor(i/w))/scale*(1-depth[i]*persp)
   const ao=.46+.54*satLight(height*2.12)
   const rx=2*f*x,ry=2*f*y-sp
   const diffuse=max(0,.68*y-.45*x+.45*sign*along)
   const rim=(1-f)**3
   // Studio horizon and two broad strip lights reflected in the clear coat.
   const horizon=satLight((ry+.065)*11)
   const line=satLight(1-abs(ry-.34-.13*rx)/.056)
   const soft=satLight(1-abs(ry-.73+.26*rx)/.235)
   const strip=satLight(1-abs(rx+.77)/.067)*satLight(ry*6)
   const band=satLight(1-abs(ry-.09-.28*rx)/.022)
   const reflection=4+19*horizon+98*line+45*soft+112*strip+rim*84+61*band
   const rgb=k===4?base:material
   let light=(.51+.38*diffuse+.18*y)*ao,gloss=0
   if(k===4){
    light=(.51+.405*diffuse+.136*y+.068*horizon)*ao
    gloss=reflection*(.195+.44*rim)+44*soft*soft+26*line
    light*=.92+.095*satLight((height-.48)*25)
   }else if(k===5){
    const sky=satLight((height-.75)*2.7)
    const beam=satLight(1-abs(rx+.48*ry-.28)/.19)
    light=.14+.36*sky;gloss=reflection*.52+max(0,ry)*17+beam*beam*34+7*sky
   }
   else if(k===7){light=1;gloss=0}
   else if((rgb&255)>245){light=1.05;gloss=14}
   else{gloss=.16*reflection;light+=k===8?.28:.14
    if(k===8&&(rgb&255)>100){light+=.22*satLight((height-.32)*5);gloss+=14+19*soft}}
   const o=i*4
   let pr=k===7?255:((rgb>>16)&255)*light+gloss*.91
   let pg=k===7?(braking?99:16):((rgb>>8)&255)*light+gloss
   let pb=k===7?(braking?67:30):(rgb&255)*light+gloss*1.12
   if(dc&&k===4){
    const px=i%w,py=(i/w)|0
    const lx=px-dcCx,ly=py-dcCy
    const du=.5+(lx*dcCos+ly*dcSin)*dcInv
    const dv=.5+(-lx*dcSin+ly*dcCos)*dcInv
    if(du>0&&du<1&&dv>0&&dv<1){
     const si=(((dv*dc.h)|0)*dc.w+((du*dc.w)|0))*4
     const a=dc.data[si+3]
     if(a>8){
      const aa=(a/255)*dc.op
      const tr=dc.tint?dc.tint[0]:dc.data[si]
      const tg=dc.tint?dc.tint[1]:dc.data[si+1]
      const tb=dc.tint?dc.tint[2]:dc.data[si+2]
      const shade=clamp((pr+pg+pb)/3/255,.25,1.35)
      pr=pr*(1-aa)+tr*shade*aa
      pg=pg*(1-aa)+tg*shade*aa
      pb=pb*(1-aa)+tb*shade*aa
     }
    }
   }
   pixels[o]=pr
   pixels[o+1]=pg
   pixels[o+2]=pb
   pixels[o+3]=255
  }
  draft.getContext('2d').putImageData(rgba,0,0)
  g.clearRect(0,0,w,h)
  if(!spriteView){
   function shadow(x,y,rx,ry,alpha){
    g.save();g.translate(x,y);g.scale(rx,ry);g.globalAlpha=alpha
    const shade=g.createRadialGradient(0,0,0,0,0,1)
    shade.addColorStop(0,'#020407');shade.addColorStop(.64,'#00040ac2');shade.addColorStop(1,'#01021000')
    g.fillStyle=shade;g.fillRect(-1,-1,2,2);g.restore()
   }
   const ground=oy+.58*cp*scale
   g.save();g.translate(ox,ground);g.rotate(-sa*ca*sp*1.52)
   shadow(0,0,scale*(1.33+1.5*abs(sa)),scale*.444,.97);g.restore()
   for(const z of [v.front,v.rear])for(const side of [-1,1]){
    const q=[side*(v.width-.08),0,z];project(q)
    shadow(ox+q.sx*scale,oy-q.sy*scale,scale*.42,scale*.072,1)
   }
  }
  g.drawImage(draft,0,0)
  try{window.__carBBox={left,right,low,high,scale,ox,oy,w,h}}catch(e){}
  if(spriteView&&v.goals)v.spriteWidth=(right-left)*scale/w
  if(spriteView)return v.exhausts.map(x=>{
   const p=[x,v.exhaustY+(v.id==='apollo'&&x===0?.17:0),v.tail-.21];project(p)
   return [(ox+p.sx*scale)/w-.5,-.507+(oy-p.sy*scale)/h*.54]
  })
 }
 function satLight(n){return n<0?0:n>1?1:n}
 const sprite=document.createElement('canvas'),brakeSprite=document.createElement('canvas')
 sprite.width=brakeSprite.width=768;sprite.height=brakeSprite.height=414
 // Cached pictures of the real models (baked from the glTF) keep the chosen car visible
 // after the game drops to the Canvas renderer. Tinted per paint, built on demand.
 // Composite the two model passes once per selected finish. Never tint glass or wheels.
 const viewsCache=Object.create(null)
 function photo(v,paint,side=false){
  const key=v.id+(side?'Side':'')
  const slot=viewsCache[key]
  if(!slot?.ready)return null
  if(slot.paint===paint)return slot.canvas
  const {canvas:cv,img,mask}=slot
  const w=cv.width=img.width,h=cv.height=img.height,g=cv.getContext('2d',{willReadFrequently:true})
  g.drawImage(mask,0,0)
  const light=g.getImageData(0,0,w,h).data
  g.clearRect(0,0,w,h);g.drawImage(img,0,0)
  const pixels=g.getImageData(0,0,w,h),d=pixels.data
  const rgb=parseInt(paint.hex.slice(1),16),r=rgb>>16,b=rgb&255,m=(rgb>>8)&255
  for(let i=0;i<d.length;i+=4){
   if(!d[i+3]||light[i]<3)continue
   const a=light[i]/255
   d[i]=Math.min(255,d[i]*CAR_DARKEN+r*a);d[i+1]=Math.min(255,d[i+1]*CAR_DARKEN+m*a);d[i+2]=Math.min(255,d[i+2]*CAR_DARKEN+b*a)
  }
  g.putImageData(pixels,0,0);slot.paint=paint
  return cv
 }
 function heroPicture(){return photo(vehicles[index],colors[paintIndex])}
 for(const v of vehicles){
  if(v.goals)continue
  v.crop=v.id==='svj'?[127,61,386,234]:v.id==='p1'?[119,11,401,252]:[117,40,405,274]
  for(const suffix of ['','Side']){
   const key=v.id+suffix,src='./realism/cache/'+key
   const slot=viewsCache[key]={canvas:document.createElement('canvas'),img:new Image(),mask:new Image(),ready:false}
   slot.img.src=src+'.webp';slot.mask.src=src+'Mask.webp'
   Promise.all([slot.img.decode(),slot.mask.decode()]).then(()=>{
    slot.ready=true
    if(suffix&&$('garage').open)refreshCards()
   }).catch(()=>{})
  }
 }
 let refreshCards=()=>{}
 let garagePreviewTried=false,garagePreviewUsed=false
 let ports
 function updateSprite(){
  ports=render(sprite,vehicles[index],colors[paintIndex],Math.PI)
  render(brakeSprite,vehicles[index],colors[paintIndex],Math.PI,true)
 }
 updateSprite()
 function select(i,p=finishes[i]){
  if(i===index&&p===paintIndex)return
  if(!available(vehicles[i],milestones()))return
  if(colors[p]&&isLocked(colors[p]))p=finishes[i]
  index=i;paintIndex=p;finishes[i]=p;updateSprite();save();dirty=true
 }
 function init(){
  const dialog=$('garage'),hero=$('garageHero'),list=$('garageCars'),swatches=$('garagePaints')
  const cards=[],chips=[],thumbs=[],thumbPaint=[]
  let pending=-1,display=index,stats=milestones()
  const buy=$('buyPaint')
  buy.onclick=()=>{
   if(pending<0||display!==index)return
   if(!unlock(colors[pending])){$('balance').textContent='未能保存，未扣费';return}
   select(index,pending);pending=-1;refresh()
  }
  vehicles.forEach((v,i)=>{
   const button=document.createElement('button'),thumb=document.createElement('canvas'),name=document.createElement('span'),brand=document.createElement('small')
   thumb.width=300;thumb.height=150;render(thumb,v,colors.find(c=>c.id===v.paint));thumb.setAttribute('aria-hidden','true')
   brand.textContent=v.brand;name.textContent=v.name
   if(v.id==='svj'){
    const prefix=document.createElement('span');prefix.textContent='Aventador '
    name.replaceChildren(prefix,'SVJ')
   }
   button.append(thumb,brand,name)
   button.setAttribute('aria-label',v.title+' '+v.name);button.onclick=()=>{pending=-1;display=i;if(i!==index&&available(v,stats))select(i);refresh()}
   cards.push(button);thumbs.push(thumb);thumbPaint.push(v.paint);list.append(button)
  })
  colors.forEach((c,i)=>{
   const button=document.createElement('button');button.style.setProperty('--paint',c.hex)
   const locked=isLocked(c)
   button.setAttribute('aria-label',c.name+(c.cost?(locked?' · 需 '+c.cost+' 金币':' · 已解锁'):''))
   button.title=c.name+(c.cost?(locked?' · 需 '+c.cost+' 金币':' · 已解锁'):'')
   button.classList.toggle('locked',locked)
   button.dataset.cost=c.cost||''
   button.onclick=()=>{
    if(display!==index)return
    pending=isLocked(c)&&pending!==i?i:-1
    if(!isLocked(c))select(index,i)
    refresh()
   };chips.push(button);swatches.append(button)
  })
  // Drag updates are capped to one lower-resolution raster per display frame.
  const views=[.73,PI/2,PI+.65,-PI/2],expand=$('garageExpand')
  let azimuth=views[0],pointer=-1,anchor=0,frame=0,startX=0,startY=0,moved=false
  function resetZoom(){hero.classList.remove('inspecting')}
 function drawView(moving=false){
  const wide=dialog.classList.contains('expanded')
  const w=moving?480:wide?1200:900
  if(hero.width!==w){hero.width=w;hero.height=w/2}
  // Use the driving mesh at lower resolution during drag. Keep software as a fallback.
  const lowMemory=navigator.deviceMemory!==undefined&&navigator.deviceMemory<4
  const heavy=typeof can3!=='undefined'&&can3&&full&&!lowMemory&&
   (typeof car3d==='undefined'||!['context lost','context creation failed'].includes(car3d.status.failed))
  garagePreviewTried=heavy&&typeof car3d!=='undefined'&&typeof car3d.preview==='function'
  const id=vehicles[display].id
  garagePreviewUsed=garagePreviewTried?car3d.preview(hero,id,chosen().rgb,azimuth,()=>{
   if(dialog.open&&vehicles[display].id===id&&pointer===-1)drawView()
  }):false
  if(!garagePreviewUsed){
   const im=!moving&&azimuth===views[0]&&photo(vehicles[display],chosen(),true)
   if(im){const g=hero.getContext('2d');g.clearRect(0,0,w,w/2);g.drawImage(im,w*.042,0,w,w/2)}
   else render(hero,vehicles[display],chosen(),azimuth)
  }
  try{window.__garagePreview={tried:garagePreviewTried,used:garagePreviewUsed}}catch(e){}
   const caption=abs(azimuth-views[previewView])<.002?['前侧','侧面','后侧','另一侧'][previewView]:Math.round((azimuth*180/PI%360+360)%360)%360+'°'
   $('garageView').textContent=caption+' · 左右拖动'+(wide?(hero.classList.contains('inspecting')?' · 点按还原':' · 点按放大'):'')
   hero.setAttribute('aria-label',vehicles[display].name+' · '+chosen().name+' · '+caption)
  }
  function endDrag(e){
   if(e&&pointer!==e.pointerId)return
   if(e&&e.type==='pointerup'&&!moved&&dialog.classList.contains('expanded')){
    if(hero.classList.contains('inspecting'))resetZoom()
    else{
     const box=hero.getBoundingClientRect()
     hero.style.transformOrigin=(e.clientX-box.left)+'px '+(e.clientY-box.top)+'px'
     hero.classList.add('inspecting')
    }
   }
   pointer=-1;cancelAnimationFrame(frame);frame=0
   if(dialog.open)drawView()
  }
  hero.onpointerdown=e=>{
   if(pointer>=0||e.button!==0)return
   pointer=e.pointerId;hero.setPointerCapture(pointer)
   startX=e.clientX;startY=e.clientY;moved=false
   anchor=azimuth-e.clientX*PI*2/hero.clientWidth
  }
  hero.onpointermove=e=>{
   if(e.pointerId!==pointer)return
   if(!moved){
    if(Math.hypot(e.clientX-startX,e.clientY-startY)<5)return
    moved=true;resetZoom()
   }
   azimuth=anchor+e.clientX*PI*2/hero.clientWidth
   if(!frame)frame=requestAnimationFrame(()=>{frame=0;drawView(true)})
  }
  hero.onpointerup=hero.onpointercancel=hero.onlostpointercapture=endDrag
  function toggleView(){
   const active=dialog.classList.toggle('expanded')
   expand.textContent=active?'收起':'放大'
   expand.setAttribute('aria-pressed',active)
   resetZoom();dialog.scrollTop=0;drawView()
  }
  expand.onclick=toggleView
  // Chromium can suppress the synthesized click immediately after a fast swipe.
  // Handle a stationary touch once, leaving scrolling and keyboard clicks native.
  let tap=null
  expand.addEventListener('touchstart',e=>{tap=e.touches.length===1?e.touches[0]:null},{passive:true})
  expand.addEventListener('touchcancel',()=>{tap=null})
  expand.addEventListener('touchend',e=>{
   const a=tap,b=e.changedTouches[0];tap=null
   if(!a||a.identifier!==b.identifier||e.touches.length||!e.cancelable)return
   e.preventDefault()
   if(Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)<10)toggleView()
  },{passive:false})
  refreshCards=()=>{
   cards.forEach((b,i)=>{
    b.setAttribute('aria-pressed',i===display)
    const v=vehicles[i],locked=!available(v,stats)
    b.classList.toggle('carLocked',locked)
    b.setAttribute('aria-label',v.title+' '+v.name+(locked?' · 未解锁，可预览':i===index?' · 已装备':''))
    const color=colors[finishes[i]],im=photo(vehicles[i],color,true)
    const key=color.id+!!im
    if(thumbPaint[i]===key)return
    if(im){
     const g=thumbs[i].getContext('2d')
     g.clearRect(0,0,300,150);g.drawImage(im,10,-6,312,156)
    }else render(thumbs[i],vehicles[i],color)
    thumbPaint[i]=key
   })
  }
  const chosen=()=>colors[pending<0?finishes[display]:pending]
  function refresh(){
   resetZoom()
   const v=vehicles[display],color=chosen()
   const locked=!available(v,stats)
   $('garageClose').textContent=locked?'返回':'完成'
   const goals=$('garageGoals')
   goals.hidden=!locked
   dialog.querySelector('.garage-finish').hidden=locked
   if(locked){
    const labels=['不同挑战','获牌环线','金牌环线']
    goals.textContent='成就解锁 · 完成成就后解锁（不能购买）\n解锁进度　'+v.goals.map((n,i)=>n?labels[i]+' '+Math.min(stats[i],n)+'/'+n:'').filter(Boolean).join('　')
    if(v.id==='apollo')goals.append(document.createElement('br'),'金牌条件 · 每 6.4 公里限时 165 秒，超车 ≥ 8，漂移 ≥ 500，零碰撞')
   }
   $('garageTitle').textContent=v.name;$('garageBrand').textContent=v.title+' / '+v.brand
   const tune=vehicleTunes[v.id]
   $('garageTune').textContent=tune.label+'　'+tune.feel
   $('garageTune').style.setProperty('--accent',tune.accent)
   $('garagePaintName').textContent=color.name
   $('balance').textContent=locked?'仅预览 · 当前驾驶 '+vehicles[index].name:storageOK?'◆ '+coinBank+' 金币':'本次选择无法保存'
   buy.hidden=pending<0;buy.disabled=!!color.wonder||coinBank<color.cost
   buy.textContent=pending<0?'':color.wonder?'发现「'+(color.wonder==='aurora'?'极光爆发':'深海巨鲸')+'」解锁':buy.disabled?'试色 · 还差 '+(color.cost-coinBank)+' 金币':'解锁并装备 · '+color.cost+' 金币'
   $('garageButton').title='当前车辆 · '+vehicles[index].name
   refreshCards()
   chips.forEach((b,i)=>{
    const c=colors[i],lock=isLocked(c)
    b.classList.toggle('locked',lock)
    b.setAttribute('aria-label',b.title=c.name+(lock?(c.wonder?' · 奇遇限定':' · 试色 · '+c.cost+' 金币'):''))
    b.setAttribute('aria-pressed',c===color)
   })
   $('garageAngle').textContent=['查看侧面','查看车尾','查看另一侧','查看车头'][previewView]
   drawView()
  }
  const realism=$('realismOverlay'),realismFrame=$('realismFrame')
  $('garageRealism').onclick=()=>{realism.hidden=false;realismFrame.src='./realism/index.html'+'?car='+vehicles[display].id+'&paint='+chosen().hex.slice(1)}
  $('realismBack').onclick=()=>{realismFrame.removeAttribute('src');realism.hidden=true;drawView()}
  $('garageButton').onclick=()=>{if(!rendererFn)return;if(mode==='play')show('pause');stats=milestones();display=index;pending=-1;refresh();dialog.showModal()}
  $('garageClose').onclick=()=>dialog.close()
  $('garageAngle').onclick=()=>{previewView=(previewView+1)%4;azimuth=views[previewView];refresh()}
  dialog.addEventListener('close',()=>{
   if(!realism.hidden){realismFrame.removeAttribute('src');realism.hidden=true}
   endDrag();resetZoom();dialog.classList.remove('expanded');expand.textContent='放大';expand.setAttribute('aria-pressed','false');pending=-1;syncCar3d();dirty=true
  })
  $('garageButton').disabled=false
 }
 function historySprite(id,paint){
  const v=vehicles.find(x=>x.id===id),c=colors.find(x=>x.id===paint)
  if(!v||!c)return null
  const image=photo(v,c)
  if(!image&&v.goals){const cv=document.createElement("canvas");cv.width=640;cv.height=360;render(cv,v,c,Math.PI);return cv}
  if(!image)return null
  const cv=document.createElement('canvas')
  cv.width=image.width;cv.height=image.height;cv.getContext('2d').drawImage(image,0,0)
  return cv
 }
 return {vehicles,colors,historySprite,init,render,available,milestones,redraw:()=>{try{drawView()}catch(e){}},addCoins,spend,unlock,isLocked,get balance(){return coinBank},get unlocked(){return Object.assign({},unlocked)},get sprite(){return heroPicture()||(keys.s?brakeSprite:sprite)},get usingHero(){return !!heroPicture()},get ports(){return ports},get current(){return vehicles[index]},get paint(){return colors[paintIndex]}}
})()
