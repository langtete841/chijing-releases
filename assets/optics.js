const effects=window.ChijingFX4={
 post:true,empty:false,bloom:true,grade:true,exposure:1.10,vignette:.10,radial:0,auto:true,
 weather:true,wet:true,preset:new URLSearchParams(location.search).get('sky'),snap:false,
 particles:true,jets:true,rain:true,smoke:true,spray:true,tracks:true,snow:true,stats:{}
}
// World and vehicle share this pass. The HUD and controls are composited separately.
// One resolved scene + two small glow surfaces. No dependency on floating point buffers.
function createOptics(gl,world){
 const vertexSource=`#version 300 es
 out vec2 uv;
 void main(){
  uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
  gl_Position=vec4(uv*2.-1.,0.,1.);
 }`
 const source=`#version 300 es
 precision highp float;
 uniform sampler2D sceneTex,blurTex;
 uniform int stage;
 uniform vec2 pitch;
 uniform vec3 light;
 uniform vec4 grade;
 in vec2 uv;
 out vec4 outColor;
 vec3 blur(vec2 stepSize){
  vec3 c=.227027*texture(blurTex,uv).rgb;
  c+=.316216*(texture(blurTex,uv+stepSize*1.384615).rgb+texture(blurTex,uv-stepSize*1.384615).rgb);
  c+=.070270*(texture(blurTex,uv+stepSize*3.230769).rgb+texture(blurTex,uv-stepSize*3.230769).rgb);
  return c;
 }
 vec3 bright(vec2 p){
  vec3 c=texture(sceneTex,p).rgb;
  float peak=max(c.r,max(c.g,c.b));
  float luminance=dot(c,vec3(.24,.66,.10));
  float lit=smoothstep(.954,.998,mix(luminance,peak,.42));
  float led=smoothstep(.896,.985,c.r)*smoothstep(.56,.84,c.r-max(c.g,c.b));
  float cold=smoothstep(.93,.995,c.b)*smoothstep(.55,.84,c.b-c.r);
  return c*max(lit,max(cold,led*light.y))*(1.-smoothstep(.46,.59,p.y));
 }
 void main(){
  if(stage==0){
   vec2 p=pitch*.23;
   outColor=vec4(.25*(bright(uv+p)+bright(uv-p)+bright(uv+vec2(p.x,-p.y))+bright(uv+vec2(-p.x,p.y))),1.);
  }else if(stage==1){
   outColor=vec4(blur(vec2(pitch.x*1.45,0.)),1.);
  }else{
   vec3 c=texture(sceneTex,uv).rgb;
   if(stage!=4){
    vec2 q=uv-vec2(.5,.52);
    c*=grade.rgb*(1.-grade.w*smoothstep(.21,.72,length(q)));
    float lum=dot(c,vec3(.24,.66,.10));c=mix(vec3(lum),c,1.45);c=(c-.5)*1.16+.5; // vivid paint + warm golden autumn grade
    if(stage==2)c+=.07*blur(vec2(0.,pitch.y*1.25))*(1.-c);
   }
   outColor=vec4(c,1.);
  }
 }`
 const program=gl.createProgram()
 for(const [type,code] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,source]]){
  const shader=gl.createShader(type)
  gl.shaderSource(shader,code);gl.compileShader(shader)
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
  gl.attachShader(program,shader);gl.deleteShader(shader)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 const grade=gl.getUniformLocation(program,'grade')
 const stage=gl.getUniformLocation(program,'stage'),pitch=gl.getUniformLocation(program,'pitch'),light=gl.getUniformLocation(program,'light')
 const vao=gl.createVertexArray(),fb=gl.createFramebuffer()
 gl.useProgram(program)
 gl.uniform1i(gl.getUniformLocation(program,'sceneTex'),5)
 gl.uniform1i(gl.getUniformLocation(program,'blurTex'),2)
 gl.useProgram(world)
 function surface(){
  const texture=gl.createTexture()
  gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,texture)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  return texture
 }
 const unit=gl.getParameter(gl.ACTIVE_TEXTURE)
 gl.activeTexture(gl.TEXTURE5)
 const initial=gl.getParameter(gl.TEXTURE_BINDING_2D)
 const scene=surface(),first=surface(),second=surface()
 gl.bindTexture(gl.TEXTURE_2D,initial);gl.activeTexture(unit)
 function allocate(tex,w,h){
  gl.bindTexture(gl.TEXTURE_2D,tex)
  const format=tex===scene?gl.RGB:gl.RGBA
  gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,format,gl.UNSIGNED_BYTE,null)
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0)
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete optics target')
 }
 let w=0,h=0,bw=0,bh=0,failed=false,glow=false
 return (width,height,boost,dark,amber)=>{
  if(failed||!width||!height)return 0
  const active=gl.getParameter(gl.ACTIVE_TEXTURE),previous=gl.getParameter(gl.VERTEX_ARRAY_BINDING)
  const blend=gl.isEnabled(gl.BLEND),depth=gl.isEnabled(gl.DEPTH_TEST)
  gl.activeTexture(gl.TEXTURE2)
  const old2=gl.getParameter(gl.TEXTURE_BINDING_2D)
  gl.activeTexture(gl.TEXTURE5)
  const old5=gl.getParameter(gl.TEXTURE_BINDING_2D)
  // At this boundary the resolved canvas is still intact, including native MSAA.
  try{
   const bloom=!effects.empty&&effects.bloom&&visual.tier>=2&&(!effects.auto||stretch>.9)
   if(width!==w||height!==h||bloom!==glow){
    w=width;h=height;glow=bloom
    bw=glow?Math.ceil(w/4):1;bh=glow?Math.ceil(h/4):1
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
    allocate(first,bw,bh);allocate(second,bw,bh);allocate(scene,w,h)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
   }
   gl.bindTexture(gl.TEXTURE_2D,scene)
   gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h)
   gl.useProgram(program);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.bindVertexArray(vao)
   gl.uniform2f(pitch,1/bw,1/bh);gl.uniform3f(light,boost,dark,amber)
   const over=effects.grade?effects.state.cover:0,e=effects.exposure
   gl.uniform4f(grade,e*(1.07-.02*over),e*1.01,e*(.90+.02*over),effects.vignette) // warm sun: boost red, cut blue
   gl.activeTexture(gl.TEXTURE2)
   if(bloom){
    gl.viewport(0,0,bw,bh);gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
    for(let i=0;i<2;i++){
     gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,i===0?first:second,0)
     gl.bindTexture(gl.TEXTURE_2D,i===1?first:second)
     gl.uniform1i(stage,i);gl.drawArrays(gl.TRIANGLES,0,3)
    }
   }
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h)
   gl.bindTexture(gl.TEXTURE_2D,second)
   gl.uniform1i(stage,effects.empty?4:bloom?2:3);gl.drawArrays(gl.TRIANGLES,0,3)
   effects.stats.post=bloom?3:1
   return effects.stats.post
  }catch(e){failed=true;console.warn('Direct render',e);return 0}
  finally{
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height)
   gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,old2)
   gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,old5)
   gl.activeTexture(active);gl.bindVertexArray(previous);gl.useProgram(world)
   if(depth)gl.enable(gl.DEPTH_TEST)
   if(blend)gl.enable(gl.BLEND)
  }
 }
}

