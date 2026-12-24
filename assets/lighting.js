// +Y up, +Z forward. The two passes share a texel-snapped projection along the sun.
const lightingGLSL=`
uniform highp int visualTier;
uniform vec3 sunRay;
uniform vec2 snap;
uniform float shadowSize,shadeOn;
vec3 projectSun(vec3 d){
 return vec3((d.xz-d.y*sunRay.xz/sunRay.y+snap)/shadowSize,.5-d.y/64.);
}
`
const sunGLSL=lightingGLSL+`
float visibility(vec3 d,vec3 n){
 if(shadeOn<.5)return 1.;
 vec3 pr=projectSun(d);
 vec2 st=pr.xy+.5;
 float fade=1.-smoothstep(.39,.49,max(abs(pr.x),abs(pr.y)));
 if(fade<=0.)return 1.;
 // Reconstruct the receiver plane at each texel centre, especially important on doors.
 vec2 dims=vec2(textureSize(sunmap,0)),centre=floor(st*dims)+.5;
 float nl=dot(n,sunRay/sunRay.y);
 vec2 slope=n.xz*shadowSize/(64.*max(.12,nl));
 float z=pr.z-.00016-.00019/(.28+max(nl,0.));
 if(visualTier<2)return mix(1.,step(z,texture(sunmap,st).r),fade);
 float s=0.,total=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 hit=centre+vec2(i,j),delta=hit-st*dims;
  float a=texture(sunmap,hit/dims).r;
  vec2 tent=max(vec2(0.),1.5-abs(delta));
  float w=tent.x*tent.y;
  s+=w*smoothstep(-.0002,.0002,a-z-dot(slope,delta/dims));total+=w;
 }
 return mix(1.,s/total,fade);
}
`
const visual={
 tier: navigator.maxTouchPoints>0?2:3,auto:true,cast:true,reflect:true,post:true,debug:0,
 get shadow(){return this.tier>0&&this.cast},
 set shadow(v){this.cast=v},
 get reflections(){return this.tier>0&&this.reflect},
 set reflections(v){this.reflect=v},
 wheelLift:new Float32Array(4),
 car:'',paint:null,finish:0,locked:false,sun:null,inspect:false,brake:false,reverse:false,
 tiers:['LOW','MEDIUM','HIGH','ULTRA'],shadowPx:[512,768,1024,1536],probePx:[32,64,96,128],
 maxWidth:[1080,1280,1600,1920],frame:0,calls:0,faces:0,ms:0,
 select(i,auto=false){
  this.auto=auto;this.tier=Math.max(0,Math.min(3,i))
  if(typeof resize==='function'&&rendererFn){resize();dirty=true}
 },
 configure(gl,prog,vs,fs){
  // These are static scene variants, never the vehicle or race programs.
  const variant=/const int kind=(\d+);uniform highp int passId;/.exec(fs)
  if(variant)[vs,fs]=scenery.specialise(gl,+variant[1],vs,fs)
  if(fs.includes('const int kind=0;')){
   const a=fs.indexOf('  float grain=(h(floor(g*91.'),b=fs.indexOf('  col+=vec3(.07,.77,1.45)',a)
   if(a<0||b<a||!vs.includes('c=tint;uv=tex;'))throw Error('Road shader layout changed')
   // The six non-indexed corners of a road band are p,q,r,p,r,s.
   vs=vs.replace('c=tint;uv=tex;',`c=tint;int corner=gl_VertexID%6;
    uv=vec2((corner==2||corner>=4)?5.6:-5.6,0.);`)
   fs=(fs.slice(0,a)+asphaltGLSL+fs.slice(b)).replace('uniform vec4 axles;', 'uniform vec4 axles,tyreLift; uniform float steer,roadWet;')
  }else if(fs.includes('const int kind=1;')){
   fs=fs.replace('float detail=texture(masonryTex,faceUV*.22).r;',`
    float detail=texture(masonryTex,faceUV*.22).r;
    if(visualTier>0&&distance(c,vec3(129,119,98)/255.)<.005){
     float stones=texture(asphaltTex,g*.47).r;
     col*=vec3(.92,.954,.99)*(.95+.47*(stones-.4))*(1.-.19*rain);
     detail=mix(detail,stones,.8);
    }`)
  }else if(fs.includes('const int kind=2;')){
   fs=fs.replace('vec4 leaf=foliage(uv);if(leaf.a<.4)discard;',`
    vec4 leaf=foliage(uv);
    vec2 dx=.29*dFdx(uv),dy=.29*dFdy(uv);
    float edge=clamp(fwidth(leaf.a),.07,.48);
    if(visualTier>=2&&d<39.&&uv.x<1.5){
     leaf=.25*(foliage(uv+dx+dy)+foliage(uv+dx-dy)+foliage(uv-dx+dy)+foliage(uv-dx-dy));
    }
    // Derivative coverage with a stable subpixel threshold on single-sample render targets.
    float cov=canopyFade*smoothstep(.415-edge*.61,.415+edge*.61,leaf.a);
    float rank=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))));
    if(cov<mix(.5,rank,visualTier>0?.68:0.))discard;`)
  }
  for(const [type,code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
   const shader=gl.createShader(type)
   gl.shaderSource(shader,code);gl.compileShader(shader);gl.attachShader(prog,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(prog)
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog)+' '+gl.getAttachedShaders(prog).map(s=>gl.getShaderInfoLog(s)).join(' '))
  const u={}
  for(let i=gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS)-1;i>=0;i--){
   let name=gl.getActiveUniform(prog,i).name.replace(/\[0\]$/,'')
   u[name]=gl.getUniformLocation(prog,name)
  }
  return {prog,u}
 },
 sunVector:new Float32Array(3),offset:new Float32Array(2),size:36,
 updateSun(res){
  const fwd=road(0),evening=region===1&&!nightRoad()
  const d=this.sun||(evening?[fwd[0]-.22*fwd[1],.224,fwd[1]+.22*fwd[0]]:[-.55,1,1.22])
  this.sunVector.set(d)
  const step=this.size/res
  for(let i=0;i<2;i++){
   const c=(i?Z:X)-Y*d[i*2]/d[1]
   this.offset[i]=c-Math.round(c/step)*step
  }
 },
 uniforms(gl,u){
  if(u.visualTier)gl.uniform1i(u.visualTier,this.tier)
  if(u.sceneOptions)scenery.bind(gl,u)
  if(u.tyreLift)gl.uniform4fv(u.tyreLift,this.wheelLift)
  gl.uniform3fv(u.sunRay,this.sunVector);gl.uniform2fv(u.snap,this.offset)
  gl.uniform1f(u.shadowSize,this.size);gl.uniform1f(u.shadeOn,+this.shadow)
 }
}

