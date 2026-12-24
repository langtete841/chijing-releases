// One WebGL2 context for everything on the road. The showroom stays lazy and independent.
const car3d=(()=>{
 let gl,world,main,depth,mesh,loading='',failed='',seq=0,active=false,assets,atlas,detail,lookup
 const cache=new Map(),lift=new Float32Array(4)
 let compiled=false,decal,lastDecal,lastError='',stage='not-attached',lastDrawFrame=-1,download=null
 function attach(context,program){
  gl=context;world=program;seq++;loading='';mesh=null;cache.clear();compiled=false;assets=null;failed="";lastError="";stage="attached";lastDrawFrame=-1;download=null
 }
 function texture(unit,target){
  gl.activeTexture(gl.TEXTURE0+unit)
  const tex=gl.createTexture()
  gl.bindTexture(target,tex)
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  return tex
 }
 async function fetchImage(src){
  const i=new Image();i.src=src
  try{await i.decode();return i}catch{return null}
 }
 async function initTextures(){
  const ctx=gl
  const [p,n,c,brdf,surface]=await Promise.all(['realism/textures/Material.002_baseColor.png','realism/textures/Material.002_normal.png','realism/textures/Material.008_baseColor.png','vehicle/brdf.png','vehicle/surface.png'].map(fetchImage))
  if(ctx!==gl||gl.isContextLost())return
  const cv=document.createElement('canvas'),g=cv.getContext('2d')
  cv.width=cv.height=1024
  const aniso=gl.getExtension('EXT_texture_filter_anisotropic')
  const a=gl.TEXTURE_2D_ARRAY
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
  atlas=texture(13,a)
  gl.texStorage3D(a,11,gl.RGBA8,1024,1024,4)
  if(aniso)gl.texParameterf(a,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(visual.tier===3?8:4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
  ;[p,n,c,null].forEach((im,i)=>{
   g.fillStyle=['#363636','#8080ff','#ffffff','#101822'][i];g.fillRect(0,0,1024,1024)
   if(im)g.drawImage(im,0,0,1024,1024)
   if(i===3){
    g.save();g.scale(1,-4.3);g.translate(0,-238)
    g.strokeStyle='#adb9c0';g.lineWidth=5;g.strokeRect(14,9,996,220)
    g.beginPath();g.moveTo(108,120);g.lineTo(207,54);g.lineTo(285,54);g.lineTo(186,120);g.lineTo(272,179);g.lineTo(202,179);g.closePath()
    g.fillStyle='#ff551a';g.fill();g.fillStyle='#f3f5fa';g.font='bold italic 122px sans-serif';g.fillText('CHIJING',304,161,594);g.restore()
   }
   gl.texSubImage3D(a,0,0,0,i,1024,1024,1,gl.RGBA,gl.UNSIGNED_BYTE,cv)
  })
  gl.generateMipmap(a)
  function image2D(im,unit,fallback){
   let t=texture(unit,gl.TEXTURE_2D)
   if(im)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im)
   else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(fallback))
   gl.generateMipmap(gl.TEXTURE_2D)
   if(aniso&&unit===15)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
   return t
  }
  decal=image2D(null,6,[0,0,0,0]);lastDecal=null
  lookup=image2D(brdf,5,[190,8,0,255]);detail=image2D(surface,15,[128,128,128,255])
  for(let param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]){
   gl.activeTexture(gl.TEXTURE5);gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE)
  }
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true)
 }
 function prepare(){
  if(compiled)return
  main=visual.configure(gl,gl.createProgram(),vehicleVS,vehicleFS)
  depth=visual.configure(gl,gl.createProgram(),vehicleVS,'#version 300 es\nprecision highp float;void main(){}')
  gl.useProgram(main.prog)
  for(let [key,k] of Object.entries({sunmap:3,probeA:11,probeB:12,atlas:13,mark:6,brdf:5,surface:15}))gl.uniform1i(main.u[key],k)
  gl.useProgram(world);compiled=true
 }
 function upload(data,id,tier){
  if(typeof vehicleData==="undefined"||!vehicleData[id])throw Error("缺少车模索引")
  const [magic,n,opaque,count]=new Uint32Array(data,0,4)
  if(magic!==0x31564a43||count*4+n*20+16!==data.byteLength||opaque>count)throw Error('车模文件不完整')
  const vao=gl.createVertexArray(),v=gl.createBuffer(),i=gl.createBuffer()
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,v)
  gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(data,16,n*20),gl.STATIC_DRAW)
  for(let k=0;k<4;k++){
   gl.enableVertexAttribArray(k);gl.vertexAttribPointer(k,k<2?3:2,gl.SHORT,k===1,20,[0,6,12,16][k])
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,i)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(data,16+n*20,count),gl.STATIC_DRAW)
  gl.bindVertexArray(null)
  const axles=vehicleData[id].axles
  return {id,tier,vao,v,i,opaque,count,axles,axes:new Float32Array(axles.flat()),bytes:data.byteLength,
   dispose(){gl.deleteBuffer(v);gl.deleteBuffer(i);gl.deleteVertexArray(vao);if(this.lines)gl.deleteBuffer(this.lines)}}
 }
 function activate(key,m){
  cache.delete(key);cache.set(key,m);mesh=m;failed='';lastError='';stage='ready';dirty=true
  while(cache.size>3){
   const [k,old]=cache.entries().next().value
   old.dispose();cache.delete(k)
  }
 }
 async function load(id,tier=visual.tier){
  if(!gl||gl.isContextLost()){stage=!gl?'not-attached':'context-lost';return false}
  const key=id+tier
  if(loading===key||failed===key)return false
  const ticket=++seq
  loading=key;stage='fetch/texture';lastError='';download=null
  try{
   if(!cache.has(key)){
    if(!assets)assets=initTextures().catch(e=>{if(ticket===seq)assets=null;throw Error('texture init: '+String(e.message||e))})
    const [data]=await Promise.all([fetch('vehicle/'+key+'.bin').then(async r=>{
     if(ticket===seq)download={key,http:r.status,type:r.headers.get('content-type'),bytes:0,expected:vehicleData[id]?.levels[tier]?.bytes??null}
     if(!r.ok)throw Error('vehicle/'+key+'.bin HTTP '+r.status)
     const data=await r.arrayBuffer()
     if(ticket===seq&&download?.key===key)download.bytes=data.byteLength
     if(data.byteLength<16)throw Error('车模文件过短: '+data.byteLength+' B')
     return data
    }),assets])
    if(ticket!==seq)return false
    stage='shader-link';prepare()
    stage='mesh-upload';activate(key,upload(data,id,tier))
   }else activate(key,cache.get(key))
   return true
  }catch(e){
   if(ticket===seq){failed=key;lastError=stage+': '+String(e.message||e);stage='failed';console.warn('车辆已回退到内置模型',key,lastError);dirty=true}
   return false
  }finally{if(ticket===seq)loading=''}
 }
 function current(){return visual.car||garage.current.id}
 function isReady(){return active&&mesh&&mesh.id===current()}
 function begin(){
  visual.wheelLift.fill(0)
  if(!active||view===1)return false
  const id=current()
  if(!mesh||mesh.id!==id||mesh.tier!==visual.tier)load(id)
  if(!isReady())return false
  // Project each wheel onto the two neighbouring road sections. Only the rendered tyre moves.
  const sy=sin(yaw),cy=cos(yaw),st=sin(turn*.35),ct=cos(turn*.35)
  for(let i=0;i<4;i++){
   const [width,z,r]=mesh.axles[i>>1],x=i%2?width:-width
   const dx=x*cy+z*sy,dz=z*cy-x*sy
   let best=Infinity,offset=0
   for(let j=-2;j<2;j++){
    const p=at(idx+j),q=at(idx+j+1),a=q[0]-p[0],b=q[2]-p[2],u=X+dx-p[0],v=Z+dz-p[2]
    const t=clamp((a*u+b*v)/(a*a+b*b),0,1),d=(u-a*t)**2+(v-b*t)**2
    if(d<best){best=d;offset=p[1]+(q[1]-p[1])*t-Y-dx*gradient[0]-dz*gradient[1]}
   }
   lift[i]=clamp(offset,-.07,.07)-.004
   visual.wheelLift[i]=lift[i]
  }
  return true
 }
 function draw(pass,cam,widen,probe){
  const {prog,u}=pass===2?depth:main
  gl.useProgram(prog);gl.bindVertexArray(mesh.vao)
  visual.uniforms(gl,u)
  gl.uniform1i(u.pass,pass)
  gl.uniform3f(u.car,X,Y,Z);gl.uniform2f(u.rot,sin(yaw),cos(yaw));gl.uniform2fv(u.grade,gradient)
  gl.uniform4fv(u.axes,mesh.axes);gl.uniform4fv(u.lift,lift)
  gl.uniform2f(u.travel,spin*.374/mesh.axes[2],spin*.374/mesh.axes[6])
  gl.uniform1f(u.steer,turn*.35);gl.uniform1f(u.brakeRange,stretch>.82&&visual.tier>=2&&paintSettings.pistons!==false?12:0)
  if(pass!==2){
   gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,lookup)
   const cfg=paintSettings.byModel[mesh.id]||paintSettings
   gl.uniform4f(u.lacquerControl,+cfg.tone,cfg.reflection,cfg.weight,cfg.roof)
   gl.uniform1i(u.clearGlass,+cfg.glass)
   gl.uniform1i(u.hasAtlas,+(mesh.id==='f8'))
   const d=typeof spray==='undefined'?null:spray.get(mesh.id)
   gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,decal)
   gl.uniform1i(u.hasMark,+!!d)
   if(d){
    if(d.data!==lastDecal){
     gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,d.w,d.h,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(d.data.buffer))
     gl.generateMipmap(gl.TEXTURE_2D);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);lastDecal=d.data
    }
    gl.uniform4f(u.sticker,d.u,d.v,cos(d.r)/d.s,sin(d.r)/d.s)
    gl.uniform3f(u.dye,...(d.tint?d.tint.map(c=>c/255):[-1,0,0]))
   }
   gl.uniform3fv(u.eye,cam.eye);gl.uniform3fv(u.dir,cam.dir)
   gl.uniform2f(u.scale,cam.scale*widen*canvas.height/canvas.width,cam.scale*widen)
   gl.uniform3fv(u.colour,visual.paint||garage.paint.rgb)
   gl.uniform1i(u.finish,visual.finish||(!visual.paint&&garage.paint.id==='white'?1:0))
   gl.uniform1i(u.tier,visual.tier);gl.uniform1i(u.inspect,visual.debug)
   gl.uniform1f(u.reverse,+(speed<-.15||visual.reverse))
   gl.uniform1f(u.brake,+(visual.brake||!!keys.s&&speed>=-.15))
   gl.uniform1f(u.velocity,clamp(abs(speed)/27,0,1))
   gl.uniform1f(u.night,+nightRoad());gl.uniform1f(u.tunnel,air[3]);gl.uniform1f(u.rain,effects.state?.rain??air[4])
   gl.uniform1f(u.dusk,region===1?1:air[2])
   gl.uniform1f(u.blendProbe,probe.mix);gl.uniform1f(u.probeLod,Math.floor(Math.log2(probe.size)))
   gl.uniform1f(u.reflection,+visual.reflect)
  }
  if(visual.debug===1&&pass===0){
   if(!mesh.lines){
    const data=new Uint32Array(mesh.count),lines=new Uint32Array(mesh.count*2)
    gl.getBufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,data)
    for(let i=0;i<data.length;i+=3)lines.set([data[i],data[i+1],data[i+1],data[i+2],data[i+2],data[i]],2*i)
    mesh.lines=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.lines);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,lines,gl.STATIC_DRAW)
   }
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.lines);gl.drawElements(gl.LINES,2*mesh.count,gl.UNSIGNED_INT,0)
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.i);visual.calls++
  }else{
   gl.drawElements(gl.TRIANGLES,0+mesh.opaque,gl.UNSIGNED_INT,0);visual.calls++
   if(pass===0&&mesh.count>mesh.opaque){
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
    // First store nearest shell depth, then blend a single glass surface per pixel.
    gl.colorMask(false,false,false,false)
    gl.drawElements(gl.TRIANGLES,mesh.count-mesh.opaque,gl.UNSIGNED_INT,mesh.opaque*4)
    gl.colorMask(true,true,true,true);gl.depthFunc(gl.EQUAL);gl.depthMask(false)
    gl.drawElements(gl.TRIANGLES,mesh.count-mesh.opaque,gl.UNSIGNED_INT,mesh.opaque*4)
    gl.depthMask(true);gl.depthFunc(gl.LESS);gl.disable(gl.BLEND);visual.calls+=2
   }
  }
  gl.useProgram(world)
  if(pass===0)lastDrawFrame=visual.frame
 }
 return {attach,begin,draw,load,setActive(on){active=on},get ownsPlayer(){return !!isReady()},get ready(){return !!mesh},
  get status(){return {loaded:mesh?.id,tier:mesh?.tier,triangles:mesh?.count/3,loading,failed,lastError,stage,download,active,attached:!!gl,compiled,lastDrawFrame,cache:cache.size,bytes:[...cache.values()].reduce((a,b)=>a+b.bytes,0),lift:Array.from(lift)}},
  preview(...args){return garagePreview.preview(...args)}}
})()