// Driven only by existing local race data. No mutation of climate(), handling or the race RNG.
const skyProfiles={
 // wave, speed, wind, haze, wetness, rain, overcast, mist, snow
 clear:[.76,1,.65,.35,0,0,0,0,0],
 cloud:[.8,1.1,.85,.50,.10,0,.22,.04,0],
 rain:[1.1,1.4,1.4,.80,.93,1,.45,.15,0],
 fog:[.5,.8,.3,.95,.2,0,.20,.35,0],
 snow:[.6,.8,.9,.70,.3,0,.32,.20,1]
}
function createClimateFX(){
 const now=new Float32Array(9),start=new Float32Array(9)
 let stamp=0,last=-1,px=0,pz=0,map,area,age=0,profile
 const state=effects.state={now,dt:0,time:0,reset:false,rain:0,wet:0,cover:0,mist:0,snow:0}
 function smooth(t){t=Math.min(t,1);return t*t*(3-2*t)}
 return (sky,cam,clock)=>{
  const jump=map!==MAP.id||area!==region||last<0||elapsed<last||(X-px)**2+(Z-pz)**2>900
  const dt=jump||mode!=='play'?0:Math.max(0,Math.min(.1,elapsed-last||clock-stamp))
  stamp=clock
  last=elapsed;map=MAP.id;area=region;px=X;pz=Z
  const cold=region===3||map==='xueling'||sky[1]>.45
  const hidden=inTunnel()||sky[3]>.55||cam.eye[1]<0
  let name=Object.hasOwn(skyProfiles,effects.preset)?effects.preset:
    weather===2?'clear':cold?'snow':weather===1||weather===3||sky[4]>.05?'rain':
    region===1?'cloud':region===2?'fog':sky[0]>.55?'cloud':'clear'
  if(name==='snow'&&!cold)name='cloud'
  if(!effects.weather)name='clear'
  const target=skyProfiles[name]
  if(profile!==target){
   start.set(now);age=0;profile=target;state.name=name
  }
  age+=dt
  if(jump||effects.snap)age=14
  effects.snap=false
  for(let i=0;i<9;i++)now[i]=start[i]+(target[i]-start[i])*smooth(age/(i===4?14:6))
  const config=scenery.config
  config.wave=now[0];config.waterSpeed=now[1];config.wind=now[2];config.haze=now[3]
  const outdoor=hidden?0:1-sky[3]
  state.rain=effects.weather?now[5]*outdoor:sky[4]
  state.snow=cold?now[8]*outdoor:0
  state.wet=effects.weather&&effects.wet?now[4]:sky[4]
  state.cover=now[6]*outdoor;state.mist=now[7]*outdoor
  state.rainTravel=jump?0:(state.rainTravel||0)+dt*config.wind
  state.reset=jump;state.dt=dt;state.time=jump?0:state.time+dt
  return state
 }
}