// uv.x is the signed distance across a road band, independent of the vehicle heading.
const asphaltGLSL=`
  vec2 dp=g-car.xz;
  vec2 local=vec2(dot(dp,vec2(rot.y,-rot.x)),dot(dp,rot));
  float detailFade=1.-smoothstep(6.,39.,d);
  float line=step(.61,c.r);
  vec2 roadUV=g*.196;
  vec3 aggregate=texture(asphaltTex,roadUV).rgb;
  float rough=texture(roughTex,roadUV).r;
  float dust=0.,wear=0.;
  vec2 slope=vec2(0.);
  if(visualTier>0){
   float repair=texture(roughTex,g*.046).r;
   float variation=.52*noise(g*.72)+.48*noise(g*2.07);
   rough=clamp(.52+3.6*(mix(rough,repair,.33)-.67)+.56*(variation-.5),.08,.97);
   float edge=abs(uv.x)+.15*(rough-.48);
   dust=smoothstep(4.97,5.62,edge)*(1.-line);
   wear=(1.-smoothstep(.09,.55,abs(abs(edge-2.49)-.83)))*(1.-line);
   if(visualTier>=2){
    vec2 small=mat2(.86,.51,-.51,.86)*roadUV*3.78;
    aggregate=mix(aggregate,texture(asphaltTex,small).rgb,.44*detailFade);
    slope=(texture(normalTex,roadUV).rg*2.-1.)*detailFade;
    if(visualTier==3)slope+=.36*(texture(normalTex,small).rg*2.-1.)*detailFade;
   }
  }
  float water=clamp(.82*roadWet+.065*night,0.,1.);
  float wet=water*mix(.47,1.,smoothstep(.19,.77,1.-rough+wear*.065));
  vec3 N=normalize(n+vec3(slope.x,0.,slope.y)*mix(.255,.08,wet));
  r=reflect(-v,N);
  vec3 asphalt=vec3(.83)+(.55+1.72*detailFade)*(aggregate-.27);
  asphalt*=1.-.066*wear-.17*wet+.29*(rough-.5);
  asphalt=mix(asphalt,vec3(1.13,1.04,.88)*(.73+aggregate*.61),dust);
  col*=mix(asphalt,vec3(1.01)+.16*(aggregate-.43)-.08*wet,line);
  vec3 skyFill=mix(vec3(.48,.56,.68),vec3(.53,.49,.52),scene.z);
  col*=mix(vec3(1.),skyFill,shad);
  float sunlight=lit*(1.-shad)*(1.-night)*(1.-scene.w)*(1.-rain*.74);
  if(visualTier>0){
   float micro=clamp(.535+.31*rough-.08*wear-.35*wet,.24,.89);
   float glint=D_GGX(micro,max(0.,dot(N,normalize(v+sun))));
   col+=vec3(1.,.93,.81)*sunlight*min(.087,glint*.018)*(1.-.6*line);
   col=mix(col,env(r,4.85-wet*2.65),(.013+.14*wet)*(.18+.82*f)*(1.-line*.61));
   float strength=useMirror*smoothstep(.22,.39,roadWet+.39*night)*wet*(.27+.29*f)*(1.-.7*line)*(1.-smoothstep(18.,38.,d));
   if(strength>.001){
    vec2 screen=gl_FragCoord.xy/res+slope*.014;
    vec2 blur=vec2(.001,.006+.016*rough);
    vec3 reflected=texture(mirror,clamp(screen,.001,.999)).rgb;
    if(visualTier>=2)reflected=.46*reflected+.27*(texture(mirror,clamp(screen+blur,.001,.999)).rgb+
      texture(mirror,clamp(screen-blur,.001,.999)).rgb);
    col=mix(col,reflected,min(.39,strength));
   }
  }
  if(abs(local.x)<2.4&&abs(local.y)<5.){
   // Measure clearance perpendicular to the current grade, including the per-wheel residual.
   float height=sd.y-dot(sd.xz,grade);
   float front=step(.5*(axles.y+axles.w),local.y);
   vec2 hub=mix(axles.zw,axles.xy,front);
   vec2 q=local-vec2(sign(local.x)*hub.x,hub.y);
   vec2 pair=mix(tyreLift.zw,tyreLift.xy,front);
   float gap=abs(height-mix(pair.x,pair.y,step(0.,local.x)));
   float angle=steer*front;
   q=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*q;
   vec2 soft=q/vec2(.181,.265);
   float contact=.56*exp(-dot(soft,soft)*1.45);
   if(visualTier>0)contact+=.085*(1.-smoothstep(.067,.169,length(q*vec2(.82,1.35))));
   contact*=1.-smoothstep(.024,.127,gap);
   vec2 delta=max(abs(local-vec2(0.,.5*(axles.y+axles.w)))-vec2(.46,.55*(axles.y-axles.w)),0.);
   float body=(1.-smoothstep(.14,.64,length(delta/vec2(.92,1.02))))*(1.-smoothstep(.06,.38,abs(height)));
   float ambient=.31-.055*max(scene.w,night)-.035*rain;
   float density=mix(1.,.64,shadeOn);
   float shade=1.-(1.-body*ambient*density)*(1.-contact*density);
   col=mix(col,min(col,vec3(.037,.047,.064)),shade);
   float spill=exp(-abs(abs(local.x)-.67)*5.3-abs(local.y-axles.w+1.32)*1.32);
   col+=vec3(.87,.038,.01)*spill*(.057+brake*.48)*(wet+.056*night);
  }
  col*=1.-.68*max(underCar(g,trafficA),underCar(g,trafficB));
`

