// Render the adjacent terrain chunks only. Never draw the car, its contact shadows or its mirror.
function sceneProbe(gl,vs,fs){
 const faceVS=vs.replace('vec3 r=normalize(vec3(dir.z,0.,-dir.x));',`
 vec3 d=p-eye;
 vec3 qf;
 if(face==0)qf=vec3(-d.z,-d.y,d.x);
 if(face==1)qf=vec3(d.z,-d.y,-d.x);
 if(face==2)qf=vec3(d.x,d.z,d.y);
 if(face==3)qf=vec3(d.x,-d.z,-d.y);
 if(face==4)qf=vec3(d.x,-d.y,d.z);
 if(face==5)qf=vec3(-d.x,-d.y,-d.z);
 gl_Position=vec4(qf.xy,qf.z*1.0001-.16,qf.z);
 return;
 vec3 r=normalize(vec3(dir.z,0.,-dir.x));`).replace('void main(){','uniform int face; void main(){')
 const sky=fs.slice(fs.indexOf(' if(kind==9){'),fs.indexOf(' vec3 sd=p-car;'))
 const body=fs.slice(0,fs.indexOf('void main(){'))+`
 vec3 toLinear(vec3 c){return pow(max(c,vec3(0.)),vec3(2.2));}
 void main(){
  vec3 v=normalize(eye-p);
 `+sky.replaceAll('color=vec4(skyCol,1)','color=vec4(toLinear(skyCol)*1.85,1)').replace('color=vec4(skyCol*(1.-.32*rain),1.)','color=vec4(toLinear(skyCol*(1.-.32*rain))*1.7,1.)')+`
  vec3 albedo=c;
  if(kind==2){
   vec4 a=foliage(uv);if(a.a<.4)discard;
   albedo=a.rgb*c;
   float value=dot(albedo,vec3(.29,.57,.14));
   if(biome==1.&&uv.x>.5&&uv.y>.5)albedo=mix(albedo,vec3(1.,.65,.77)*value*1.68,smoothstep(.1,.38,fract(uv.y*2.)));
   if(biome==2.)albedo=mix(albedo,vec3(.71,.81,.9),smoothstep(.07,.36,value));
  }else{
   vec3 n=normalize(cross(dFdx(p),dFdy(p)));
   albedo*=.65+.4*abs(dot(n,normalize(sunRay)));
   if(kind==0)albedo*=.79;
  }
  if(c.r>1.5)albedo=c-vec3(2.,0.,0.);
  float lum=max(albedo.r,max(albedo.g,albedo.b));
  albedo*=mix(vec3(1.),vec3(.35,.47,.72),max(night,scene.w)*(1.-smoothstep(.6,.94,lum)));
  albedo*=mix(vec3(1.),vec3(.56,.64,.73),rain);
  color=vec4(toLinear(albedo)*1.24,1.);
 }`
 const {prog,u}=visual.configure(gl,gl.createProgram(),faceVS,body)
 const buffer=gl.createFramebuffer(),depth=gl.createRenderbuffer(),cube=gl.TEXTURE_CUBE_MAP,positive=gl.TEXTURE_CUBE_MAP_POSITIVE_X
 const fp=!!gl.getExtension('EXT_color_buffer_float')
 const state={size:0,mix:0,updates:0,hdr:fp},eye=new Float32Array(3)
 let a,b,nextFace=0,ready=false,place='',prevX=0,prevZ=0,frames=0,blending=false
 function create(){
  const tex=gl.createTexture()
  gl.bindTexture(cube,tex)
  gl.texStorage2D(cube,1+Math.floor(Math.log2(state.size)),fp?gl.RGBA16F:gl.RGBA8,state.size,state.size)
  gl.texParameteri(cube,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(cube,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(cube,param,gl.CLAMP_TO_EDGE)
  return tex
 }
 function swap(){const tmp=a;a=b;b=tmp;blending=false;state.mix=0}
 function update(local,t,setup){
  const mid=SAMPLE_M===4?2:3
  frames++
  const size=visual.tier===0?1:visual.probePx[visual.tier]
  gl.activeTexture(gl.TEXTURE11)
  if(size!==state.size){
   if(a){gl.deleteTexture(a);gl.deleteTexture(b)}
   state.size=size;a=create();b=create()
   gl.bindRenderbuffer(gl.RENDERBUFFER,depth)
   gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size)
   gl.bindFramebuffer(gl.FRAMEBUFFER,buffer)
   gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
   ready=false
  }
  if(visual.tier===0||!visual.reflections){
   ready=false;state.mix=0
   gl.bindFramebuffer(gl.FRAMEBUFFER,null)
   gl.activeTexture(gl.TEXTURE11);gl.bindTexture(cube,a)
   gl.activeTexture(gl.TEXTURE12);gl.bindTexture(cube,b)
   return state
  }
  const key=[chunkEpoch,region,weather,visual.sun].join('/')
  const moved=(X-prevX)**2+(Z-prevZ)**2
  const jump=!ready||key!==place||moved>6400
  if(jump){nextFace=0;state.mix=0;blending=false}
  if(blending){
   state.mix+=.25
   if(state.mix>=1)swap()
  }
  const delay=[5,3,2,1][visual.tier],gap=[10,6,3,1][visual.tier]
  if(jump||(!blending&&frames%delay===0&&(nextFace||moved>gap*gap||frames%120===0))){
   if(!nextFace){
    eye.set([X,Y+.91,Z]);prevX=X;prevZ=Z;place=key
   }
   gl.useProgram(prog);setup(u);gl.uniform3fv(u.eye,eye)
   gl.uniform1i(u.passId,3)
   gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);gl.viewport(0,0,size,size)
   gl.clearColor(.17,.24,.32,1)
   for(let count=jump?6:1;count>0;count--){
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,positive+nextFace,b,0)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.uniform1i(u.face,nextFace)
    for(let k of [0,1,2,9]){
     gl.uniform1i(u.kind,k)
     for(let j=k===9?0:mid-1;j<(k===9?1:mid+2);j++){
      const piece=k===9?local.sky:local[j][k]
      if(!piece.count)continue
      gl.bindVertexArray(piece.vao);gl.drawArrays(gl.TRIANGLES,0,piece.count);visual.calls++
     }
    }
    nextFace++;visual.faces++
   }
   if(nextFace===6){
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    gl.activeTexture(gl.TEXTURE11);gl.bindTexture(cube,b);gl.generateMipmap(cube)
    nextFace=0;ready=true;state.updates++
    if(jump)swap();else blending=true
   }
  }
  gl.activeTexture(gl.TEXTURE11);gl.bindTexture(cube,a)
  gl.activeTexture(gl.TEXTURE12);gl.bindTexture(cube,b)
  return state
 }
 return {update,state}
}