// Stream tracks and camera-facing quads together. Kind 0 is a world-space strip,
// 1/2 are soft smoke/spray, 3/4 are wind-swept rain/snow. No per-frame pool growth.
function createTrailFX(gl,world){
 const vs=`#version 300 es
 layout(location=0) in vec3 center;
 layout(location=1) in vec4 sprite;
 layout(location=2) in float span;
 uniform vec3 eye,dir;
 uniform vec2 scale;
 out vec4 stamp;
 void main(){
  vec3 q=center-eye,r=normalize(vec3(dir.z,0.,-dir.x));
  float z=dot(q,dir);
  vec2 p=vec2(dot(q,r),dot(q,cross(dir,r)));
  float kind=sprite.z;
  stamp=sprite;
  if(kind>.5){
   vec2 corner=sprite.xy;
   if(kind>2.5&&kind<3.5)corner.x=corner.x*.033-corner.y*.136;
   p+=corner*min(span,.237*max(z,0.)/scale.y);
   stamp.w*=smoothstep(.3,1.4,z);
  }
  gl_Position=vec4(p*scale,z*1.0001-.16,z);
 }`
 const fs=`#version 300 es
 precision highp float;
 in vec4 stamp;
 out vec4 color;
 void main(){
  vec2 p=stamp.xy;
  float kind=stamp.z,w=stamp.w;
  vec3 c;
  if(kind>4.5){
   float k=max(0.,1.-dot(p,p));
   c=kind>5.5?vec3(1.,.55,.09):mix(vec3(.015,.32,1.),vec3(.77,1.,1.),k*k);
   w*=k*k;
  }else if(kind<.5){
   c=vec3(.047,.051,.062);w*=1.-smoothstep(.65,1.,abs(p.x));
  }else if(kind>2.5&&kind<3.5){
   c=vec3(.78,.87,.98);w*=(1.-abs(p.x))*(1.-p.y*p.y);
  }else{
   float k=clamp(1.-dot(p,p),0.,1.);
   w*=k*k*(.87+.065*sin(9.*p.x+5.*p.y)+.065*cos(11.*p.y-4.*p.x))*smoothstep(-1.,-.23,p.y);
   c=kind<1.5?vec3(.79,.81,.83):kind<2.5?vec3(.63,.735,.84):vec3(.96,.98,1.);
  }
  color=vec4(c,w);
 }`
 const program=gl.createProgram()
 for(const [type,code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const shader=gl.createShader(type)
  gl.shaderSource(shader,code);gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 const eye=gl.getUniformLocation(program,'eye'),dir=gl.getUniformLocation(program,'dir'),scale=gl.getUniformLocation(program,'scale')
 const vao=gl.createVertexArray(),vbo=gl.createBuffer()
 const caps=[[24,180,0,44],[70,450,40,180],[140,1000,100,256],[200,1500,160,256]]
 const data=new Float32Array(2472*6*8),puffs=new Float32Array(360*8),drops=new Float32Array(1500*3)
 const strips=new Float32Array(2*256*8),corners=[-1,-1,1,-1,1,1,-1,-1,1,1,-1,1]
 const prev=gl.getParameter(gl.VERTEX_ARRAY_BINDING),buffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING)
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo)
 gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW)
 for(let i=0;i<3;i++){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===0?3:i===1?4:1,gl.FLOAT,false,32,i===0?0:i===1?12:28)
 }
 gl.bindVertexArray(prev);gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
 let seed=59,count=0,drift=false,hold=0,smoke=0,spray=0,head=0,length=0,link=false,serial=0
 function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 for(let i=0;i<drops.length;i++)drops[i]=random()*20
 function vertex(x,y,z,u,v,k,a,size){
  data[count++]=x;data[count++]=y;data[count++]=z;data[count++]=u
  data[count++]=v;data[count++]=k;data[count++]=a;data[count++]=size
 }
 function quad(x,y,z,k,a,r){
  for(let j=0;j<12;j+=2)vertex(x,y,z,corners[j],corners[j+1],k,a,r)
 }
 function edge(i,s,t){
  const dx=s*strips[i+3],dz=s*strips[i+4]
  vertex(strips[i]+dx,strips[i+1]+s*strips[i+7],strips[i+2]+dz,s,0,0,.55*Math.min(1,(10-t+strips[i+5])*.4),0)
 }
 function mark(i,x,y,z,dx,dz,t){
  strips[i]=x;strips[i+1]=y;strips[i+2]=z;strips[i+3]=dx;strips[i+4]=dz
  strips[i+5]=t;strips[i+6]=+link;strips[i+7]=dx*gradient[0]+dz*gradient[1]
 }
 let ox=0,oy=0,oz=0
 function emit(offset,n,wanted,axle,sy,cy,wet){
  for(let i=offset*8;i<(offset+n)*8&&wanted>0;i+=8){
   if(puffs[i+4]>0)continue
   const s=serial++%2?1:-1,dx=s*axle[0]*cy+sy*axle[1],dz=cy*axle[1]-s*axle[0]*sy
   // Stratify births along the travelled wheel path even at low refresh rates.
   const phase=random()
   puffs[i]=X+dx+phase*(ox-X)+.15*(random()-.5);puffs[i+1]=Y+phase*(oy-Y)+gradient[0]*dx+gradient[1]*dz+.1+visual.wheelLift[s<0?2:3];puffs[i+2]=Z+dz+phase*(oz-Z)
   puffs[i+3]=0;puffs[i+4]=wet?.28+.32*random():.6+.8*random()
   const back=wet?3:1,side=s*(.4+random()*1.7)
   puffs[i+5]=side*cy-sy*back;puffs[i+6]=.43+random()*.7;puffs[i+7]=-side*sy-cy*back
   wanted--
  }
 }
 effects.pool=true
 const stats=effects.stats
 return (cam,sx,sy,state,rear)=>{
  const dt=state.dt,t=state.time,level=caps[visual.tier],down=effects.auto&&stretch<.83?2:1
  const m=level[0]/down|0,r=level[1]/down|0,b=level[2]/down|0
  count=0
  if(state.reset||!effects.particles){
   ox=X;oy=Y;oz=Z
   head=length=serial=hold=smoke=spray=0;link=drift=false;puffs.fill(0);seed=59
  }
  stats.jets=stats.sparks=stats.smoke=stats.spray=stats.rain=stats.snow=stats.segments=stats.triangles=stats.draws=0
  stats.drift=false
  if(!effects.particles)return 0
  const sn=sin(yaw),cs=cos(yaw),v=abs(speed),was=drift
  if(dt>0){
   if(slip>.22&&v>12){drift=true;hold=.15}
   else if((slip<.11||v<10)&&(hold-=dt)<=0)drift=false
  }
  stats.drift=drift
  if(!effects.tracks){length=0;link=false}
  if(drift&&effects.tracks&&dt>0){
   const last=((head+255)&255)*8
   if(!link||Math.hypot(X-rear[0]*cs+rear[1]*sn-strips[last],Z+rear[0]*sn+rear[1]*cs-strips[last+2])>.2){
    for(let wheel=0;wheel<2;wheel++){
     const s=wheel?1:-1,dx=s*rear[0]*cs+rear[1]*sn,dz=rear[1]*cs-s*rear[0]*sn
     mark((head+wheel*256)*8,X+dx,Y+dx*gradient[0]+dz*gradient[1]+visual.wheelLift[2+wheel]+.012,Z+dz,.117*cs,-.117*sn,t)
    }
    link=true;head=(head+1)&255;length=Math.min(length+1,256)
   }
  }else if(!drift)link=false
  for(let j=1;j<Math.min(length,level[3]);j++){
   const p=(head-j)&255,q=(p+255)&255
   if(t-strips[q*8+5]>=10)break
   if(!strips[p*8+6])continue
   for(let wheel=0;wheel<2;wheel++){
    const i=(p+wheel*256)*8,k=(q+wheel*256)*8
    edge(i,-1,t);edge(i,1,t);edge(k,1,t);edge(i,-1,t);edge(k,1,t);edge(k,-1,t)
    stats.segments++
   }
  }
  if(dt>0){
   if(drift&&effects.smoke){
    smoke+=(!was?10:0)+dt*Math.min(144,24+v*slip*3.1)
    emit(0,m,Math.floor(smoke),rear,sn,cs,false);smoke%=1
   }
   if(b&&effects.spray&&state.wet>.3&&v>12){
    spray+=dt*Math.min(180,(v-12)*5)*state.wet
    emit(200,b,Math.floor(spray),rear,sn,cs,true);spray%=1
   }
  }
  ox=X;oy=Y;oz=Z
  for(let i=0;i<2880;i+=8){
   const life=puffs[i+4]
   if(!life)continue
   const mist=i>=1600,age=(puffs[i+3]+=dt),f=age/life
   if(f>=1||(mist?i>=1600+8*b||!effects.spray:i>=8*m||!effects.smoke)){puffs[i+4]=0;continue}
   const radius=mist?.13+.56*f:.2+.8*Math.sqrt(f)
   const opacity=(mist?.21:.28)*Math.min(1,(life-age)/Math.min(.4,life*.6))
   quad(puffs[i]+age*puffs[i+5],puffs[i+1]+age*puffs[i+6],puffs[i+2]+age*puffs[i+7],mist?2:1,opacity,radius)
   if(mist)stats.spray++;else stats.smoke++
  }
  const snow=effects.snow?state.snow:0,rain=effects.rain?state.rain:0
  for(let i=0;i<r;i++){
   const flake=i<r*snow
   if(!flake&&i>=r*(rain+snow))break
   const x=(drops[3*i]+state.rainTravel*(flake?.6:2.06))%20-10
   const y=10-(drops[3*i+1]+t*(flake?2.1:21))%20,z=drops[3*i+2]-10
   if(cam.eye[1]+y<Y-.1||x*cam.dir[0]+z*cam.dir[2]<.15)continue
   quad(cam.eye[0]+x,cam.eye[1]+y,cam.eye[2]+z,flake?4:3,flake?.88:.53,flake?.045:.192)
   if(flake)stats.snow++;else stats.rain++
  }
  // Read the pre-existing impact lifetimes. Do not consume a second stream of game RNG.
  if(effects.jets&&view!==1){
   const car=garage.current,ports=car.exhausts,limit=visual.tier===0?8:visual.tier===1?32:96
   if(force>.05){
    const steps=visual.tier===0?1:visual.tier===1?3:6
    for(let j=0;j<ports.length;j++){
     const x=ports[j],back=car.goals?.21-car.tail:2.22
     const h=car.goals?car.exhaustY+(car.id==='apollo'&&x===0?.17:0):car.id==='p1'?.72:car.id==='svj'?.52:.33
     for(let i=0;i<steps&&stats.jets<limit;i++){
      const f=i/steps,l=back+.055+f*(.62+.06*sin(42.*t+j))*force
      const dx=x*cs-l*sn,dz=-x*sn-l*cs
      quad(X+dx,Y+h+dx*gradient[0]+dz*gradient[1]+f*.034,Z+dz,5,force*(1.-f*.72),.142-.068*f)
      stats.jets++
     }
    }
   }
   for(let i=0;i<fx.impacts.length&&stats.sparks+stats.jets<limit;i++){
    const p=fx.impacts[i]
    if(p.kind===2||p.t<=0)continue
    const age=p.max-p.t,x=(p.vx<0?-1:1)*.95+p.vx*age*.012,z=-1.25-age*(4.+v*.42)
    const dx=x*cs+z*sn,dz=-x*sn+z*cs
    quad(X+dx,Y+.12+dx*gradient[0]+dz*gradient[1]+Math.max(0.,-p.y*.012),Z+dz,6,p.t/p.max,.062)
    stats.sparks++
   }
  }
  if(!count)return 0
  const old=gl.getParameter(gl.VERTEX_ARRAY_BINDING),binding=gl.getParameter(gl.ARRAY_BUFFER_BINDING)
  gl.useProgram(program);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo)
  gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,count)
  gl.uniform3fv(eye,cam.eye);gl.uniform3fv(dir,cam.dir);gl.uniform2f(scale,sx,sy)
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false)
  gl.drawArrays(gl.TRIANGLES,0,count/8)
  gl.depthMask(true);gl.disable(gl.BLEND)
  gl.bindBuffer(gl.ARRAY_BUFFER,binding);gl.bindVertexArray(old);gl.useProgram(world)
  stats.draws=1;stats.triangles=count/24
  return 1
 }
}