// World units are metres. The road mirror and vehicle cubes have independent lifetimes.
const scenery=(()=>{
 const config={
  reflectionWidth:[0,0,640,1024],aniso:[1,2,4,8],
  wave:.76,wind:.65,haze:1,waterSpeed:1
 }
 const contexts=new WeakMap(),shore=new Float32Array(18)
 function state(gl){
  if(!contexts.has(gl))contexts.set(gl,{tier:-1})
  return contexts.get(gl)
 }
 function filters(gl){
  const s=state(gl)
  if(s.tier===visual.tier)return
  const af=gl.getExtension('EXT_texture_filter_anisotropic')
  const active=gl.getParameter(gl.ACTIVE_TEXTURE),target=gl.TEXTURE_2D
  const maxAF=af?Math.min(config.aniso[visual.tier],gl.getParameter(af.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):1
  for(const unit of [0,1,4,7,9,14]){
   gl.activeTexture(gl.TEXTURE0+unit)
   gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
   gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
   if(af)gl.texParameterf(target,af.TEXTURE_MAX_ANISOTROPY_EXT,unit===14||unit===0||unit===9?maxAF:1)
  }
  gl.activeTexture(active);s.tier=visual.tier
 }
 function bind(gl,u){
  filters(gl)
  gl.uniform4f(u.sceneOptions,config.wave,config.wind,config.haze,config.waterSpeed)
  if(u.snowLine)gl.uniform1f(u.snowLine,habitat.snow[MAP.id])
 }
 function specialise(gl,kind,vs,fs){
  if(kind===0){
   // WebGL context restore reuses the JS context object but invalidates every resource.
   contexts.delete(gl)
   return [vs,fs]
  }
  const header='uniform vec4 sceneOptions;\n'
  vs=vs.replace('void main(){',header+'void main(){')
  fs=fs.replace('vec3 env(vec3 r,float blur){',header+'vec3 env(vec3 r,float blur){')
  if(kind===1||kind===2){
   vs=vs.replace('vec3 q=p-eye;', 'vec3 q=p-eye; if(passId==4)q.y=-p.y-eye.y;')
   fs=fs.replace('vec3 v=normalize(eye-p),n=',`
    if(passId==4&&p.y<.012)discard;
    vec3 reflectedEye=passId==4?vec3(eye.x,-eye.y,eye.z):eye;
    vec3 v=normalize(reflectedEye-p),n=`)
   fs=fs.replace('color=vec4(col,1.);',`
    float coverage=passId==4?1.-smoothstep(53.,98.,d):1.;
    color=vec4(col*coverage,coverage);`)
  }
  if(kind===1){
   fs=fs.replace('void main(){','uniform float snowLine; void main(){')
    .replace('if(dot(n,v)<0.)n=-n;',`
     bool slopeSurface=district.x<0.&&uv.x>10.;
     if(slopeSurface)n=normalize(vec3((uv.x>30.?40.:20.)-uv.x,1.,-uv.y));
     else if(dot(n,v)<0.)n=-n;`)
    .replace('col*=mix(vec3(1.),vec3(.4,.48,.62),shad);',hillside+'\n  col*=mix(vec3(1.),vec3(.4,.48,.62),shad);')
  }
  if(kind===2){
   vs=vs.replace('void main(){','out float canopyFade; void main(){')
    .replace('vec3 q=p-eye;',forestWind+' vec3 q=p-eye;')
   const old='col=leaf.rgb*c*(.66+.52*canopy+.09*noise(p.xy*.68)+.24*backlight);'
   if(!fs.includes(old)||!fs.includes('vec4 leaf=foliage(uv);if(leaf.a<.4)discard;'))throw Error('Grove shader layout changed')
   fs=fs.replace('void main(){','in float canopyFade; void main(){').replace(old,forestLight)
  }
  // The same view direction is used on both sides of the water line.
  fs=fs.replace('return mix(col,vec3(.31,.56,.85),smoothstep(.432,.754,y));',ridges)
   .replace('return mix(viewColor*.45+vec3(.03,.19,.22),viewColor,shore);',
    'return mix(mix(viewColor*.45+vec3(.03,.19,.22),viewColor,shore),vec3(.43,.64,.86),smoothstep(mix(.213,.145,1.-mask),mix(.268,.19,1.-mask),y));')
  fs=fs.replace('return mix(city,vec3(.55,.62,.71),haze*(1.-showLight.y));',skyline)
  if(kind===1){
   const first=fs.indexOf('  if(kind==1&&uv.x<0.){')
   const last=fs.indexOf('  if(kind==1&&c.r>1.5)',first)
   if(first<0||last<first)throw Error('City shader layout changed')
   fs=(fs.slice(0,first)+fs.slice(last))
    .replace(' if(alley>0.){',facade+'\n if(alley>0.){')
    .replace('col=(c-vec3(2.,0.,0.))*1.32;', 'col=(c-vec3(2.,0.,0.))*mix(.66,1.08,max(night,district.w));')
  }
  if(kind===3){
   const first=fs.indexOf(' if(kind==3){'),last=fs.indexOf(' if(kind>=4&&kind<=8){',first)
   if(first<0||last<first)throw Error('Water shader layout changed')
   fs=(fs.slice(0,first)+lakeShader+fs.slice(last))
    .replace('void main(){','uniform sampler2D lakeMap; uniform vec2 coast[9]; uniform float lakeWidth; void main(){')
    .replace('if(kind==3)col=mix(col,vec3(.16,.54,.61),.29*smoothstep(90.,490.,d));','if(kind==3)col=mix(col,vec3(.47,.59,.66)*mix(1.,.22,night),.29*smoothstep(130.,640.,d));')
  }
  return [vs,fs]
 }
 function allocate(gl,s,w,h){
  if(s.w===w&&s.h===h)return
  if(s.tex){gl.deleteTexture(s.tex);gl.deleteFramebuffer(s.fb);gl.deleteRenderbuffer(s.depth)}
  const tex=gl.TEXTURE_2D,fb=gl.FRAMEBUFFER,rb=gl.RENDERBUFFER
  s.tex=gl.createTexture();gl.bindTexture(tex,s.tex)
  gl.texStorage2D(tex,1+Math.floor(Math.log2(Math.max(w,h))),gl.RGBA8,w,h)
  gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(tex,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(tex,k,gl.CLAMP_TO_EDGE)
  s.fb=gl.createFramebuffer();s.depth=gl.createRenderbuffer()
  gl.bindFramebuffer(fb,s.fb);gl.bindRenderbuffer(rb,s.depth)
  gl.renderbufferStorage(rb,gl.DEPTH_COMPONENT16,w,h)
  gl.framebufferTexture2D(fb,gl.COLOR_ATTACHMENT0,tex,s.tex,0)
  gl.framebufferRenderbuffer(fb,gl.DEPTH_ATTACHMENT,rb,s.depth)
  // 显存不足/软件渲染时反射缓冲可能分配失败：降级为“无水面反射”，不要每帧抛错。
  if(gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE){
   if(typeof window!=='undefined')window.__reflectErr='framebuffer-incomplete'
   visual.reflect=false
   s.w=-1;s.h=-1
   gl.bindFramebuffer(fb,null)
   return
  }
  gl.bindFramebuffer(fb,null);s.w=w;s.h=h
 }
 function reflectLake(gl,variants,local,mid,cam){
  const s=state(gl),canvas=gl.canvas
  const w=visual.reflections?config.reflectionWidth[visual.tier]:0,h=w?Math.max(1,Math.min(2*w,Math.round(w*canvas.height/canvas.width))):1
  const water=w&&cam.eye[1]>0&&!inTunnel()&&(MAP.id==='jiuzhou'||MAP.id==='car1'&&![1,6].includes(sector(idx)))
  gl.activeTexture(gl.TEXTURE6);allocate(gl,s,w||1,h)
  // 反射缓冲不可用：本帧跳过反射绘制，下一帧 w 已变 0。
  if(s.w<0)return
  let calls=0,triangles=0
  if(water){
   gl.bindFramebuffer(gl.FRAMEBUFFER,s.fb);gl.viewport(0,0,w,h)
   gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
   for(const k of [1,2]){
    const {prog,u}=variants[k]
    gl.useProgram(prog);gl.uniform1i(u.passId,4);gl.uniform1i(u.kind,k)
    for(let j=mid-1;j<=mid+1;j++){
     const b=local[j][k];if(!b.count)continue
     gl.bindVertexArray(b.vao);gl.drawArrays(gl.TRIANGLES,0,b.count);visual.calls++
     calls++;triangles+=b.count/3
    }
   }
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height)
   gl.bindTexture(gl.TEXTURE_2D,s.tex);gl.generateMipmap(gl.TEXTURE_2D)
  }
  const {prog,u}=variants[3]
  gl.useProgram(prog);gl.bindTexture(gl.TEXTURE_2D,s.tex);gl.uniform1i(u.lakeMap,6)
  gl.uniform1f(u.lakeWidth,water?w:0)
  for(let k=0;k<9;k++){
   const i=idx+(k-4)*(SAMPLE_M===2?5:3),p=at(i),a=road(i)
   const bank=MAP.id==='jiuzhou'?7:6.4+6.6*clamp(p[1]/Math.max(.01,2+p[1]),0,1)
   shore[k*2]=p[0]-a[1]*bank;shore[k*2+1]=p[2]+a[0]*bank
  }
  gl.uniform2fv(u.coast,shore)
  visual.lake={width:s.w,height:s.h,calls,triangles}
 }
 const skyline=`
  float urban=(shanghai+guangzhou)*(1.-district.w)*(1.-showLight.y);
  if(urban>.001){
   float skyMix=smoothstep(.13,.33,abs(y));
   vec3 clear=mix(vec3(.78,.84,.9),vec3(.17,.43,.74),smoothstep(.055,.76,abs(y)));
   vec3 day=mix(vec3(.32,.41,.54)+city*.35,clear,.21+.79*skyMix);
   vec3 dark=mix(city,vec3(.018,.039,.115),smoothstep(.21,.38,abs(y)));
   city=mix(city,mix(day,dark,night),urban);
  }
  return mix(city,vec3(.55,.62,.71),haze*(1.-showLight.y));`
 const facade=`
 if(kind==1&&uv.x<0.){
  vec2 st=vec2(mod(-uv.x,100.)-1.,uv.y);
  vec2 tile=st*vec2(.57,1./3.25);
  vec2 q=fract(tile),edge=min(q,1.-q),footprint=fwidth(tile);
  float lod=1.-smoothstep(.21,.82,max(footprint.x,footprint.y));
  vec2 aa=clamp(footprint*.61,.009,.29);
  vec2 beam=vec2(.048,.119);
  vec2 opening=smoothstep(beam-aa,beam+aa,edge);
  float glassArea=mix(.61,opening.x*opening.y,lod);
  float building=floor(-uv.x/100.);
  vec2 cell=floor(tile)+vec2(building,17.*building);
  float light=h(cell),temperature=h(cell+vec2(17.,4.));
  float style=h(vec2(building,43.));
  float evening=max(night,max(scene.z,float(province==1.)));
  float on=smoothstep(.56,.75,light+.09*h(vec2(cell.y,8.)));
  vec3 cement=mix(vec3(.37,.32,.28),vec3(.31,.38,.46),style);
  vec3 wall=cement*(.69+.55*lit)*mix(1.,.36,evening);
  vec3 glass=mix(vec3(.13,.27,.36),vec3(.29,.42,.54),style);
  glass*=mix(.84+.35*f,.19,evening);
  if(visualTier>0&&d<162.){
   glass+=env(r,2.2)*(.16+.26*f)*(1.-smoothstep(86.,162.,d));
   float reveal=smoothstep(.05,.19,q.x)*smoothstep(.11,.32,1.-q.y);
   glass*=mix(1.,.61+.42*reveal,lod);
   wall*=.89+.20*texture(masonryTex,st*.4).r;
  }
  float blinds=1.;
  if(visualTier>=2){
   blinds-=.36*step(temperature*.82+.19,q.y)*(1.-smoothstep(34.,63.,d));
   blinds*=1.+.078*cos(32.*q.y)*(1.-smoothstep(22.,57.,d));
   wall+=vec3(.15,.16,.17)*(1.-smoothstep(.018,.067,edge.y))*lod;
  }
  vec3 lamp=temperature>.81?vec3(.59,.77,.98):mix(vec3(.94,.52,.19),vec3(1.,.81,.57),temperature);
  glass+=lamp*(visualTier==0?.67:.85)*blinds*mix(.37,on,lod)*(.046+.83*evening);
  vec3 buildingColor=mix(wall,glass,glassArea);
  col=mix(buildingColor,env(-v,1.9),smoothstep(84.,291.,d));
 }else if(kind==1&&uv.x==0.&&c.r<1.&&d<98.&&visualTier>0){
  float near=1.-smoothstep(37.,98.,d);
  float metal=1.-smoothstep(.04,.20,abs(c.b-c.r));
  float glint=pow(max(0.,dot(normalize(v+sun),n)),24.);
  col+=near*(.12*f+.19*glint)*metal*mix(vec3(.77,.85,.99),vec3(.29,.42,.62),night);
  if(distance(c,vec3(74,55,40)/255.)<.004)col*=.73+.54*noise(vec2(dot(g,vec2(26.,21.)),p.y*2.6));
  if(abs(c.r-1.)<.006&&c.g>.6)col+=vec3(.11,.087,.042)*night;
 }`
 const forestWind=`
    float range=length(p-eye);
    float endRange=visualTier==3?58.:42.;
    float height=uv.x>1.5?uv.y:fract(uv.y*2.);
    float cornerU=min(fract(uv.x*2.),1.-fract(uv.x*2.));
    canopyFade=uv.x<1.5&&cornerU>.028?1.-smoothstep(.57*endRange,endRange,range):1.;
    if(visualTier>0){
     float gust=sin(dot(p.xz,vec2(.069,.082))+time*1.18)+.37*cos(time*1.83+p.z*.11);
     p.xz+=vec2(.115,.071)*sceneOptions.y*gust*height*height*(1.-smoothstep(18.,visualTier==1?29.:endRange,range));
    }`
 const forestLight=`
  float hgt=uv.x>1.5?uv.y:canopy;
  float facet=(uv.x>1.5?uv.x-2.:fract(uv.x*2.))*2.-1.;
  vec3 radial=normalize(vec3(v.x,.01,v.z));
  vec3 normal=normalize(radial*(1.06-abs(facet))+
    vec3(-radial.z,hgt-.27,radial.x)*facet+vec3(0.,.85*hgt,0.));
  float faceLight=max(0.,dot(normal,sun));
  float evening=max(scene.z,float(province==1.));
  float seed=fract(c.r*17.);
  vec3 pigments=mix(vec3(.96,1.08,1.01),vec3(1.11,.93,.82),seed);
  vec3 base=leaf.rgb*c*pigments;
  vec3 ambient=vec3(.61,.68,.77)*(.77+.62*hgt);
  vec3 beam=mix(vec3(.53,.47,.34),vec3(.84,.39,.14),evening);
  col=base*(ambient+beam*(faceLight+.65*backlight)+.065*noise(p.xy*.56));
  col+=beam*(.042+.13*evening)*backlight*abs(facet);
  col*=.76+.24*smoothstep(.015,.29,hgt);`
 const ridges=`
  float duskFactor=max(scene.z,float(province==1.));
  vec3 zenith=mix(vec3(.23,.48,.79),vec3(.37,.32,.52),duskFactor);
  vec3 haze=mix(vec3(.65,.76,.88),vec3(.97,.64,.43),duskFactor);
  float rim=smoothstep(.24,.365,y);
  vec3 upper=mix(haze,zenith,smoothstep(.24,.54,y));
  // Suppress stretched last-row samples and layer silhouettes below the photographic ridgeline.
  col=mix(col,upper,rim);
  if(y<.205&&night<.5&&duskFactor<.99){
   vec2 bearing=normalize(r.xz+vec2(.00001));
   float profile=.105+.052*sin(dot(bearing,vec2(7.,13.)))+.016*(noise(bearing*43.)-.5);
   float mist=1.-smoothstep(.01,.19,y);
   col=mix(col,haze,sceneOptions.z*(.12+.14*mist)*(1.-smoothstep(.15,.205,y)));
   int layers=visualTier>0?2:1;
   for(int k=0;k<2;k++){
    if(k>=layers)break;
    float a=float(k),m=1.-a*.48;
    float shape=noise(bearing*vec2(7.4,5.7)+a*12.);
    float crest=m*(.55*profile+.044*shape+.006*noise(bearing*134.));
    float mask=1.-smoothstep(crest-.002,crest+.003,y);
    vec3 tint=mix(vec3(.29,.39,.46),vec3(.15,.265,.25),a);
    float front=.35+.65*smoothstep(-.75,.76,dot(bearing,sunRay.xz));
    vec3 foothill=mix(tint*front,col,.38+.22*shape);
    col=mix(col,foothill,mask*(.58+.26*a)*(1.-duskFactor));
   }
  }
  return col;`
 const hillside=`
  if(slopeSurface){
   vec3 weights=pow(abs(n),vec3(4.));
   weights/=dot(weights,vec3(1.));
   vec2 face=abs(n.x)>abs(n.z)?p.zy:p.xy;
   float grit=texture(masonryTex,face*.19).r;
   float earth=texture(asphaltTex,g*.13).r;
   float rough=0.;
   if(visualTier>=2){
    grit=dot(weights,vec3(texture(masonryTex,p.zy*.18).r,texture(masonryTex,g*.18).r,texture(masonryTex,p.xy*.18).r));
    vec2 bump=texture(normalTex,mix(face,g,weights.y)*.39).xy*2.-1.;
    rough=dot(bump,vec2(.51,.38))*(1.-smoothstep(10.,49.,d));
   }
   float broken=noise(g*.25)*.61+noise(p.xy*.88)*.24+.15*noise(g*.049);
   float soil=1.-smoothstep(.57,.94,n.y+.18*(broken-.52));
   float ridge=p.y+13.*(broken-.5)+4.*(noise(g*.033)-.5);
   float line=snowLine-13.*scene.y;
   float summit=smoothstep(line-14.,line,ridge);
   float snow=smoothstep(line-4.,line+4.,ridge-9.*soil);
   snow=max(snow,max(scene.y,float(biome==2.||province==3.))*(1.-.8*soil));
   float duskLight=max(scene.z,float(province==1.));
   vec3 field=mix(vec3(.22,.28,.117),vec3(.49,.368,.145),broken);
   if(biome==1.)field*=vec3(.79,1.14,.78);
   vec3 rock=mix(vec3(.19,.184,.19),vec3(.49,.43,.35),broken);
   float bands=sin(4.3*p.y+dot(g,vec2(.4,.31))+broken*4.);
   rock*=.94+.69*(grit-.49)+.069*bands*(1.-smoothstep(33.,99.,d));
   vec3 ground=mix(field*(.84+.62*earth),rock,max(soil,summit));
   if(uv.x>30.)ground=mix(vec3(.19,.2,.17),rock*1.15,smoothstep(-.1,.7,p.y+broken*.22));
   vec3 diffuse=mix(ground,vec3(.88,.93,.98),snow);
   vec3 skyFill=mix(vec3(.49,.63,.78),vec3(.39,.46,.65),duskLight);
   vec3 key=mix(vec3(.61,.54,.40),vec3(.91,.5,.19),duskLight);
   col=diffuse*(skyFill*(.61+.37*n.y)+key*max(0.,lit+rough));
   col*=.79+.23*noise(g*.067)+.23*noise(g*.84);
   col*=mix(1.,.79,smoothstep(.22,.77,noise(g*.18))*(1.-soil)*(1.-snow));
  }`
 const lakeShader=`
 if(kind==3){
  if(district.w>.99)discard;
  vec2 coord=g*mat2(.93,.36,-.36,.93);
  float travel=time*sceneOptions.w;
  float coarse=noise(coord*vec2(.34,.92)+vec2(.1,-.19)*travel)-.5;
  float fine=noise(coord*vec2(1.62,5.32)+vec2(-.26,.43)*travel)-.5;
  float footprint=max(length(dFdx(g)),length(dFdy(g)));
  float wave=coarse*(1.-smoothstep(.42,2.,footprint))+.48*fine*(1.-smoothstep(.065,.49,footprint));
  if(visualTier>=2)wave+=.24*(noise(coord*vec2(3.3,14.7)-.55*travel)-.5)*(1.-smoothstep(.027,.16,footprint));
  float nearBank=50.;
  if(d<75.)for(int i=0;i<8;i++){
   vec2 x=g-coast[i],a=coast[i+1]-coast[i];
   nearBank=min(nearBank,length(x-a*clamp(dot(x,a)/max(.001,dot(a,a)),0.,1.)));
  }
  float shallow=1.-smoothstep(.16,9.,nearBank+wave*.74);
  vec2 ripple=vec2(wave*.91,coarse*.61+wave)*sceneOptions.x;
  vec3 N=normalize(vec3(ripple.x*.046,1.,ripple.y*.034));
  vec3 ray=reflect(-v,N);
  float lod=clamp(.48+.52*log2(1.+d*.08)+.45*abs(wave)+float(3-visualTier)*.29,.45,4.8);
  vec3 image=env(ray,lod);
  if(lakeWidth>0.){
   vec2 st=gl_FragCoord.xy/res+ripple*vec2(.008,.015);
   vec4 nearby=textureLod(lakeMap,st,clamp(lod-1.12,0.,3.));
   image=nearby.rgb+image*(1.-nearby.a);
  }
  float fresnel=.027+.973*pow(1.-clamp(dot(N,v),0.,1.),4.6);
  float sunsetLight=max(scene.z,float(province==1.));
  vec3 deep=mix(vec3(.033,.205,.25),vec3(.074,.15,.19),sunsetLight);
  vec3 shoal=mix(vec3(.16,.51,.49),vec3(.22,.29,.27),sunsetLight);
  vec3 bed=mix(deep,shoal,.76*shallow+.19*(1.-smoothstep(3.,45.,d)));
  float breakline=1.-smoothstep(.02,.23,abs(nearBank-.26-wave*.42));
  col=mix(bed,image,.12+.61*fresnel)+.037*wave+.082*breakline;
  float glint=pow(max(0.,dot(ray,sun)),165.)*(.46+wave*.5)*sunsetLight*(1.-night);
  col+=vec3(1.,.79,.52)*glint;
 }
 `
 return {config,bind,specialise,reflectLake}
})()
