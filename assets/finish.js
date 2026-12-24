// BRDF constants in linear light. Atlas UVs come from the supplied car, microdetail is in metres.
const paintSettings={tone:true,reflection:1,roof:.62,weight:.82,glass:true,byModel:{}}
const vehicleVS=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 tex;
layout(location=3) in vec2 part;
uniform vec3 car,eye,dir;
uniform vec2 rot,grade,scale,travel;
uniform vec4 axes[2],lift;
uniform float steer;
uniform float brakeRange;
uniform int pass;
out vec3 wPos,norm,local,axial;
out vec2 uv;
out float returnFace;
flat out int m;
`+lightingGLSL+`
vec2 yaw2(vec2 q,vec2 t){return vec2(dot(q,t.yx),dot(q,vec2(-t.x,t.y)));}
void main(){
 m=int(part.x);if(m==23)m=1;int j=int(part.y);
 if(j>=3&&all(equal(tex,vec2(-8192.)))&&distance(eye,car)>brakeRange){
  gl_Position=vec4(2.,2.,2.,1.);return;
 }
 vec3 p=pos*.0001,n=normal;
 vec2 arch=p.yz-vec2(.351,p.z>0.?1.15:-1.494);
 returnFace=part.x==1.?dot(arch,n.yz):1.;
 local=p;uv=part.x==23.?vec2(0.):tex/4096.;axial=vec3(0.);
 if(j>0){
  int k=(j-1)%2;vec4 axle=axes[k];
  vec3 pivot=vec3(sign(p.x)*axle.x,axle.z,axle.y);
  p-=pivot;axial=p;
  if(j<=2){
   float a=travel[k];
   vec2 t=vec2(-sin(a),cos(a));
   p.yz=yaw2(p.yz,t);n.yz=yaw2(n.yz,t);
  }
  if(k==0){
   vec2 t=vec2(sin(steer),cos(steer));
   p.xz=yaw2(p.xz,t);n.xz=yaw2(n.xz,t);
  }
  p+=pivot;p.y+=lift[2*k+int(pivot.x>0.)];
 }
 p.xz=yaw2(p.xz,rot);p.y+=dot(p.xz,grade);
 n.xz=yaw2(n.xz,rot)-n.y*grade;
 norm=normalize(n);wPos=car+p;
 if(pass==2){
  vec3 s=projectSun(p);gl_Position=vec4(s.xy*2.,s.z*2.-1.,1.);return;
 }
 vec3 q=wPos-eye;
 if(pass==1){
  vec3 up=normalize(vec3(-grade.x,1.,-grade.y));
  q-=2.*dot(p,up)*up;
 }
 vec3 right=normalize(vec3(dir.z,0.,-dir.x));
 float z=dot(q,dir);
 gl_Position=vec4(dot(q,right)*scale.x,dot(q,cross(dir,right))*scale.y,z*1.0001-.16,z);
}`
const vehicleFS=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
uniform samplerCube probeA,probeB;
uniform sampler2D sunmap,brdf,surface,mark;
uniform bool hasAtlas,hasMark;
uniform vec4 sticker;
uniform vec3 dye; uniform vec4 lacquerControl; uniform bool clearGlass;
uniform sampler2DArray atlas;
uniform vec3 car,eye,colour;
uniform vec2 rot,grade;
vec2 yaw2Fragment(vec2 q,vec2 t){return vec2(dot(q,t.yx),dot(q,vec2(-t.x,t.y)));}
uniform float blendProbe,probeLod,reflection,brake,reverse,night,rain,tunnel,dusk,velocity;
uniform int pass,inspect,tier,finish;
in vec3 wPos,norm,local,axial;
in vec2 uv;
in float returnFace;
flat in int m;
out vec4 result;
`+sunGLSL+`
const float PI=3.14159265;
float sat(float x){return clamp(x,0.,1.);}
float pow5(float x){float a=x*x;return a*a*x;}
vec3 linear(vec3 x){return mix(x/12.92,pow((x+.055)/1.055,vec3(2.4)),step(vec3(.04045),x));}
vec3 encode(vec3 x){return mix(12.92*x,1.055*pow(max(x,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),x));}
vec3 tonemap(vec3 a){
 return clamp((a*(2.51*a+.03))/(a*(2.43*a+.59)+.14),0.,1.);
}
vec3 fresnel(vec3 f,float x){return f+(1.-f)*pow5(1.-x);}
vec3 brdfGGX(float rough,float nl,float nv,float nh,vec3 f){
 float a=rough*rough,a2=a*a;
 float denom=nh*nh*(a2-1.)+1.;
 float D=a2/max(.0000001,PI*denom*denom);
 float V=.5/max(.0001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
 return f*D*V;
}
vec3 sampleEnv(vec3 r,float level){
 // Directional sky, horizon and asphalt in linear light, driven by the scene sun.
 float cover=max(tunnel,night);
 float sky=smoothstep(-.11-level*.18,.25+level*.38,r.y);
 float sunward=pow(sat(dot(r,normalize(sunRay))),5.);
 vec3 ground=mix(vec3(.083,.087,.092),vec3(.055,.061,.076),rain);
 vec3 zenith=mix(vec3(.35,.54,.82),vec3(.43,.34,.34),dusk);
 vec3 horizon=mix(vec3(.97,1.03,1.09),vec3(1.26,.77,.47),dusk);
 vec3 dome=mix(ground,mix(horizon,zenith,smoothstep(.16,.95,r.y)),sky);
 dome+=sunward*sky*vec3(.65,.57,.44)*(1.-rain);
 dome=mix(dome,mix(vec3(.032,.04,.057),vec3(.16,.22,.33),sky),cover);
 float lum=dot(dome,vec3(.2126,.7152,.0722));
 float chroma=max(max(dome.r,dome.g),dome.b)-min(min(dome.r,dome.g),dome.b);
 dome=vec3(lum)+(dome-lum)*min(1.,(.02+.49*lum)/max(.001,chroma));
 if(tier==0||reflection<.5)return dome;
 // Preserve the silhouette frequencies of the real capture in the top coat.
 bool lacquer=m==1&&level<.12;
 float lod=lacquer?max(.25,level*probeLod):max(1.15+float(tier<2)*.55,level*probeLod);
 vec3 a=textureLod(probeA,r,lod).rgb;
 if(blendProbe>0.)a=mix(a,textureLod(probeB,r,lod).rgb,blendProbe);
 float Y=dot(a,vec3(.2126,.7152,.0722));
 float span=max(max(a.r,a.g),a.b)-min(min(a.r,a.g),a.b);
 vec3 filtered=vec3(Y)+(a-Y)*min(.55,(.015+.46*Y)/max(.001,span));
 if(lacquer){
  // Local contrast comes from the probe luminance, not the hue of the leaves.
  float horizon=smoothstep(-.24,.055,r.y);
  float contrast=1.1+5.1*horizon*(1.-.55*cover);
  vec3 localLight=mix(vec3(Y),filtered,.61)*contrast/(1.+.4*Y);
  return mix(dome*.68,localLight,tier==3?.72:.61);
 }
 // Limit coloured reflections without pinning the probe to the body.
 return mix(dome,filtered/(1.+.28*Y),tier==1?.20:.26);
}
vec3 bump(vec3 n,vec3 normalTex){
 vec3 dp1=dFdx(wPos),dp2=dFdy(wPos);
 vec2 du=dFdx(uv),dv=dFdy(uv);
 vec3 t=cross(dp2,n)*du.x+cross(n,dp1)*dv.x;
 vec3 b=cross(dp2,n)*du.y+cross(n,dp1)*dv.y;
 float f=inversesqrt(max(max(dot(t,t),dot(b,b)),1e-16));
 return normalize(n*max(.2,normalTex.z)+(t*normalTex.x+b*normalTex.y)*f*.54);
}
void main(){
 vec3 V=normalize(eye-wPos),N=normalize(norm);
 if(dot(N,V)<0.)N=-N;
 vec3 L=normalize(sunRay),H=normalize(L+V);
 float dark=max(night,tunnel),fade=1.-dark;
 vec3 base=vec3(.016,.019,.024),em=vec3(0.);
 float metal=.06,rough=.5,coat=0.,cr=.12,alpha=1.;
 float ao=.64+.36*smoothstep(.08,.77,local.y);
 vec2 coord=(local.xz+vec2(.42,.87)*local.y);
 vec3 grain=texture(surface,coord*2.8).rgb;
 vec3 Nc=N;
 float specs=0.;
 float curvature=clamp(dot(dFdx(N),dFdx(N))+dot(dFdy(N),dFdy(N)),0.,.025);
 // The supplied shell includes a painted return behind the rolled arch.
 float radial=length(vec2(local.y-.351,local.z-(local.z>0.?1.15:-1.494)));
 bool lining=hasAtlas&&m==1&&abs(local.x)>.63&&local.y>.185&&
  radial<.419&&(returnFace<-.065||abs(local.x)<.939);
 if(lining){base=vec3(.009,.011,.014);metal=0.;rough=.92;ao*=.45;}
 else if(m==1){
  base=linear(colour);
  if(dot(uv,uv)<.0000001)base*=.98;
  if(finish==1)base*=mix(vec3(1.,.94,.82),vec3(.72,.88,1.05),1.-abs(dot(N,V)));
  float shade=texture(atlas,vec3(uv,2.)).r;
  if(hasAtlas&&dot(uv,uv)>.0000001&&shade>0.)base*=mix(.24,1.06,shade);
  if(hasMark){
   // Object-space side projection stays attached to the doors as the camera moves.
   vec2 dp=vec2(local.z/4.68+.5-sticker.x,(sticker.y*1.24-local.y)/4.68);
   vec2 st=vec2(dot(dp,sticker.zw),dot(dp,vec2(-sticker.w,sticker.z)))+.5;
   vec4 ink=texture(mark,st);
   if(all(lessThan(abs(st-.5),vec2(.5))))
    base=mix(base,linear(dye.r<0.?ink.rgb:dye),ink.a*smoothstep(.42,.72,abs(local.x)));
  }
  rough=finish==2?.55:finish==1?.275:.31;metal=finish==1?.13:.32;
  coat=finish==2?0.:1.;cr=finish==1?.058:.041;
  if(tier>=2){
   // Tangent frame of the object-space micrograin projection.
   vec3 slope=vec3(grain.r-.5,dot(grain.rg-.5,vec2(.42,.87)),grain.g-.5);
   slope.xz=yaw2Fragment(slope.xz,rot)-slope.y*grade;
   vec3 tangent=slope-N*dot(slope,N);
   N=normalize(N+.052*tangent);
   Nc=normalize(Nc+.0015*tangent);
  }
  if(tier>0){
   float f=grain.r-.5;
   rough+=f*.09;
   specs=max(0.,f)*.018;
   base*=1.+f*.15;
  }
 }else if(m==2){
  float weave=texture(surface,coord*4.8).b;
  base=vec3(.032,.037,.046)*(.48+.91*weave);
  metal=.43;rough=.36;coat=.55;cr=.22;
 }else if(m==3){base=vec3(.63,.65,.68);metal=.94;rough=.205;}
 else if(m==4){
  float a=atan(axial.y,axial.z),x=abs(axial.x),r=length(axial.yz);
  float groove=abs(fract(x*18.+.5)-.5);
  float cut=abs(fract(a*12.73-x*5.)-.5);
  float tread=1.-.66*(1.-smoothstep(.025,.088,min(groove,cut)))*(1.-velocity)*smoothstep(.315,.348,r);
  float band=.65+.32*smoothstep(.004,.009,abs(r-.301));
  base=vec3(.019,.021,.024)*band*tread;rough=.73+(grain.r-.5)*.16;metal=0.;
 }else if(m==5){
  float a=atan(axial.y,axial.z),r=length(axial.yz);
  float holes=length(fract(vec2(a*6.366+r*3.,r*46.))-.5);
  float footprint=fwidth(r);
  float drilled=(1.-smoothstep(.105,.23,holes))*smoothstep(.121,.145,r)*(1.-velocity)*(1.-smoothstep(.002,.009,footprint));
  base=vec3(.29,.285,.268)*(1.-.94*drilled)*(.89+.11*sin(1050.*r)*(1.-smoothstep(.001,.004,footprint)));metal=.82;rough=.31;
 }else if(m==6){base=vec3(.079,.087,.105);metal=.81;rough=.34;coat=.23;}
 else if(m==21){base=vec3(.42,.445,.48);metal=.88;rough=.257;}
 else if(m==22){base=vec3(.009,.011,.014);metal=0.;rough=.92;ao*=.45;}
 else if(m==7){base=vec3(.008,.009,.012);metal=.24;rough=.66;ao*=.57;}
 else if(m==8){base=vec3(.91,.204,.007);metal=.33;rough=.205;coat=.82;cr=.084;}
 else if(m==9||m==19){
  base=vec3(.31,.001,.003);metal=.13;rough=.18;coat=.87;
  float mask=m==19?.83+.17*sin(PI*uv.y):mix(.31,.63,smoothstep(.03,.24,min(uv.y,1.-uv.y)));
  em=vec3(1.,.009,.003)*(.35+brake*1.42+dark*(.24+.68*brake))*mask;
 }else if(m==10){base=vec3(.115,.109,.11);metal=.64;rough=.16;em=vec3(1.,.93,.81)*reverse*3.2;}
 else if(m==11){base=vec3(.044,.034,.032);metal=0.;rough=.72;ao*=.55;}
 else if(m==12||m==13){
  float glass=sat(abs(dot(N,V)));
  base=m==12?vec3(.008,.018,.024):vec3(.054,.035,.03);
  alpha=m==12?.865+.115*pow5(1.-glass):.10+.38*pow5(1.-glass);
  rough=clearGlass?.058:.092;metal=.015;
 }else if(m==14){base=vec3(.64,.7,.79);em=vec3(.76,.88,1.)*(.7+dark*2.2);rough=.15;}
 else if(m==15){
  vec3 tex=texture(atlas,vec3(uv,0.)).rgb;
  bool badge=hasAtlas&&abs(local.x)>.88&&local.z>.73&&local.z<.86&&local.y>.65&&local.y<.78;
  base=linear(tex)*(badge?.68:.66);metal=badge?.27:.34;rough=badge?.41:.32;
  if(tier>0)N=bump(N,texture(atlas,vec3(uv,1.)).rgb*2.-1.);
 }else if(m==17){base=colour*.36;}
 else if(m==18){base=vec3(.1,.001,.002);em=vec3(.1+.46*brake,0.,.001);rough=.216;}
 else if(m==20){
  base=linear(texture(atlas,vec3(uv,3.)).rgb);rough=.36;coat=.5;
 }
 if(m!=1)Nc=N;
 float nl=sat(dot(N,L)),nv=max(.002,sat(dot(N,V))),nh=sat(dot(N,H)),vh=sat(dot(V,H));
 float vis=visibility(wPos-car,N);
 float sun=fade*(1.-rain*.88)*vis;
 vec3 sunlight=mix(vec3(3.28,3.08,2.85),vec3(3.94,2.46,1.47),dusk);
 vec3 R=reflect(-V,N);
 float horizon=smoothstep(-.6,.85,N.y);
 vec3 hemi=mix(vec3(.11,.096,.088),vec3(.49,.612,.788),horizon)*mix(1.,.19,dark);
 vec3 irradiance=tier<=1?hemi:mix(hemi,sampleEnv(N,.95),.32);
 irradiance+=vec3(.045,.042,.038)*(1.-horizon)*(1.-dark);
 // Indirect fill from the luminous tunnel walls and overhead fixtures.
 irradiance+=tunnel*vec3(.17,.225,.31)*(.43+.57*horizon);
 if(m==1)irradiance=mix(irradiance,vec3(dot(irradiance,vec3(.21,.72,.07))),.53);
 vec3 f0=mix(vec3(.04),base,metal);
 rough=sqrt(rough*rough+curvature*.8);
 vec3 F=fresnel(f0,vh);
 vec3 kd=(1.-F)*(1.-metal)*base;
 vec3 diff=kd*(irradiance*ao+sunlight*(sun*nl/PI));
 vec3 direct=brdfGGX(rough,nl,nv,nh,F)*sunlight*(sun*nl);
 vec2 terms=texture(brdf,vec2(nv,rough)).rg;
 bool painted=m==1&&!lining&&coat>0.;
 // Do not add a second white grazing lobe from the split-sum LUT under the clearcoat.
 vec3 buried=painted?(mix(.22*f0,f0,base)*terms.x+terms.y*(.035+.28*base)):f0*terms.x+terms.y;
 vec3 ibl=sampleEnv(R,rough*.93)*buried*reflection*ao;
 const float ior=1.5;
 const float r0=(ior-1.)/(ior+1.);
 float cnv=max(.002,sat(dot(Nc,V))),cnl=sat(dot(Nc,L));
 float fc=r0*r0+(1.-r0*r0)*pow5(1.-cnv);
 if(painted)fc=.04+.136*pow5(1.-cnv)+.116*(1.-cnv)*(1.-cnv);
 vec3 clear=vec3(0.);
 if(coat>0.&&tier==0){
  clear=sampleEnv(R,.4)*fc*reflection*ao;
 }else if(coat>0.){
  float cw=sqrt(cr*cr+curvature*(painted?.46:.94));
  vec3 coatEnv=tier>=2?sampleEnv(reflect(-V,Nc),cr):sampleEnv(R,rough);
  clear=coatEnv*fc*reflection*ao*(1.-.62*cr);
  if(painted)clear*=mix(vec3(.64),vec3(1.04),base);
  if(painted){
   clear/=1.+3.15*clear;
   // Under a canopy, the reflected part of the sky loses diffuse fill as well.
   float skylight=dot(coatEnv,vec3(.2126,.7152,.0722));
   float cover=(1.-smoothstep(.13,1.37,skylight))*smoothstep(-.04,.23,R.y);
   diff*=1.-.31*cover*reflection*fade;
  }
  // Integrate over the sun's finite solid angle to avoid subpixel flashes.
  vec3 lobe=brdfGGX(max(cw,.115),cnl,cnv,sat(dot(Nc,H)),fresnel(vec3(r0*r0),vh));
  clear+=lobe/(1.+lobe*.42)*sunlight*cnl*sun;
 }
 if(m==1||m==15)direct/=1.+direct*.34;
 if(painted)direct*=.32+.68*base;
 if(painted){
  coat*=lacquerControl.z;
  float gain=lacquerControl.y*mix(1.,lacquerControl.w,smoothstep(.42,.95,Nc.y));
  ibl*=gain;clear*=gain;
 }
 vec3 outLight=(diff+direct+ibl)*(1.-coat*fc)+coat*clear+em;
 if(m==1&&!lining){
  outLight+=specs*sun*nl*pow(nh,32.)*sunlight;
  // The coat transmits pigment even when the viewing direction approaches grazing.
  outLight=max(outLight,diff*.48);
 }
 if(m==12||m==13){
  vec3 tint=m==12?mix(vec3(.79,.95,1.),vec3(.93,.96,.984),pow5(1.-nv)):vec3(1.);
  if(clearGlass&&m==12){
   bool hatch=hasAtlas&&local.z<-.80&&abs(local.x)<.405;
   alpha=(hatch?.805:.855)+.1*pow5(1.-nv);
   vec3 reflected=(direct+ibl*tint*.58);
   outLight=diff*.64+reflected/(1.+reflected*5.);
  }else outLight=diff*.57+(direct+ibl*tint*(m==12?1.24:.70))/max(.25,alpha);
 }
 // Source piece 24 shares the wheel alloy index, but is an opaque graphite frit.
 if(clearGlass&&hasAtlas&&m==6&&local.y>.85&&local.z<-.66&&abs(local.x)<.53){
  outLight=outLight*.52/(1.+outLight*5.6)+.009*fade;
 }
 if((m==6||m==21)&&length(axial)>.03)outLight=mix(outLight,vec3(.096,.104,.115)*mix(1.,.32,dark),velocity*.76);
 vec3 col;
 if(painted&&lacquerControl.x>.5){
  vec3 raw=max(outLight*.91,vec3(0.));
  float peak=max(raw.r,max(raw.g,raw.b));
  float intensity=mix(dot(raw,vec3(.2126,.7152,.0722)),peak,.86);
  col=encode(raw*(tonemap(vec3(intensity)).r/max(intensity,.0001)));
 }
 else col=encode(tonemap(max(vec3(0.),outLight*.91)));
 if(inspect==5)col=encode(tonemap(diff));
 if(inspect==6)col=encode(tonemap(clear));
 if(inspect==7)col=encode(tonemap(ibl));
 if(inspect==8)col=gl_FrontFacing?vec3(.2,.8,.9):vec3(.96,.27,.1);
 if(inspect==9)col=m==1&&!lining?vec3(1.):vec3(0.);
 if(inspect==1)col=vec3(.147,.87,.88);
 if(inspect==2)col=N*.5+.5;
 if(inspect==3)col=vec3(rough);
 if(inspect==4)col=vec3(metal);
 result=vec4(col,inspect>0?1.:alpha);
}`
