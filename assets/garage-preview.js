// Legacy Three.js turntable for the garage only. No driving overlay.
const garagePreview=(()=>{
 const MODELS={
  f8:{
   url:'./realism/scene.gltf',length:4.7,
   paint:/^chassis_carpaint/i,brake:/lights_brakes|lights_reverse/i,glass:/glass/i,
   spin:/^bone_wheel_(BL|BR|FL|FR)_rotation/i,steer:/^bone_wheel_(BL|BR|FL|FR)_steer/i,
   credit:'“ferrari f8 tributo” by amogusstrikesback2 · CC BY 4.0'
  },
  svj:{
   url:'./realism/svj/scene.gltf',length:4.7,
   paintName:'CARROSSERIE',brake:/GlassRedLights/i,
   credit:'“Lamborghini Aventador SVJ SDC ( FREE )” by SDC PERFORMANCE · CC BY 4.0'
  },
  p1:{
   url:'./realism/p1/scene.gltf',length:4.7,
   paintName:'Carpaint',brake:/LIGHT_BRAKE|Taillights/i,glass:/glass|window/i,
   wheel:/^(Rim|Tyre)_(RF|LF|RR|LR)/,brakeLight:/Taillights/i,
   credit:'“Mclaren P1 | www.vecarz.com” by vecarz · CC BY 4.0'
  }
 }
 for(const id of ['gt3','chiron','apollo']){
  MODELS[id]={custom:true,length:id==='apollo'?5.02:id==='gt3'?4.57:4.65,paintName:'Enamel',brake:/BrakeLens/,glass:/Glass/}
 }
 let T=null,GLTF=null,renderer=null,scene=null,camera=null,canvas=null
 let loaded=null,carId='',cfg=null,group=null,yawGroup=null,holder=null,spinners=[],steerers=[],brakeMats=[],paintMats=[]
 let painting=[1,.31,.025],ready=false,active=false,loading=false,failed='',budget='full'
 let wanted='',rim,fill,skyLight
 // Per-frame scratch objects: allocating these inside render() would churn the GC 60×/s.
 let basisX=null,basisY=null,basisZ=null,viewM=null
 const eye=new Float32Array(3),forward=new Float32Array(3),right=new Float32Array(3),up=new Float32Array(3)

 // ---- helpers -------------------------------------------------------------
 function basis(cam){
  const d=cam.dir
  right[0]=d[2];right[1]=0;right[2]=-d[0]
  const rl=Math.hypot(right[0],right[2])||1
  right[0]/=rl;right[2]/=rl
  // up = cross(dir, right)
  up[0]=d[1]*right[2]-d[2]*right[1]
  up[1]=d[2]*right[0]-d[0]*right[2]
  up[2]=d[0]*right[1]-d[1]*right[0]
  const ul=Math.hypot(up[0],up[1],up[2])||1
  up[0]/=ul;up[1]/=ul;up[2]/=ul
  eye[0]=cam.eye[0];eye[1]=cam.eye[1];eye[2]=cam.eye[2]
  forward[0]=d[0];forward[1]=d[1];forward[2]=d[2]
 }

 function studioEnv(){
  const s=new T.Scene(),bg=new T.Mesh(new T.SphereGeometry(30,16,12),new T.MeshBasicMaterial({color:0x93aabb,side:T.BackSide}))
  s.add(bg)
  const panel=(x,y,z,w,h,c)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:c,side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)}
  panel(-6,7,3,11,6,0xffffff);panel(5,6,-3,7,9,0xd7ecff);panel(0,9,0,13,5,0xffffff)
  panel(0,3,9,12,7,0xf2f7ff);panel(0,-4,0,16,16,0x51606c)
  const pm=new T.PMREMGenerator(renderer)
  const tex=pm.fromScene(s,.04).texture
  pm.dispose()
  return tex
 }

 function paintOf(rgb){return new T.Color(rgb[0]**1.8,rgb[1]**1.8,rgb[2]**1.8)}

 function applyPaint(){
  if(!paintMats.length)return
  const c=paintOf(painting)
  for(const m of paintMats){
   m.color.copy(c)
   m.metalness=.56;m.roughness=.18
   if('clearcoat' in m){m.clearcoat=.8;m.clearcoatRoughness=.08}
   m.envMapIntensity=.85
   m.needsUpdate=true
  }
 }

 function findSpinAxis(node,mesh){
  // The wheel mesh is a cylinder of revolution: rotating it about its axle barely changes
  // its bounding box, while any other axis inflates it.
  if(!node||!mesh)return 'x'
  const box=new T.Box3(),size=new T.Vector3()
  const measure=()=>{node.updateMatrixWorld(true);box.setFromObject(mesh);box.getSize(size);return size.x+size.y+size.z}
  const base=measure()
  let best='x',bestDiff=Infinity
  for(const axis of ['x','y','z']){
   const v=node.rotation[axis]
   node.rotation[axis]=v+.5
   const diff=Math.abs(measure()-base)
   node.rotation[axis]=v
   if(diff<bestDiff){bestDiff=diff;best=axis}
  }
  return best
 }

 function disposeModel(){
  if(!group)return
  scene.remove(group)
  const textures=new Set()
  group.traverse(o=>{
   if(o.isMesh){
    o.geometry.dispose?.()
    const mats=Array.isArray(o.material)?o.material:[o.material]
    for(const m of mats)if(m){for(const t of Object.values(m))if(t?.isTexture)textures.add(t);m.dispose?.()}
   }
  })
  for(const t of textures)t.dispose()
  group=null;holder=null;spinners=[];steerers=[];brakeMats=[];paintMats=[];ready=false
 }

 function normalize(model){
  const holderG=new T.Group()
  holderG.add(model)
  model.updateMatrixWorld(true)
  const box=new T.Box3().setFromObject(model)
  const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3())
  const s=cfg.length/(size.z||1)
  holderG.scale.setScalar(s)
  holderG.position.set(-center.x*s,-box.min.y*s,-center.z*s)
  return {holderG,size,s}
 }

 function collect(model){
  const paintMat=new Set(),brakeSet=new Set()
  model.traverse(o=>{
   if(cfg.custom&&o.name==='Spin')spinners.push({node:o,axis:'x'})
   if(cfg.custom&&o.name==='Steering')steerers.push({node:o,axis:'y'})
   if(!o.isMesh)return
   o.castShadow=false;o.receiveShadow=false
   o.frustumCulled=false
   const mats=Array.isArray(o.material)?o.material:[o.material]
   for(const m of mats){
    if(!m)continue
    m.envMapIntensity=1.7
    // Mirror-smooth metal with a bright environment blows out to white and hides the
    // paint next to it; soften those parts on every model.
    if(m.metalness>.9&&m.roughness<.2){m.roughness=.34;m.envMapIntensity=.85}
    // Interiors never show from the chase camera and cost a lot of triangles on the P1.
    // The prefix guard matters: "Carpaint_0" also contains "int_".
    if(/(^|[\s_])INT_|interior|polymsh_SUB\d_INT|seat|dash/i.test((o.name||'')+' '+(m.name||'')))o.visible=false
    const nm=(m.name||'')+' '
    if(cfg.paint?cfg.paint.test(o.name||''):(cfg.paintName&&m.name===cfg.paintName)){
     // Add a physical clear coat while retaining the original geometry and texture maps.
     let coated=m
     if(!('clearcoat' in m)){
      coated=new T.MeshPhysicalMaterial()
      T.MeshStandardMaterial.prototype.copy.call(coated,m)
      coated.clearcoat=.9;coated.clearcoatRoughness=.075
      if(Array.isArray(o.material))o.material=o.material.map(v=>v===m?coated:v)
      else o.material=coated
     }
     paintMat.add(coated)
    }
    if(cfg.glass&&cfg.glass.test((m.name||'')+(o.name||''))){m.roughness=.05;m.metalness=.15}
    if(cfg.brake&&cfg.brake.test((o.name||'')+(m.name||''))){
     brakeSet.add(m)
     if(m.emissive){m.emissive.setHex(0x2a0000);m.emissiveIntensity=1}
    }
   }
   if(cfg.spin&&cfg.spin.test(o.name||''))spinners.push({node:o,axis:findSpinAxis(o,o),kind:'spin'})
   if(cfg.steer&&cfg.steer.test(o.name||''))steerers.push({node:o,axis:'y',kind:'steer'})
  })
  paintMats=[...paintMat]
  brakeMats=[...brakeSet]
  applyPaint()
 }

 // ---- public API ----------------------------------------------------------
 async function init(){
  if(renderer)return true
  canvas=document.getElementById('car3d')
  if(!canvas)return false
  try{
   T=await import('./realism/three.module.js')
   GLTF=(await import('./realism/GLTFLoader.js')).GLTFLoader
   renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
   renderer.setClearAlpha(0)
   renderer.outputColorSpace=T.SRGBColorSpace
   renderer.toneMapping=T.ACESFilmicToneMapping
   renderer.toneMappingExposure=.76
   scene=new T.Scene()
   scene.environment=studioEnv()
   skyLight=new T.HemisphereLight(0xd7ecff,0x39434c,1.6);scene.add(skyLight)
   scene.add(new T.AmbientLight(0xdfeaf5,.6))
   const key=new T.DirectionalLight(0xffffff,3.1);key.position.set(-4,7,7);scene.add(key)
   rim=new T.DirectionalLight(0xfff1d8,1.6);rim.position.set(3,4,6);scene.add(rim)
   fill=new T.DirectionalLight(0x9bcaff,1.2);fill.position.set(5,3,-6);scene.add(fill)
   camera=new T.PerspectiveCamera(50,1,.2,600)
   camera.matrixAutoUpdate=false
   basisX=new T.Vector3();basisY=new T.Vector3();basisZ=new T.Vector3();viewM=new T.Matrix4()
   // A lost car-layer context must not blank the game: drop the layer, the procedural car
   // keeps driving. The main canvas has its own, older lost-context path — untouched.
   canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    ready=false;active=false;failed='context lost'
    if(canvas)canvas.hidden=true
   })
   canvas.addEventListener('webglcontextcreationerror',()=>{
    failed='context creation failed'
    if(canvas)canvas.hidden=true
   })
   canvas.hidden=!active
   return true
  }catch(e){failed='init: '+e.message;console.warn('[car3d]',e);return false}
 }

 // Loads are serialised through a promise chain: two glTF loads must never interleave,
 // otherwise the shared scene/cfg state ends up with a half-applied model.
 let chain=Promise.resolve()
 function load(id){
  // The newest request wins: a stale load that resolves later is simply discarded.
  wanted=id
  chain=chain.then(()=>doLoad(id)).catch(e=>{failed=String((e&&e.message)||e);return false})
  return chain
 }
 async function doLoad(id){
  if(!await init())return false
  if(wanted!==id)return false
  if(loaded===id&&ready)return true
  const c=MODELS[id]
  if(!c){failed='unknown model '+id;return false}
  loading=true
  try{
   const gltf=c.custom?{scene:(await import('./realism/coachwork.js')).buildCar(id)}:await new Promise((res,rej)=>new GLTF().load(c.url,res,undefined,rej))
   if(wanted!==id){loading=false;return false}
   cfg=c
   disposeModel()
   const model=gltf.scene
   const {holderG}=normalize(model)
   collect(holderG)
   holder=holderG
   yawGroup=new T.Group();yawGroup.add(holder)
   group=new T.Group();group.matrixAutoUpdate=false;group.add(yawGroup)
   scene.add(group)
   loaded=id;ready=true;loading=false;failed=''
   return true
 }catch(e){
   loading=false;failed=e.message||String(e)
   console.warn('[car3d] load failed',e)
   return false
 }
}

 function setActive(on){
  active=!!on
  if(canvas)canvas.hidden=!active
 }

 function setPaint(rgb){
  if(!rgb)return
  painting=rgb
  applyPaint()
 }
 // Garage preview: render the same model (and paint) into a 2D canvas through an offscreen
 // target. No second WebGL context, nothing extra stays resident — the car that drives is
 // the car on show. Returns false while the model is still loading so the caller can fall
 // back to the existing lightweight software preview.
 let previewRT=null,previewCam=null,previewPixels=null
 function preview(canvas2d,id,rgb,angle,onReady){
  if(!canvas2d)return false
  // Kick the load first: the renderer is created inside init(), so bailing out on a
  // missing renderer here would mean the preview never starts loading at all.
  if(loaded!==id||!ready||wanted!==id){
   const pending=loading&&wanted===id?chain:load(id)
   pending.then(ok=>{if(ok&&onReady)onReady()}).catch(()=>{})
   return false
  }
  if(!renderer||!ready||!holder)return false
  const w=canvas2d.width,h=canvas2d.height
  if(!w||!h)return false
  if(!previewRT||previewRT.width!==w||previewRT.height!==h){
   if(previewRT)previewRT.dispose()
   previewRT=new T.WebGLRenderTarget(w,h)
   previewRT.texture.colorSpace=T.SRGBColorSpace
   previewPixels=new Uint8Array(w*h*4)
  }
  if(!previewCam)previewCam=new T.PerspectiveCamera(24,1,.1,240)
  const keep=painting
  if(rgb){painting=rgb;applyPaint()}
  const saved=group.matrix.clone(),savedYaw=yawGroup.rotation.y
  const prevTarget=renderer.getRenderTarget(),prevColor=renderer.getClearColor(new T.Color()).clone(),prevAlpha=renderer.getClearAlpha()
  try{
  studioLights()
  group.matrix.identity();group.matrixWorldNeedsUpdate=true
  yawGroup.rotation.y=0
  group.updateMatrixWorld(true)
  const box=new T.Box3().setFromObject(holder)
  const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3())
  const span=max(size.x,size.z,1)
  const d=span*1.33
  previewCam.aspect=w/h
  previewCam.position.set(center.x+sin(angle)*d,center.y+size.y*.52+span*.16,center.z+cos(angle)*d)
  previewCam.lookAt(center.x,center.y-size.y*.04,center.z)
  previewCam.updateProjectionMatrix()
  renderer.setRenderTarget(previewRT)
  renderer.setClearColor(0x000000,0)
  renderer.clear()
  renderer.render(scene,previewCam)
  renderer.readRenderTargetPixels(previewRT,0,0,w,h,previewPixels)
  // flip vertically into the 2D canvas
  const ctx=canvas2d.getContext('2d')
  const img=ctx.createImageData(w,h)
  for(let y=0;y<h;y++){
   const src=(h-1-y)*w*4,dst=y*w*4
   for(let x=0;x<w*4;x++)img.data[dst+x]=previewPixels[src+x]
  }
  ctx.putImageData(img,0,0)
  return true
  }catch(e){return false}
  finally{
   try{renderer.setRenderTarget(prevTarget);renderer.setClearColor(prevColor,prevAlpha)}catch(e){}
   group.matrix.copy(saved);group.matrixWorldNeedsUpdate=true
   yawGroup.rotation.y=savedYaw
   if(rgb){painting=keep;applyPaint()}
  }
 }

 function resize(w,h){
  if(!renderer)return
  const dpr=Math.min(devicePixelRatio||1,2,1800/Math.max(w,h))*stretch
  if(canvas.width===Math.floor(w*dpr)&&canvas.height===Math.floor(h*dpr))return
  renderer.setPixelRatio(dpr)
  renderer.setSize(w,h,false)
  if(camera){camera.aspect=w/h;camera.updateProjectionMatrix?.()}
 }

 function studioLights(){
  renderer.toneMappingExposure=.76
  fill.position.set(5,3,-6);fill.color.setHex(0x9bcaff);fill.intensity=1.2
  rim.position.set(3,4,6);rim.color.setHex(0xfff1d8);rim.intensity=1.6
  skyLight.color.setHex(0xd7ecff);skyLight.groundColor.setHex(0x39434c)
  skyLight.intensity=1.6
 }
 return {preview}
})()