// Read only. Available for both Android and iOS web. No rendering state or save mutation.
window.ChijingRenderStatus=()=>{
 const c=car3d.status,wanted=visual.car||garage.current.id
 const used=full&&c.active&&c.loaded===wanted&&c.lastDrawFrame===visual.frame
 let stored=null;try{stored=localStorage.getItem('cjQuality')}catch(e){}
 const gl=full?canvas.getContext('webgl2'):null
 return {profile:'web-mesh-compat1',mode,backend:full?'WebGL2':'Canvas2D',requested:qualityApi?.current(),effective:qualityApi?.current(),stored,effectiveIndex:qualityApi?.index(),
  visualTier:visual.tier,dpr:devicePixelRatio,viewportScale:window.visualViewport?.scale||1,canvas:[canvas.width,canvas.height],
  drawingBuffer:gl?[gl.drawingBufferWidth,gl.drawingBufferHeight]:[canvas.width,canvas.height],
  nativePixels:[Math.round(innerWidth*devicePixelRatio),Math.round(innerHeight*devicePixelRatio)],
  frameError:window.__frameErr||null,overlayError:window.__overlayErr||null,car:{...c,wanted,requestedTier:visual.tier,actualPath:!full?'canvas':view===1?'cockpit':used?'mesh':'procedural'}}
}
