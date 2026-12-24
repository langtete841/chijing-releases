// 秘境奇遇 · WebGL 特效层
//
// 复用游戏已有的 WebGL2 上下文与相机参数：不新建画布、不新建渲染管线，只加一个极小的
// 顶点色程序，画完就恢复深度与混合状态，交还给 render.js。
//
// 本文件只负责"天/海/光"：极光光幕、鲸鱼（含水面波纹与水雾）、飞行物与光束、极光晶尘。
// 车辆类（幽灵车 / 另一个自己）仍由 wonders.js 在 HUD 画布上用精灵绘制。
//
// 动画一律用**游戏时间**（wonders.active.t）而不是墙钟：暂停即冻结，恢复不跳帧。
const wonders3d=(()=>{
 const MAXV=1400                      // 顶点上限（每个 7 个 float）
 const data=new Float32Array(MAXV*7)  // 只在这里分配一次，逐帧 bufferSubData 复用
 let n=0,split=0
 let gl=null,prog=null,buf=null,vao=null,uni={},ready=false,failed=false
 let hostProg=null
 const VERT=`#version 300 es
 layout(location=0) in vec3 pos;
 layout(location=1) in vec4 col;
 uniform vec3 eye,dir;
 uniform vec2 scale;
 out vec4 vcol; out float height;
 void main(){
  vec3 r=normalize(vec3(dir.z,0.,-dir.x));
  vec3 q=pos-eye;
  float z=dot(q,dir);
  gl_Position=vec4(dot(q,r)*scale.x,dot(q,cross(dir,r))*scale.y,z*1.0001-.16,z);
  vcol=col; height=pos.y;
 }`
 const FRAG=`#version 300 es
 precision highp float;
 in vec4 vcol; in float height; uniform float water;
 out vec4 color;
 void main(){ if(height<water)discard; color=vcol; }`
 function init(){
  if(ready||failed)return ready
  try{
   const cv=document.getElementById('scene')
   gl=cv.getContext('webgl2')
   if(!gl)throw Error('no webgl2')
   const mk=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s)
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
   prog=gl.createProgram()
   gl.attachShader(prog,mk(gl.VERTEX_SHADER,VERT));gl.attachShader(prog,mk(gl.FRAGMENT_SHADER,FRAG))
   gl.linkProgram(prog)
   if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
   for(const k of ['eye','dir','scale','water'])uni[k]=gl.getUniformLocation(prog,k)
   buf=gl.createBuffer()
   vao=gl.createVertexArray()
   gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf)
   gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW)
   gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0)
   gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12)
   gl.bindVertexArray(null)
   ready=true
  }catch(e){failed=true;ready=false;try{console.warn('wonders3d init failed',e)}catch(_){}}
  return ready
 }
 // —— 顶点写入（不分配对象）——
 function push(x,y,z,r,g,b,a){
  if(n>=MAXV)return
  const o=n*7
  data[o]=x;data[o+1]=y;data[o+2]=z;data[o+3]=r;data[o+4]=g;data[o+5]=b;data[o+6]=a
  n++
 }
 function quad(p0,p1,p2,p3,r,g,b,a){
  push(p0[0],p0[1],p0[2],r,g,b,a);push(p1[0],p1[1],p1[2],r,g,b,a);push(p2[0],p2[1],p2[2],r,g,b,a)
  push(p0[0],p0[1],p0[2],r,g,b,a);push(p2[0],p2[1],p2[2],r,g,b,a);push(p3[0],p3[1],p3[2],r,g,b,a)
 }
 // —— 世界锚点：以玩家前方一段路为基准 ——
 const A={x:0,y:0,z:0,ax:0,az:0,rx:0,rz:0}
 function anchor(sample){
  const q=at(sample),r=road(sample)
  A.x=q[0];A.y=q[1];A.z=q[2];A.ax=r[0];A.az=r[1]
  A.rx=r[1];A.rz=-r[0]
 }
 const T=[0,0,0]
 function world(lat,up,fwd){
  T[0]=A.x+A.rx*lat+A.ax*fwd
  T[1]=A.y+up
  T[2]=A.z+A.rz*lat+A.az*fwd
  return T
 }
 // ———————————————— 极光：边缘渐隐的光幕 ————————————————
 // 每个顶点单独带 alpha：
 //   横向包络 (1-u²)^2.5 → 两端收到 0，边界处没有"矩形截断"
 //   纵向包络 → 顶部浓、向下渐隐，像垂下来的幕
 //   亮度在 u 方向用两组不同速度的正弦叠加 → 亮度不均，相位随游戏时间缓慢流动
 const AUR_COLS=26,AUR_SPAN=330
 function aurEnvU(u){const q=1-u*u;return q<=0?0:q*q*Math.sqrt(q)}
 function aurBright(u,t,k){
  const w=sin(u*3.1+t*.20+k*1.7)*.5+.5
  const w2=sin(u*1.37-t*.14+k*.7)*.5+.5
  const strands=.78+.22*sin(61*u+t*.55+k*2.3)
  return (.32+.68*(w*.62+w2*.38))*strands
 }
 let aurEdge=[1,1],aurMid=0
 const AUF={lastT:-1,ax:0,az:0,rx:0,rz:0,ok:false}
 function aurora(t,a){
  anchor(idx)
  if(t<AUF.lastT-.5||!AUF.ok){AUF.ax=A.ax;AUF.az=A.az;AUF.rx=A.rx;AUF.rz=A.rz;AUF.ok=true}
  AUF.lastT=t
  A.ax=AUF.ax;A.az=AUF.az;A.rx=AUF.rx;A.rz=AUF.rz
  const LAY=[[.36,.99,.80],[.30,.88,.97],[.42,.74,.99],[.58,.50,1]]
  for(let k=0;k<4;k++){
   const col=LAY[k],fwd=290+k*34,baseH=58+k*22,thick=54+k*10
   for(let i=0;i<AUR_COLS;i++){
    const u0=-1+2*i/AUR_COLS,u1=-1+2*(i+1)/AUR_COLS
    const e0=aurEnvU(u0),e1=aurEnvU(u1)
    const b0=aurBright(u0,t,k),b1=aurBright(u1,t,k)
    const w0=sin(u0*2.4+t*.26+k)*10,w1=sin(u1*2.4+t*.26+k)*10
    const x0=u0*AUR_SPAN,x1=u1*AUR_SPAN
    const ty0=baseH+w0+thick,ty1=baseH+w1+thick
    const by0=baseH+w0,by1=baseH+w1
    const A0=e0*b0*.32*a,A1=e1*b1*.32*a
    world(x0,ty0,fwd,T);const p00x=T[0],p00y=T[1],p00z=T[2]
    world(x1,ty1,fwd,T);const p10x=T[0],p10y=T[1],p10z=T[2]
    world(x1,by1,fwd,T);const p11x=T[0],p11y=T[1],p11z=T[2]
    world(x0,by0,fwd,T);const p01x=T[0],p01y=T[1],p01z=T[2]
    // 顶边亮、底边几乎透明（纵向渐隐写在顶点 alpha 里）
    push(p00x,p00y,p00z,col[0],col[1],col[2],A0)
    push(p10x,p10y,p10z,col[0],col[1],col[2],A1)
    push(p11x,p11y,p11z,col[0],col[1],col[2],A1*.04)
    push(p00x,p00y,p00z,col[0],col[1],col[2],A0)
    push(p11x,p11y,p11z,col[0],col[1],col[2],A1*.04)
    push(p01x,p01y,p01z,col[0],col[1],col[2],A0*.04)
    // Feather the upper rim into the sky.
    push(p00x,p00y,p00z,...col,A0)
    push(p10x,p10y,p10z,...col,A1)
    push(p10x,p10y+32,p10z,...col,0)
    push(p00x,p00y,p00z,...col,A0)
    push(p10x,p10y+32,p10z,...col,0)
    push(p00x,p00y+32,p00z,...col,0)
    if(k===0&&i===0)aurEdge[0]=A0
    if(k===0&&i===AUR_COLS-1)aurEdge[1]=A1
    if(k===0&&i===(AUR_COLS>>1))aurMid=A0
   }
  }
 }
 // ———————————————— 巨鲸 ————————————————
 // 几何：7 圈 × 16 段的身体（中段拱起 = 弓背）+ 鼻端扇 + 两片胸鳍 + 水平尾鳍。
 // 姿态：出水抬头 → 中段转体（绕长轴滚转）→ 落水低头，全部围绕一个"水面"基准。

 const WH={
  latBase:-180,hdg:1.17,water:-2,           // 把跃出点放到海面远侧，离开道路与小地图
  rings:[15,11,6,1,-5,-10,-14],seg:16
 }
 const WX={cp:1,sp:0,cr:1,sr:0,ch:1,sh:0,yOff:0}
 const WP=[0,0,0]
 const box={minY:0,maxY:0,minLat:0,maxLat:0,n:0}
 function whRadius(f){const q=1-(f/17)*(f/17);return q<=0?.6:4.7*Math.sqrt(q)*(1+.12*f/17)}
 function whArch(f){return 3.1*cos(f/34*PI*.95)}   // 弓背：中段最高
 function whptSwing(f,l,u,pf,pu,ang){
  const df=f-pf,du=u-pu,c=cos(ang),s=sin(ang)
  whpt(pf+df*c-du*s,l,pu+df*s+du*c)
 }
 function whpt(f,l,u){
  f*=1.7;l*=1.7;u*=1.7
  const l2=l*WX.cr-u*WX.sr,u2=l*WX.sr+u*WX.cr
  const f2=f*WX.cp-u2*WX.sp,u3=f*WX.sp+u2*WX.cp
  const fwd=f2*WX.ch-l2*WX.sh,lat=WH.latBase+f2*WX.sh+l2*WX.ch
  world(lat,WX.yOff+u3,fwd,T)
  WP[0]=T[0];WP[1]=T[1];WP[2]=T[2]
 }
 const C4=new Float32Array(12)
 function corner(i,f,l,u){whpt(f,l,u);C4[i]=WP[0];C4[i+1]=WP[1];C4[i+2]=WP[2]}
 function pushTri(a,b,c,r,g,b2,al){
  push(C4[a],C4[a+1],C4[a+2],r,g,b2,al)
  push(C4[b],C4[b+1],C4[b+2],r,g,b2,al)
  push(C4[c],C4[c+1],C4[c+2],r,g,b2,al)
 }
 const WHF={lastT:-1,x:0,y:0,z:0,ax:0,az:0,rx:0,rz:0,ok:false}
 function whale(t,a){
  if(t<WHF.lastT-.5||!WHF.ok){
   anchor(idx+180)
   WHF.x=A.x;WHF.y=A.y;WHF.z=A.z
   WHF.ax=A.ax;WHF.az=A.az;WHF.rx=A.rx;WHF.rz=A.rz;WHF.ok=true
  }
  WHF.lastT=t
  A.x=WHF.x;A.y=WHF.y;A.z=WHF.z
  A.ax=WHF.ax;A.az=WHF.az;A.rx=WHF.rx;A.rz=WHF.rz
  // 出水/落水弧线：先潜在水下（只露出背脊），再跃出约 14 m，最后没入水里
  const A0=clamp((t-1.6)/12.4,0,1)
  const surge=clamp((A0-.16)/.70,0,1)          // 0.16 前在水下，0.86 后开始没入
  const lift=(surge<=0||surge>=1)?0:sin(surge*PI)
  WX.yOff=WH.water-8+lift*13               // 水下 8 m → 出水 5 m → 回到水下
  // 完全没在水里时不俯仰（否则 34 m 长的身体会把鼻端翘出水面，看起来像悬空）
  const sub=clamp(lift*3,0,1)
  const pitch=cos(surge*PI)*.55*sub
  WX.sp=sin(pitch);WX.cp=cos(pitch)            // 出水抬头 / 落水低头
  const roll=sin(surge*PI*1.7)*.95
  WX.sr=sin(roll);WX.cr=cos(roll)
  WX.sh=sin(WH.hdg);WX.ch=cos(WH.hdg)
  const bodyR=.020,bodyG=.045,bodyB=.072,bodyA=clamp(lift*5,0,1)
  box.yOff=WX.yOff;box.arch=whArch(0)
  const rings=WH.rings,seg=WH.seg
  // 身体
  for(let i=0;i<rings.length-1;i++){
   const f0=rings[i],f1=rings[i+1]
   for(let j=0;j<seg;j++){
    const a0=j/seg*2*PI,a1=(j+1)/seg*2*PI
    corner(0,f0,whRadius(f0)*cos(a0),whArch(f0)+whRadius(f0)*sin(a0)*.72)
    corner(3,f0,whRadius(f0)*cos(a1),whArch(f0)+whRadius(f0)*sin(a1)*.72)
    corner(6,f1,whRadius(f1)*cos(a1),whArch(f1)+whRadius(f1)*sin(a1)*.72)
    corner(9,f1,whRadius(f1)*cos(a0),whArch(f1)+whRadius(f1)*sin(a0)*.72)
    const belly=sin((a0+a1)*.5)
    const light=Math.max(0,belly)**5*.23+Math.max(0,-belly)**3*(j%2?.22:.15)
    pushTri(0,3,6,bodyR+light,bodyG+light,bodyB+light,bodyA)
    pushTri(0,6,9,bodyR+light,bodyG+light,bodyB+light,bodyA)
   }
  }
  // 鼻端收口
  for(let j=0;j<seg;j++){
   const a0=j/seg*2*PI,a1=(j+1)/seg*2*PI
   corner(0,rings[0],whRadius(rings[0])*cos(a0),whArch(rings[0])+whRadius(rings[0])*sin(a0)*.72)
   corner(3,rings[0],whRadius(rings[0])*cos(a1),whArch(rings[0])+whRadius(rings[0])*sin(a1)*.72)
   corner(6,17,0,whArch(17))
   pushTri(0,3,6,bodyR,bodyG,bodyB,bodyA)
  }
  // 水平尾鳍绕尾根独立摆动。
  const flukeAng=sin(t*2.35)*.34+sin(t*5.1)*.06
  for(const s of [-1,1]){
   corner(0,-13.5,s*1.2,0)
   whptSwing(-16.2,s*4.2,.15,-13.5,0,flukeAng);C4[3]=WP[0];C4[4]=WP[1];C4[5]=WP[2]
   whptSwing(-19.4,s*8.6,.35,-13.5,0,flukeAng);C4[6]=WP[0];C4[7]=WP[1];C4[8]=WP[2]
   whptSwing(-16.6,s*3.4,.10,-13.5,0,flukeAng);C4[9]=WP[0];C4[10]=WP[1];C4[11]=WP[2]
   pushTri(0,3,6,.024,.05,.078,.82)
   pushTri(0,6,9,.024,.05,.078,.82)
  }
  // 胸鳍用不同相位慢拍。
  for(const s of [-1,1]){
   const pecAng=sin(t*1.55+(s>0?.9:0))*.26
   corner(0,7.2,s*4.2,-1.1)
   whptSwing(5.0,s*9.6,-3.4,7.0,-1.1,pecAng);C4[3]=WP[0];C4[4]=WP[1];C4[5]=WP[2]
   whptSwing(1.4,s*8.4,-3.2,7.0,-1.1,pecAng);C4[6]=WP[0];C4[7]=WP[1];C4[8]=WP[2]
   whptSwing(3.2,s*4.0,-1.0,7.0,-1.1,pecAng);C4[9]=WP[0];C4[10]=WP[1];C4[11]=WP[2]
   pushTri(0,3,6,.028,.058,.086,.80)
   pushTri(0,6,9,.028,.058,.086,.80)
  }
  // 记录包围盒（给测试用：判断有没有穿路 / 悬空）
  box.minY=1e9;box.maxY=-1e9;box.minLat=1e9;box.maxLat=-1e9
  for(let i=0;i<n*7;i+=7){
   const wy=data[i+1],wl=(data[i]-A.x)*A.rx+(data[i+2]-A.z)*A.rz
   if(wy<box.minY)box.minY=wy
   if(wy>box.maxY)box.maxY=wy
   if(wl<box.minLat)box.minLat=wl
   if(wl>box.maxLat)box.maxLat=wl
  }
  box.n=n
  split=n   // 剪影走正常混合；之后的水纹与水雾走加色
  // 落水水纹：两圈扩散的环（水平面内）
  const rip=clamp((surge-.45)/.55,0,1)
  if(rip>0){
   for(let r0=0;r0<2;r0++){
    const R=8+r0*10+rip*(21-r0*10)
    const al=.26*(1-rip)*(1-rip)*clamp(rip*6,0,1)*(r0?0.7:1)
    for(let j=0;j<16;j++){
     const a0=j/16*2*PI,a1=(j+1)/16*2*PI
     const inR=R,outR=R+.9
     const p0=world(WH.latBase+cos(a0)*inR,WH.water+.06,sin(a0)*inR)
     const x0=p0[0],y0=p0[1],z0=p0[2]
     const p1=world(WH.latBase+cos(a1)*inR,WH.water+.06,sin(a1)*inR)
     const x1=p1[0],y1=p1[1],z1=p1[2]
     const p2=world(WH.latBase+cos(a1)*outR,WH.water+.06,sin(a1)*outR)
     const x2=p2[0],y2=p2[1],z2=p2[2]
     const p3=world(WH.latBase+cos(a0)*outR,WH.water+.06,sin(a0)*outR)
     const x3=p3[0],y3=p3[1],z3=p3[2]
     push(x0,y0,z0,.62,.82,.92,al);push(x1,y1,z1,.62,.82,.92,al);push(x2,y2,z2,.62,.82,.92,al)
     push(x0,y0,z0,.62,.82,.92,al);push(x2,y2,z2,.62,.82,.92,al);push(x3,y3,z3,.62,.82,.92,al)
    }
   }
  }
  // 落水水雾
  if(surge>.70){
   const s=clamp((surge-.70)/.30,0,1)
   for(let i=0;i<8;i++){
    const ang=i/8*2*PI+s*1.6
    const r=6+s*22
    world(WH.latBase+cos(ang)*r,WH.water+3+sin(ang)*r*.5,sin(ang)*r,T)
    const sz=2.4+4.5*s
    quad([T[0]-sz,T[1]-sz,T[2]],[T[0]+sz,T[1]-sz,T[2]],[T[0]+sz,T[1]+sz,T[2]],[T[0]-sz,T[1]+sz,T[2]],.70,.86,.94,.15*sin(s*PI))
   }
  }
 }
 // ———————————————— 飞行物 / 晶尘 ————————————————
 const ufo={x:0,y:0,z:0}
 function ufoDraw(t,a,act){
  anchor(idx+260)
  const sweep=sin(t*.22)*180
  const up=150+sin(t*.33)*22
  world(sweep,up,320,T)
  ufo.x=T[0];ufo.y=T[1];ufo.z=T[2]
  const sz=14+3*sin(t*2.1)
  quad([ufo.x-sz,ufo.y-sz,ufo.z],[ufo.x+sz,ufo.y-sz,ufo.z],[ufo.x+sz,ufo.y+sz,ufo.z],[ufo.x-sz,ufo.y+sz,ufo.z],.85,.97,1,1.0)
  const hs=sz*9
  quad([ufo.x-hs,ufo.y-hs,ufo.z],[ufo.x+hs,ufo.y-hs,ufo.z],[ufo.x+hs,ufo.y+hs,ufo.z],[ufo.x-hs,ufo.y+hs,ufo.z],.36,.72,1,.10)
  if(act.bonus){
   const w0=sz*1.2,w1=sz*6
   quad([ufo.x-w0,ufo.y,ufo.z],[ufo.x+w0,ufo.y,ufo.z],[ufo.x+w1,ufo.y-140,ufo.z],[ufo.x-w1,ufo.y-140,ufo.z],.42,.80,1,.10)
  }
 }
 function dust(t){
  anchor(idx+120)
  const count=(typeof touch!=='undefined'&&touch)?12:24
  for(let i=0;i<count;i++){
   const f=(i*37%100)/100
   const lat=(i*53%200-100)
   world(lat,6+((i*29)%40),120+f*220,T)
   const s=1.1+((i*17)%3)*.5
   quad([T[0]-s,T[1]-s,T[2]],[T[0]+s,T[1]-s,T[2]],[T[0]+s,T[1]+s,T[2]],[T[0]-s,T[1]+s,T[2]],.72,.96,.92,.22)
  }
 }
 // ———————————————— 每帧 ————————————————
 function draw(cam,t){
  if(!full)return
  if(!init())return
  const act=(typeof wonders!=='undefined')?wonders.active:null
  if(!act)return
  // 用游戏时间：暂停时 st.t 不前进，动画自然冻结；恢复也不跳帧
  const gt=act.t
  n=0;split=0
  const id=act.id
  if(id==='aurora')return // 光幕用画布渐变层，避免三角带在山林和路面形成矩形块
  else if(id==='whale'){split=0;whale(gt,1)}
  else if(id==='ufo'){ufoDraw(gt,1,act);split=0}
  else return
  if(!n)return
  if(!hostProg)hostProg=gl.getParameter(gl.CURRENT_PROGRAM)
  gl.useProgram(prog)
  gl.uniform1f(uni.water,id==="whale"?A.y+WH.water:-1e6)
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER,buf)
  gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,n*7)
  const W=gl.drawingBufferWidth,H=gl.drawingBufferHeight
  const widen=1-.025*clamp(abs(speed)/55,0,1)-.025*force
  gl.uniform3fv(uni.eye,cam.eye);gl.uniform3fv(uni.dir,cam.dir)
  gl.uniform2f(uni.scale,cam.scale*widen*H/W,cam.scale*widen)
  gl.disable(gl.DEPTH_TEST)
  gl.depthMask(false)
  gl.enable(gl.BLEND)
  if(split>0){
   gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
   gl.drawArrays(gl.TRIANGLES,0,split)
  }
  if(n>split){
   gl.blendFunc(gl.SRC_ALPHA,gl.ONE)
   gl.drawArrays(gl.TRIANGLES,split,n-split)
  }
  gl.disable(gl.BLEND)
  gl.depthMask(true)
  gl.enable(gl.DEPTH_TEST)
  gl.bindVertexArray(null)
  if(hostProg)gl.useProgram(hostProg)
 }
 return {draw,prepare:init,get ready(){return ready},get failed(){return failed},
  get vertices(){return n},get program(){return !!prog},
  // 测试用：鲸鱼包围盒 / 极光边缘 alpha / 世界锚点与水面高度
  get debugInfo(){return {verts:n,split,water:A.y+WH.water,yOff:box.yOff,arch:box.arch,
   latBase:WH.latBase,box:{minY:box.minY,maxY:box.maxY,minLat:box.minLat,maxLat:box.maxLat,n:box.n},
   auroraEdge:[+aurEdge[0].toFixed(4),+aurEdge[1].toFixed(4)],auroraMid:+aurMid.toFixed(4),cols:AUR_COLS,span:AUR_SPAN}}}
 })()
