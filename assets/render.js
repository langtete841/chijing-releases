/*
The MIT License

Copyright © 2010-2024 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
Copyright (C) 2011 by Ashima Arts (Simplex noise)
Copyright (C) 2011-2016 by Stefan Gustavson (Classic noise and others)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/
let $=id=>document.getElementById(id),canvas=$('scene'),{sin,cos,atan2,sqrt,abs,PI,min,max,hypot,exp}=Math
const clamp=(n,a,b)=>max(a,min(n,b))
const vertex=`#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec3 tint;
layout(location=2) in vec2 tex;
layout(location=3) in vec3 surfaceNormal;
uniform vec2 flightAxis;
uniform float flight;
vec3 spine(float u){
 return vec3(12.*u,10.+3.5*sin(u*2.3)+1.4*sin(u*4.),69.+13.*sin(u*1.4-.8));
}
out vec3 smoothNormal;
${lightingGLSL}
uniform vec3 eye,car,dir,wheel;
uniform vec2 scale,rot,grade;
uniform float spin,steer,time;
uniform highp int kind,passId;
uniform highp vec2 res;
out vec3 p,c;
out vec2 uv;
vec2 turn(vec2 x,vec2 q){return vec2(dot(x,vec2(q.y,q.x)),dot(x,vec2(-q.x,q.y)));}
void main(){
 smoothNormal=surfaceNormal;
 if(kind==4||kind==5){
  smoothNormal.xz=turn(smoothNormal.xz,rot)-surfaceNormal.y*grade;
 }
 p=point;
 if(kind==11){
  float u=flight+point.z*.26;
  vec3 forward=normalize(spine(u+.001)-spine(u-.001));
  vec3 side=normalize(cross(vec3(0,1,0),forward));
  vec3 q=spine(u)+4.2*(side*point.x+cross(forward,side)*point.y);
  p=car+vec3(flightAxis.y*q.x+flightAxis.x*q.z,q.y,-flightAxis.x*q.x+flightAxis.y*q.z);
 }
 if(kind==1 && tex.x>0.){
  vec2 flank=surfaceNormal.xy;
  float species=surfaceNormal.z;
  float beat=time*(species==2.?6.3:species==1.?1.65:2.85)+tex.x;
  float stroke=tex.y*sin(beat-abs(tex.y)*1.6);
  float glide=time*.38+tex.x;
  p.xz+=vec2(-flank.y,flank.x)*sin(glide)*(species==2.?1.1:1.65);
  if(species==1.||species==3.)p.y+=stroke;
  else p.xz+=flank*stroke;
  p.y+=.23*sin(glide*1.75)+.07*cos(beat);
 }
 if(kind==9)p+=eye;if(kind==3)p.xz+=eye.xz; c=tint;uv=tex;if(kind==11)uv=vec2(point.z,atan(point.y,point.x+.00001));
 if(kind>=4&&kind<=8){
  if(kind==8){p.yz=turn(p.yz,vec2(-sin(spin),cos(spin)));if(wheel.z>0.)p.xz=turn(p.xz,vec2(sin(steer),cos(steer)));p+=wheel;}
  p.xz=turn(p.xz,rot);p.y+=dot(p.xz,grade);p+=car;
 }
 vec3 r=normalize(vec3(dir.z,0.,-dir.x));
 vec3 q=p-eye;
 if(passId==1){
  vec3 up=normalize(vec3(-grade.x,1.,-grade.y));
  q-=2.*dot(p-car,up)*up;
 }
 if(passId==2){
  vec3 d=projectSun(p-car);gl_Position=vec4(d.xy*2.,d.z*2.-1.,1.);
  return;
 }
 float z=dot(q,dir);
 gl_Position=vec4(dot(q,r)*scale.x,dot(q,cross(dir,r))*scale.y,z*1.0001-.16,z);
}`
const fragment=`#version 300 es
precision highp float;
uniform vec3 eye,car;
uniform vec2 rot,grade,tailpipes,sunset;
uniform float time,brake;
uniform vec4 district;
uniform vec2 roadAxis;
uniform float alley;
uniform sampler2D grove,cityTex,reefTex,planeTex,festivalTex;
uniform vec3 showLight;
vec4 foliage(vec2 q){
 if(q.x>1.5){
  return texture(planeTex,vec2(.005+.99*(q.x-2.),.335+.66*q.y));
 }
 return texture(grove,q);
}
uniform sampler2D sky,mirror,sunmap,vistas;
uniform sampler2D asphaltTex,normalTex,roughTex,masonryTex;
uniform float biome;
uniform vec4 scene;
uniform vec4 axles;
uniform float useMirror;
${sunGLSL}
uniform float rain,night,nitro,velocity,quality,province;
uniform vec2 airFX;
vec3 skyGrade(vec3 skyColor){
 vec3 gray=mix(vec3(.64,.70,.76),vec3(.099,.137,.201),night);
 return mix(skyColor,gray,min(.84,.58*airFX.x+.45*airFX.y));
}
uniform vec4 trafficA,trafficB;
float underCar(vec2 p,vec4 pose){
 vec2 v=p-pose.xy;
 vec2 q=vec2(dot(v,vec2(pose.w,-pose.z)),dot(v,pose.zw));
 return 1.-smoothstep(.7,1.32,length(q/vec2(1.44,2.86)));
}
uniform vec3 paint;
uniform highp int kind,passId;
uniform highp vec2 res;
in vec3 p,c;
in vec3 smoothNormal;
in vec2 uv;
out vec4 color;
float h(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+1.),u.x),u.y);}
//
// Description : Array and textureless GLSL 2D simplex noise function.
//      Author : Ian McEwan, Ashima Arts.
//  Maintainer : stegu
//     Lastmod : 20110822 (ijm)
//     License : Copyright (C) 2011 Ashima Arts. All rights reserved.
//               Distributed under the MIT License. See LICENSE file.
//               https://github.com/ashima/webgl-noise
//               https://github.com/stegu/webgl-noise
// 

vec3 mod289(vec3 x) {
  return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec2 mod289(vec2 x) {
  return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec3 permute(vec3 x) {
  return mod289(((x*34.0)+10.0)*x);
}

float snoise(vec2 v)
  {
  const vec4 C = vec4(0.211324865405187,  // (3.0-sqrt(3.0))/6.0
                      0.366025403784439,  // 0.5*(sqrt(3.0)-1.0)
                     -0.577350269189626,  // -1.0 + 2.0 * C.x
                      0.024390243902439); // 1.0 / 41.0
// First corner
  vec2 i  = floor(v + dot(v, C.yy) );
  vec2 x0 = v -   i + dot(i, C.xx);

// Other corners
  vec2 i1;
  //i1.x = step( x0.y, x0.x ); // x0.x > x0.y ? 1.0 : 0.0
  //i1.y = 1.0 - i1.x;
  i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  // x0 = x0 - 0.0 + 0.0 * C.xx ;
  // x1 = x0 - i1 + 1.0 * C.xx ;
  // x2 = x0 - 1.0 + 2.0 * C.xx ;
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;

// Permutations
  i = mod289(i); // Avoid truncation effects in permutation
  vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
		+ i.x + vec3(0.0, i1.x, 1.0 ));

  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
  m = m*m ;
  m = m*m ;

// Gradients: 41 points uniformly over a line, mapped onto a diamond.
// The ring size 17*17 = 289 is close to a multiple of 41 (41*7 = 287)

  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;

// Normalise gradients implicitly by scaling m
// Approximation of: m *= inversesqrt( a0*a0 + h*h );
  m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );

// Compute final noise value at P
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

// Adapted from Three.js r170 lights_physical_pars_fragment D_GGX
float D_GGX(float alpha,float nh){
 float aa=alpha*alpha,den=nh*nh*(aa-1.)+1.;
 return .318309886*aa/(den*den);
}
vec3 env(vec3 r,float blur){
 float u=abs(fract(atan(r.x,r.z)/3.14159265+.342)*2.-1.);
 float y=r.y/max(.001,length(r.xz));
 if(district.x>=0.){
  // Pan within a continuous reach of each photograph, keeping the built towers unique.
  float across=dot(normalize(r.xz+vec2(.00001)),vec2(roadAxis.y,-roadAxis.x));
  float a=.5+.47*across;
  float ga=.36+.343*across;
  float sh=.67+.326*across;
  float first=district.x==0.?ga:(district.x==1.?sh:a);
  float second=district.y==0.?ga:(district.y==1.?sh:a);
  float t=clamp(.14+abs(y)*2.45,.035,.977);
  vec2 coord=vec2(.012+.976*first,(4.-district.x+t)*.2);

  vec3 city=textureLod(cityTex,coord,min(blur,1.)).rgb;
  if(district.z>0.)city=mix(city,textureLod(cityTex,vec2(.012+.976*second,(4.-district.y+t)*.2),min(blur,1.)).rgb,district.z);
  float falls=mix(float(district.x==4.),float(district.y==4.),district.z);
  if(falls>.001){
   // Advect narrow sediment streaks down the cliff and carry spray sideways.
   vec2 flow=vec2(a*168.,sqrt(max(.01,1.-t))*-23.+time*6.);
   float water=noise(flow)+.46*noise(flow*2.7+time*.83);
   float curtain=smoothstep(.12,.24,t)*(1.-smoothstep(.7,.87,t))*
    smoothstep(.18,.58,city.g)*(1.-smoothstep(.64,.86,a));
   float spray=noise(vec2(a*15.-time*.73,t*9.-time*.41))*
    (1.-smoothstep(.13,.38,abs(t-.18)));
   city+=falls*curtain*(water-.73)*vec3(.36,.29,.19);
   city=mix(city,vec3(1.,.93,.8),falls*spray*.57);
  }
  if(district.w>0.){
   vec2 q=vec2(.01+.98*a,clamp(.34+r.y*1.52,.012,.98));
   q+=.003*sin(q.yx*40.+time*1.5);
   vec3 sea=textureLod(reefTex,q,blur).rgb;
   float sparkle=pow(noise(q*vec2(520.,290.)+vec2(0.,-time*3.)),22.);
   sea+=vec3(.4,.8,.98)*sparkle*.6;
   sea+=vec3(.07,.22,.28)*pow(.5+.5*sin(q.x*65.+time*.6+q.y*3.),10.)*.32;
   city=mix(city,sea,district.w);
  }
  if(showLight.x>0.){
   vec2 uvShow=vec2(.5+.67*across,abs(y)*3.21);
   vec4 light=textureLod(festivalTex,uvShow,0.);
   city*=mix(vec3(1.),vec3(.145,.126,.22),showLight.y*smoothstep(.0,.09,abs(y)));
   city=mix(city,light.rgb,light.a*.74)+light.rgb*light.a*.55*(1.-smoothstep(.94,1.,uvShow.y));
  }
  float shanghai=mix(float(district.x==1.),float(district.y==1.),district.z);
  float guangzhou=mix(float(district.x==0.),float(district.y==0.),district.z);
  city*=mix(vec3(1.),vec3(.74,.94,1.13),shanghai*(1.-district.w));
  city*=mix(vec3(1.),vec3(1.11,.94,.87),guangzhou*(1.-district.w));
  float haze=(1.-smoothstep(.0,.13,abs(y)))*(1.-district.w)*.12;
  return mix(city,vec3(.55,.62,.71),haze*(1.-showLight.y));
 }
 float shore=smoothstep(-.064,.0,y);
 if(y<0.)y=-y*.82;
 if(biome==1.){
  // A single, world-anchored summit. Blend to the wooded slopes behind the driver.
  vec2 axis=normalize(sunset);
  float a=atan(dot(r.xz,vec2(axis.y,-axis.x)),dot(r.xz,axis));
  vec2 q=vec2(.48+.79*a,clamp(.092+4.72*y,.014,.99));
  vec3 peak=textureLod(sky,clamp(q,.003,.997),blur).rgb;
  vec3 ridge=textureLod(vistas,vec2(.01+.98*u,(1.+clamp(.18+3.15*y,.04,.99))/3.),blur).rgb;
  float mask=smoothstep(.32,.56,abs(a));
  vec3 viewColor=mix(peak,ridge,mask);
  return mix(viewColor*.45+vec3(.03,.19,.22),viewColor,shore);
 }
 vec3 col=textureLod(sky,vec2(.003+.994*u,clamp(.112+y*2.29,.11,.995)),blur).rgb;
 float v=clamp(.113+y*1.98,.117,.98);
 vec3 cold=scene.y>0.?textureLod(vistas,vec2(.01+.98*u,(1.+max(.043,v-.067))/3.),min(blur,2.)).rgb:vec3(0.);
 vec3 dusk=scene.z>0.?textureLod(vistas,vec2(.01+.98*u,clamp(v+.129,.24,.99)/3.),min(blur,2.)).rgb:vec3(0.);
 float foam=sin(87.*u+time*3.)*.004+sin(192.*u+time*4.)*.002;
 vec3 waterfall=scene.x>0.?textureLod(vistas,vec2(.01+.98*u,(2.+clamp(v+foam,.096,.98))/3.),min(blur,2.)).rgb:vec3(0.);
 col=mix(col,waterfall,scene.x);
 col=mix(col,cold,scene.y);
 col=mix(col,dusk,scene.z);
 col=mix(col*.38+vec3(.013,.31,.33),col,shore);
 return mix(col,vec3(.31,.56,.85),smoothstep(.432,.754,y));}
void main(){
 if(passId==2){
  if(kind==2&&foliage(uv).a<.43)discard;
  color=vec4(vec3(gl_FragCoord.z),1.);return;
 }
 if(passId==1&&kind!=9&&p.y<car.y+dot(p.xz-car.xz,grade)-.08)discard;
 vec3 v=normalize(eye-p),n=normalize(cross(dFdx(p),dFdy(p)));
 if((kind==4||kind==5)&&dot(smoothNormal,smoothNormal)>.01)n=normalize(smoothNormal);
 if(dot(n,v)<0.)n=-n;
 float d=length(eye-p);vec3 r=reflect(-v,n);
 vec3 sun=normalize(sunRay);float lit=max(0.,dot(n,sun))*(1.-.31*airFX.x),f=pow(1.-clamp(dot(n,v),0.,1.),3.);
 vec3 col=c*(mix(vec3(.37,.45,.61),vec3(.72,.73,.69),clamp(n.y*.5+.5,0.,1.))+lit*vec3(.55,.44,.31));
 vec2 g=p.xz;
 if(kind==11){
  float rim=pow(1.-abs(dot(n,v)),2.);
  vec3 metal=c;
  if(uv.x<-.35){
   vec2 grid=vec2(uv.x*8.,uv.y*2.54648);
   grid.x+=.5*mod(floor(grid.y),2.);
   vec2 cell=fract(grid)-.5;
   float edge=abs(cell.x+.82*cell.y*cell.y-.23);
   metal*=1.-.32*(1.-smoothstep(.01,.115,edge));
  }
  metal+=vec3(1.,.72,.26)*.105*D_GGX(.24,max(dot(n,normalize(v+sun)),0.));
  color=vec4(metal*(.5+.68*lit+.18*showLight.z)+vec3(1.,.69,.24)*(.36*rim+.8*pow(max(dot(r,sun),0.),18.)),1.);
  return;
 }
 if(kind==10){
   float streak=pow(max(0.,1.-abs(r.y-.58)),24.);
   float ripple=noise(vec2(p.x+p.z,p.y)*vec2(.31,1.6)+time*.44);
   color=vec4(.36,.85,1.,(.025+.105*f+.15*streak*ripple)*(1.-smoothstep(30.,140.,d)));
   return;
 }
 if(kind==9){
   vec3 skyCol=env(-v,0.);
   if(district.x>=0.){color=vec4(skyGrade(skyCol*(1.-.32*rain)),1.);return;}
   float haze=exp(-abs(v.y)*14.);
   skyCol=mix(skyCol,vec3(.89,.80,.69),.105*haze);
   float halo=pow(max(dot(-v,normalize(sunRay)),0.),17.);
   float altitude=clamp(-v.y,0.,1.);
   vec3 atmosphere=mix(vec3(.99,.56,.39),vec3(.24,.29,.49),smoothstep(0.,.32,altitude));
   atmosphere=mix(atmosphere,vec3(.045,.075,.18),smoothstep(.30,.85,altitude));
   skyCol=mix(skyCol,atmosphere,(province>.5?.04:.16)*(1.-rain)*(1.-night));
   float band=exp(-abs(v.y)*19.);
   skyCol+=vec3(.30,.19,.12)*band*(1.-rain*.75)*(1.-night);
   skyCol+=vec3(.24,.17,.09)*halo*(1.-rain);
   skyCol+=mix(vec3(.16,.10,.045),vec3(.04,.19,.22),nitro*.65)*pow(halo,2.)*(1.-rain*.7);
   skyCol=mix(skyCol,skyCol*vec3(.97,1.01,1.04),velocity*.08+nitro*.08);
   skyCol*=mix(vec3(1.),vec3(.46,.59,.71),rain);
   if(night>.0){
    float altitude=max(0.,-v.y);
    vec3 blue=vec3(.012,.034,.098)+vec3(.064,.153,.17)*exp(-2.9*altitude);
    skyCol=province>1.5&&province<2.5?skyCol*.91:blue+skyCol*vec3(.165,.29,.48);
    skyCol+=vec3(.18,.3,.42)*halo;
    if(province>2.5){
     float a=atan(v.x,v.z),t=time*.11;
     float curtain=.059+.028*sin(a*6.+t)+.015*cos(13.*a-t);
     float y=altitude-curtain;
     float rays=.62+.38*noise(vec2(a*85.+sin(t),t));
     float glow=exp(-abs(y)*21.)*smoothstep(-.018,.012,y)*rays;
     vec3 hue=mix(vec3(.09,.93,.64),vec3(.53,.32,1.),smoothstep(.0,.09,y));
     float st=step(.997,h(floor(vec2(a,altitude)*360.)))*smoothstep(.052,.15,altitude);
     skyCol=skyCol*vec3(.58,.69,.8)+glow*hue*1.32+vec3(.57,.79,.9)*st;
    }
   }
   if(province>.5&&province<1.5&&night<.5){
    vec3 sunAxis=normalize(sunRay);
    vec3 delta=-v-sunAxis;
    float d2=dot(delta,delta),visibility=(1.-rain*.82);
    vec3 glow=vec3(1.,.405,.104)*(.38*exp(-d2*23.)+.9*exp(-d2*395.));
    glow+=vec3(1.,.94,.67)*(1.-smoothstep(.017,.019,sqrt(d2)));
    glow+=vec3(.27,.124,.04)*exp(-abs(delta.y)*265.-d2*68.);
    skyCol+=glow*visibility;
   }
   color=vec4(skyGrade(skyCol),1);return;
 }
 vec3 sd=p-car;
 float occlusion=1.;
 float shad=0.;
 if(passId==0&&(kind==0||kind==1||kind==4||kind==5))
  shad=(1.-visibility(sd,n))*(1.-night*.89)*(1.-rain*.74)*(1.-scene.w);
 if(kind==2){
  vec4 leaf=foliage(uv);if(leaf.a<.4)discard;
  float canopy=fract(uv.y*2.);
  float brightness=dot(leaf.rgb,vec3(.29,.57,.14));
  if(biome==1.&&uv.x>.5&&uv.y>.5){
   float flowers=smoothstep(.10,.38,canopy)*smoothstep(.03,.19,leaf.r-leaf.b);
   leaf.rgb=mix(leaf.rgb,vec3(1.,.69,.79)*(.37+1.31*brightness)+vec3(.0,.11,.12)*smoothstep(.41,.85,brightness),flowers);
  }
  if(biome==2.){
   float frost=smoothstep(.05,.43,canopy)*smoothstep(.08,.36,brightness);
   leaf.rgb=mix(leaf.rgb,vec3(.80,.90,1.)*(.48+.91*brightness),frost);
  }
  float backlight=pow(max(dot(-v,sun),0.),4.)*(1.-rain)*(1.-night);
  col=leaf.rgb*c*(.66+.52*canopy+.09*noise(p.xy*.68)+.24*backlight);
 }
 if(kind==1){
  vec2 faceUV=abs(n.y)>.7?g:vec2(abs(n.x)>.7?p.z:p.x,p.y);
  float detail=texture(masonryTex,faceUV*.22).r;
  col*=.66+.24*noise(g*2.1)+.36*(detail-.4)+.075*h(floor(g*71.));
  if(biome==2.&&c.b>.83&&c.r>.68)col=mix(col,vec3(.89,.94,.98)*(.78+.25*detail),.54);
  if(c.g>c.r*.91&&c.r<.55)col=mix(col,vec3(.34,.19,.055),.31*noise(g*8.));
  col*=mix(vec3(1.),vec3(.4,.48,.62),shad);
 }
 if(kind==0){
  float grain=(h(floor(g*91.))-.5)*clamp(1.-d/27.,0.,1.);
  float wet=smoothstep(.34,.86,.65*noise(g*.58)+.35*noise(g*2.9)+.22*grain+rain*.16);
  // The 36 km route has a separate rain control. Keep dry asphalt matte so
  // broad procedural puddle masks do not read as brown, glossy patches.
  vec2 roadUV=g*.171;
  vec3 gravel=texture(asphaltTex,roadUV).rgb;
  float rough=texture(roughTex,roadUV).r;
  wet*=mix(.075+.13*night,.94,rain);
  wet=clamp(wet+rain*(.23-.19*rough),0.,.94);
  float detailFade=1.-smoothstep(7.,43.,d);
  if(quality>.8&&d<43.){
   vec2 slope=texture(normalTex,roadUV).rg*2.-1.;
   r.xz+=slope*.054*detailFade;
   r.y+=dot(slope,vec2(.09,.06))*detailFade;
  }
  float sh=.73+.27*smoothstep(.24,.55,noise(g*.32)*.67+.33*noise(g*2.1));
  col*=vec3(.58+.10*noise(g*1.8)+.05*grain)+(.38+detailFade*.18)*gravel;
  if(c.r>.58)col*=1.15;
  col+=vec3(.036,.045,.058)*(1.-rough)*detailFade*(1.-shad);
  if(quality>.8&&d<36.&&c.r<.4){
   float fade=1.-smoothstep(8.,36.,d);
   float aggregate=snoise(g*22.)*.045+snoise(g*4.2)*.035;
   col*=1.+aggregate*fade;
   col+=vec3(.98,.82,.63)*D_GGX(mix(.42,.15,wet),max(0.,dot(n,normalize(v+sun))))*.035*lit*(1.-shad)*fade;
  }
  float streak=noise(g*vec2(.8,7.5));
  col*=1.+(streak-.5)*(.08+.045*velocity)*quality;
  r.y+=grain*.033;
  col=mix(col,env(r,4.6-wet*3.1),(.02+.24*wet)*(.22+f*.78)*(1.-c.r*.58))*sh;
  vec2 screen=gl_FragCoord.xy/res;
  float ripple=(noise(g*vec2(14.,32.))-.5)*.023+grain*.014;
  vec2 ruv=clamp(screen+vec2(ripple*.17,ripple),.001,.999);
  // Wet surfaces smear the mirror vertically; dry ones stay a single tap.
  float smear=.004+.030*wet;
  vec3 reflection=passId==0&&useMirror>.5
   ?texture(mirror,ruv).rgb*.62+texture(mirror,clamp(ruv+vec2(0.,smear),.001,.999)).rgb*.38
   :vec3(0.);
  reflection*=mix(vec3(.92,.97,1.),vec3(1.),.55);
  float spec=mix(.023,.67,wet)*(.46+f*.54)*(1.-smoothstep(.34,.65,c.r));
  spec=clamp(spec*(1.+.55*rain),0.,.92);
  col=mix(col*mix(vec3(1.1,1.03,.97),vec3(.44,.53,.69),shad),reflection,spec*useMirror*(1.-smoothstep(21.,40.,d)));
  col+=vec3(1.,.64,.23)*pow(max(dot(r,sun),0.),14.)*wet*.48*(1.-shad);
  vec2 dp=g-car.xz;
  vec2 local=vec2(dot(dp,vec2(rot.y,-rot.x)),dot(dp,rot));
  vec2 tyre=vec2(abs(local.x),local.y);
  float track=min(length((tyre-axles.xy)/vec2(.22,.32)),length((tyre-axles.zw)/vec2(.24,.36)));
  float contact=exp(-track*track*1.2);
  vec2 shell=max(abs(local)-vec2(.44,1.25),0.);
  float under=1.-smoothstep(.08,1.1,length(shell/vec2(.81,1.26)));
  occlusion=1.-shadeOn*(.76*under+.89*contact*(1.-.76*under));
  col*=1.-.68*max(underCar(g,trafficA),underCar(g,trafficB));
  float taillight=exp(-abs(abs(local.x)-.71)*3.3-abs(local.y+3.08)*1.18)*(.085+brake*.65)*(wet+.09+night*.28+scene.w*.35);
  col+=vec3(.94,.045,.006)*taillight;
  col+=vec3(.07,.77,1.45)*nitro*exp(-abs(abs(local.x)-tailpipes.x)*3.5-abs(local.y+tailpipes.y)*1.3);
 }
 if(kind==3){
  if(district.w>.99)discard;
  float wave=noise(g*vec2(1.2,5.1)+time*.34)-.5;
  if(district.x>=0.&&quality>.8){
   float swell=snoise(g*vec2(.14,.47)+vec2(.26,-.18)*time);
   wave+=.34*swell;
   r.z+=.019*swell;
  }
  wave+=.32*(noise(g*vec2(2.,24.)-time*.68)-.5);
  r.y+=wave*.028;
  r.x+=wave*.017;
  col=mix(vec3(.007,.49,.49),env(r,2.25),.10+.54*f)+wave*.067;
  if(district.x>=0.)col=env(r,1.25)*vec3(.65,.73,.82)+wave*.07;
  col+=vec3(.86,.91,.92)*smoothstep(.31,.56,wave)*.17;
 }
 if(kind>=4&&kind<=8){
  vec3 ref=mix(vec3(.105,.141,.19),env(r,2.3),smoothstep(-.25,.04,r.y));
  col+=pow(max(dot(sun,r),0.),105.)*.9;
  if(kind==4||kind==5){
   vec2 delta=p.xz-car.xz;
   float x=dot(delta,vec2(rot.y,-rot.x)),z=dot(delta,rot),y=p.y-car.y-dot(delta,grade);
   r.x+=x*.28;
   vec3 sheen=env(normalize(vec3(r.x,r.y*.35+.067+sin(6.*x+z)*.045,r.z)),1.1);
   float line=pow(1.-abs(sin(y*6.9+x*x*.45+z*.32)),6.);
   if(kind==4){
    col=paint*(.77+.47*lit+.12*abs(n.x))*(1.-.67*shad);
    col+=sheen*(.062+.38*f+line*.09)+vec3(.08,.085,.096)*smoothstep(.68,.87,y);
    col+=vec3(.4,.56,.72)*pow(f,2.)*.26;
    col+=vec3(1.,.78,.54)*pow(max(dot(r,sun),0.),64.)*.24;
    col+=vec3(.025,.25,.4)*nitro*smoothstep(.42,.84,f);
    if(dot(smoothNormal,smoothNormal)<.01&&z< -2.28&&y<.729&&abs(x)<.929-.21*max(.55-y,0.))col=vec3(.052,.059,.077)+.045*sheen;
    if(z< -2.20&&y<.315)col*=.23;
   }else col=vec3(.033,.066,.09)+.48*sheen;
  }

  if(kind==6||kind==8)col+=ref*(.035+.17*f);
  if(kind==7)col=vec3(1.,.035+.08*brake,.018+.04*brake)*(1.+.28*brake);
  if(kind==6&&c.r>.84&&c.g>.90&&c.b>.94)col=vec3(.83,.94,1.)*(1.+.16*max(night,scene.w));
 }
 if(kind==2&&biome!=2.)col=mix(col,mix(vec3(.087,.155,.182),vec3(.91,.95,1.),smoothstep(.21,.71,col.g)),scene.y*.8);
 if(kind==1&&c.g>.8&&c.b>.72&&scene.w>.25)col=vec3(.94,1.,1.);
 float fog=clamp((d-42.)/275.+exp(-abs(p.y-car.y)*.08)*smoothstep(70.,320.,d)*.12,0.,.85)*(1.-scene.w);
 // 远山与云层在高处，不吃地面雾：越高的远景雾越薄，山脊/云层保持通透。
 fog*=mix(1.,.52,smoothstep(24.,150.,p.y-car.y));
 if(kind!=7){
  col*=mix(vec3(1.),vec3(.58,.74,.91),rain);
  col*=mix(vec3(1.),vec3(1.16,.68,.58),scene.z);
  col*=mix(vec3(1.),vec3(.87,.99,1.11),scene.y);
 }
 float dark=max(night,scene.w);
 if(kind!=7){
   col*=mix(vec3(1.),kind>=4?vec3(.66,.73,.93):vec3(.194,.285,.49),night*(1.-scene.w));
 }
 if(kind==0){
   vec2 q=p.xz-car.xz;
   float x=dot(q,vec2(rot.y,-rot.x)),z=dot(q,rot);
   float cone=1.-smoothstep(.1,1.,abs(abs(x)-1.05)/max(1.45,1.55+.152*z));
   cone*=smoothstep(1.6,3.8,z)*(1.-smoothstep(9.,33.,z));
   if(passId==0&&z<38.){
    float s=abs(x),rough=.58+.46*noise(g*vec2(12.,2.2));
    float reflected=exp(-abs(s-4.45)*.71)*rough;
    if(province>1.5&&province<2.5||scene.w>.01){
     vec3 paint=x>0.?vec3(.97,.075,.55):vec3(.025,.72,1.);
     col+=paint*reflected*(.26+.22*rain)*max(dark,scene.w);
    }
    if(province>2.5)col+=vec3(.045,.153,.16)*reflected*(.5+night);
    if(province>.5&&province<1.5&&night<.5){
     float gleam=pow(max(0.,dot(normalize(r.xz),sunset)),64.);
     col+=vec3(.91,.32,.08)*rough*gleam*(.15+.28*rain);
    }
    if(nitro>.015&&z<1.5){
     float jet=exp(-abs(s-tailpipes.x)*2.9-abs(z+3.26)*.86);
     col+=nitro*rough*vec3(.01,.65,1.33)*(jet+.42*exp(-abs(s-1.08)*4.8-abs(z+2.64)*.7));
    }
   }
   col+=vec3(.43,.53,.59)*cone*max(dark,max(.44*rain,.43*scene.z))*(.67+.39*noise(g*2.6));
 }
 if(kind==0&&scene.w>0.){
   vec2 q=p.xz-car.xz;
   float x=dot(q,vec2(rot.y,-rot.x)),z=dot(q,rot);
   col+=scene.w*(mix(vec3(.055,.52,.82),vec3(.74,.08,.39),smoothstep(.0,3.,x))*exp(-abs(abs(x)-4.8)*.92)+vec3(.165,.225,.29)*exp(-abs(x)*.37-abs(z-9.)*.093));
 }
 if(kind==1){
   if(province>1.5&&province<2.5&&abs(c.b-.3333)<.003&&abs(c.r-.1608)<.003){
    vec2 grid=vec2(abs(n.x)>abs(n.z)?p.z:p.x,p.y)*vec2(.84,.67);
    vec2 cell=abs(fract(grid)-.5);
    float variance=h(floor(grid));
    float windowMask=(1.-smoothstep(.21,.33,cell.x))*(1.-smoothstep(.12,.21,cell.y));
    vec3 tint=mix(vec3(.14,.51,.92),vec3(1.,.61,.27),step(.81,variance));
    col+=tint*windowMask*smoothstep(.52,.83,variance)*.86;
    col+=vec3(.045,.10,.22)*smoothstep(1.,30.,p.y-car.y);
   }
   if(c.g>.76&&c.r<.28)col=vec3(.11,.89,1.);
   if(c.r>.96&&c.g>.61&&c.b<.63)col=mix(c,vec3(1.,.74,.18),.18);
   if(c.r>.93&&c.g>.87&&c.b>.68)col=vec3(1.,.98,.83);
   if(c.r>.92&&c.g<.82&&c.b>.91)col=vec3(1.,.23,.76);
   if(c.g>.87&&c.b>.93&&c.r<.27)col=vec3(.12,.89,1.);
   if(province>2.5&&c.r>.76&&c.b>.87)col+=night*vec3(.064,.146,.21);
 }
 if(kind==0&&c.r>.87)col+=c*.28*dark;
 if(kind==2&&night>.0)col+=vec3(.012,.034,.057);

 if(province>.5&&province<1.5&&kind<4)col*=vec3(1.23,.91,.78);
 if(province>1.5&&province<2.5&&kind==1&&c.g>.74)col=c*1.23;
 if(kind==3)col=mix(col,vec3(.16,.54,.61),.29*smoothstep(90.,490.,d));
 else if(fog>0.){
  vec3 veil=mix(env(-v,3.)*mix(vec3(1.),vec3(.46,.59,.71),rain),vec3(.075,.175,.265),night);
  vec3 hazeTint=mix(vec3(.77,.84,.89),vec3(.085,.15,.24),night);
  veil=mix(veil,hazeTint,.26+.21*rain);
  col=mix(col,veil,fog*.90);
 }
 if(province>2.5&&kind==1)col*=mix(vec3(.81,.9,.98),vec3(.32,.54,.72),night);
 if(kind!=7)col=mix(col,mix(vec3(.7,.78,.81),vec3(.12,.28,.37),night),smoothstep(18.,132.,d)*(.12+rain*.18)*(1.-scene.w));
 if(district.x>=0.){
  if(kind==1&&uv.x<0.){
   vec2 tile=vec2((-uv.x-1.)*.57,(uv.y-4.)/3.25);
   vec2 q=fract(tile);
   float cell=h(floor(tile)+floor(c.xz*83.));
   vec2 edge=min(q,1.-q);
   vec2 aa=clamp(fwidth(tile)*.5,.009,.22);
   vec2 mask=smoothstep(vec2(.045,.115)-aa,vec2(.045,.115)+aa,edge);
   float pane=mask.x*mask.y;
   float reveal=smoothstep(.07,.21,q.x)*smoothstep(.14,.36,1.-q.y);
   float row=h(vec2(floor(tile.y),3.));
   vec3 wall=vec3(.113,.139,.177)*(.76+.47*lit);
   vec3 glass=vec3(.042,.085,.132)+vec3(.08,.13,.17)*f;
   if(passId==0&&d<145.)glass+=env(r,1.7)*(.15+.25*f)*(1.-smoothstep(95.,145.,d));
   float blinds=.85+.15*cos(q.y*38.)*(1.-smoothstep(25.,65.,d));
   vec3 lamp=mix(vec3(.49,.73,.99),vec3(1.,.68,.34),smoothstep(.23,.87,row));
   glass+=lamp*blinds*smoothstep(.57,.71,cell+.16*(row-.5))*(.42+.46*reveal);
   col=mix(wall,glass,pane)+vec3(.07,.09,.12)*(1.-smoothstep(.01,.055,q.x));
  }
  if(kind==1&&c.r>1.5)col=(c-vec3(2.,0.,0.))*1.32;
  if(kind==1&&uv.x==0.&&d<155.){
   vec2 st=vec2(abs(n.x)>abs(n.z)?p.z:p.x,p.y);
   if(distance(c,vec3(133,117,99)/255.)<.003){
    vec2 brick=st*vec2(1.3,2.95);brick.x+=.5*mod(floor(brick.y),2.);
    col*=.68+.29*h(floor(brick))+.23*noise(st*9.);
    col+=.097*(1.-smoothstep(.014,.072,min(fract(brick.x),fract(brick.y))));
   }
   if(distance(c,vec3(35,66,68)/255.)<.003){
    float rib=sin(dot(p.xz,vec2(n.z,-n.x))*28.);
    col*=.93+.37*rib+.17*sin(p.y*39.);
    col+=vec3(.12,.18,.14)*pow(max(rib,0.),8.);
   }
   if(distance(c,vec3(757,146,44)/255.)<.003&&abs(n.y)<.35){
    vec2 lattice=fract(st*vec2(3.7,2.7));
    col*=.36+.64*smoothstep(.04,.11,min(lattice.x,lattice.y));
   }
  }
  if(showLight.x>0.&&kind<4){
   if(c.r<1.5)col*=mix(vec3(1.),vec3(.44,.45,.63),showLight.y);
   col+=vec3(.12,.067,.024)*showLight.z;
  }
  if(kind==1&&uv.x>0.){
   float glint=pow(max(0.,dot(r,normalize(vec3(.3,1.,.21)))),16.);
   float shaft=.5+.5*sin(p.x*1.6+p.z*.9+time*1.4+sin(p.z*2.-time));
   col=c*(.65+.33*lit+.16*shaft)+vec3(.35,.76,.97)*(.24*f+.28*glint);
   col=mix(col,vec3(.015,.32,.61),smoothstep(11.,65.,d));
  }
  if(kind==1&&d>105.&&district.w<1.&&(uv.x<0.||c.r>1.5)){
   col=mix(col,env(-v,1.8),smoothstep(105.,305.,d));
  }
  if(kind==1&&c.r>=4.){
   vec3 bulb=c-vec3(4.,0.,0.);
   float sheen=pow(max(dot(n,normalize(v+sun)),0.),18.);
   vec3 tower=bulb*(.76+.32*lit+.19*f)+vec3(.26,.31,.39)*sheen;
   col=mix(tower,env(-v,2.),smoothstep(235.,390.,d));
  }
  if(kind==0&&district.x<2.)col*=vec3(.68,.73,.96);
  if(district.w>0.&&kind!=7){
   float beam=pow(.5+.5*sin(g.x*1.2+g.y*.8+time+3.*noise(g*.43-time*.3)),6.);
   if(kind==0)col+=vec3(.005,.16,.29)*beam;
   col=mix(col,col*vec3(.48,.86,1.12)+vec3(.0,.055,.13),district.w);
   col=mix(col,vec3(.012,.22,.47),district.w*smoothstep(28.,185.,d));
  }
 }
 if(alley>0.){
  if(kind==2&&uv.x>1.5)col*=vec3(1.12,.91,.68);
  if(kind==1&&distance(c,vec3(113,83,54)/255.)<.004){
   vec2 barkUV=vec2(dot(g,vec2(.81,.58))*4.,p.y*1.8);
   float barkMask=snoise(barkUV)+.35*snoise(barkUV*3.);
   col=mix(col,vec3(.72,.62,.44)*(.47+.62*lit),.64*smoothstep(.12,.31,barkMask));
  }
  vec3 warm=col*vec3(1.12,.96,.75);
  if(kind==0){

   float sunPatch=smoothstep(.48,.72,.55*noise(g*.61)+.30*noise(g*2.1)+.15*noise(g*5.));
   warm=warm*.92+vec3(.045,.027,.014)+vec3(.24,.15,.064)*sunPatch*(1.-.6*shad);
  }
  float mist=.46*smoothstep(17.,155.,d)+.07;
  col=mix(col,mix(warm,vec3(1.,.73,.32),mist),alley*(1.-.5*rain));
 }
 // Apply contact after tunnel caustics, reflected road strips and underpass fill.
 if(kind==0)col*=occlusion;
 if(kind>=4&&kind<=8)col*=1.-.21*smoothstep(.78,1.,1.-(p.y-car.y));
 col*=mix(vec3(1.),vec3(.90,.945,1.01),airFX.x*(1.-.7*night));
 vec3 airTint=mix(vec3(.65,.704,.753),vec3(.09,.13,.19),night);
 col=mix(col,airTint,airFX.y*smoothstep(30.,168.-64.*airFX.y,d));
 col=mix(col,clamp(col,0.,1.)*clamp(col,0.,1.)*(3.-2.*clamp(col,0.,1.)),.065);
 color=vec4(col,1.);
}`
function renderer(groups,trees,range){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:false})
 if(!gl)return null
 let prog=gl.createProgram()
 for(let [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  let s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(prog,s)
 }
 gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
 gl.useProgram(prog);gl.enable(gl.DEPTH_TEST);gl.clearColor(.4,.64,.86,1)
 let u={};for(let name of 'airFX sunRay snap shadowSize shadeOn axles useMirror biome asphaltTex normalTex roughTex masonryTex flight flightAxis alley planeTex festivalTex showLight roadAxis cityTex reefTex district eye dir rot scale car grade wheel spin steer time brake grove sky kind mirror sunmap res passId scene rain paint vistas night nitro velocity quality province sunset trafficA trafficB tailpipes'.split(' '))u[name]=gl.getUniformLocation(prog,name)
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true)
 ;[trees,range,vistas].forEach((image,i)=>{
  gl.activeTexture(gl.TEXTURE0+(i===2?4:i));gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.generateMipmap(gl.TEXTURE_2D)
  gl.uniform1i(i===2?u.vistas:i?u.sky:u.grove,i===2?4:i)
 })
 for(const [unit,name,image] of [[7,'cityTex',cityAtlas],[8,'reefTex',reefAtlas],[9,'planeTex',planeTree]]){
  gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE)
  gl.uniform1i(u[name],unit)
 }
 // Units 0–10 hold the original scene. Use mipmapped material maps, including WebGL restore.
 const af=gl.getExtension('EXT_texture_filter_anisotropic')
 ;['asphaltTex','normalTex','roughTex','masonryTex'].forEach((name,i)=>{
  const unit=11+i
  gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  if(roadMaterials[i])gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,roadMaterials[i])
  else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(i===1?[128,128,255,255]:[90,90,90,255]))
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  if(af&&i===0)gl.texParameterf(gl.TEXTURE_2D,af.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(af.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
  gl.uniform1i(u[name],unit)
 })
 let longBuffer=null,uploaded=-1,allocated=false
 const festivalTex=gl.createTexture()
 gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D,festivalTex)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
 gl.uniform1i(u.festivalTex,10)
 function compile({xyz,colors,normals,motion,walls},kind){
  const vao=gl.createVertexArray();gl.bindVertexArray(vao)
  const count=xyz.length/3,stride=motion?.data.length?11:8,out=new Float32Array(count*stride)
  for(let i=0;i<count;i++){
   let k=i*stride,j=i-i%3
   out[k]=xyz[3*i];out[k+1]=xyz[3*i+1];out[k+2]=xyz[3*i+2]
   for(let l=0;l<3;l++)out[k+3+l]=colors[j+(kind==2?1:l)]/255
   if(motion&&i>=motion.start){const start=(i-motion.start)*5;for(let t=0;t<5;t++)out[k+6+t]=motion.data[start+t]}
   if(kind==2&&colors[j]===4){out[k+6]=2+[0,1,1,0,1,0][i%6];out[k+7]=[0,0,1,0,1,1][i%6]}
   else if(kind==2){let cell=colors[j];out[k+6]=(cell%2)*.5+.01+[0,1,1,0,1,0][i%6]*.48;out[k+7]=(1-(cell>>1))*.5+.009+[0,0,1,0,1,1][i%6]*.479}
  }
  if(walls)for(const [start,uv] of walls){
   let k=start
   for(const j of [0,2,4,0,4,6]){out[k*stride+6]=uv[j];out[k*stride+7]=uv[j+1];k++}
  }
  let buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,out,gl.STATIC_DRAW)
  if(stride===11){gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,3,gl.FLOAT,false,44,32)}
  for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i==2?2:3,gl.FLOAT,false,stride*4,i*12)}
  let normalBuffer
  if(normals){
   normalBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,normalBuffer)
   gl.bufferData(gl.ARRAY_BUFFER,normals,gl.STATIC_DRAW)
   gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,3,gl.FLOAT,false,0,0)
  }
  return {vao,count,buffer,normalBuffer}
 }
 groups[3]={xyz:[-1050,0,-1050,-1050,0,1050,1050,0,1050,-1050,0,-1050,1050,0,1050,1050,0,-1050],colors:[0,0,0,0,0,0]}
 const buffers=groups.map((data,k)=>k<3?null:compile(data,k))
 const playerBuffers=garage.vehicles.map(v=>v.groups.map((data,k)=>k>=4?compile(data,k):null))
 const byGap=(a,b)=>a.gap-b.gap
 const chunks=new Map(),local=new Array(8),near=[],sceneData=air.subarray(0,4)
 let drawnRegion=-1,centerPart=-1,lastEpoch=-1
 function release(meshes){
  for(const b of meshes){gl.deleteBuffer(b.buffer);if(b.normalBuffer)gl.deleteBuffer(b.normalBuffer);gl.deleteVertexArray(b.vao)}
 }
 let pending=null,terrainTier=-1
 function storeChunk(n,parts,ms){
  chunks.set(n,parts);chunkStats.created++
  chunkStats.peak=max(chunks.size,chunkStats.peak)
  if(chunkStats.ms.length>=256)chunkStats.ms.shift()
  chunkStats.ms.push(+ms.toFixed(2))
 }
 function localMeshes(){
  if(terrainTier!==visual.tier){
   if(pending){release(pending.parts);pending=null}
   terrainTier=visual.tier;lastEpoch=-1
  }
  if(chunkEpoch!==lastEpoch){   // 换地图：块 id 与块长度都变了，整体作废
   for(const meshes of chunks.values())release(meshes)
   chunkStats.released+=chunks.size;chunks.clear();lastEpoch=chunkEpoch;centerPart=-1;drawnRegion=-2
  }
  const center=Math.floor(idx/50)
  if(drawnRegion!==region){
   for(const meshes of chunks.values())release(meshes)
   chunkStats.released+=chunks.size;chunks.clear();centerPart=-1
   if(drawnRegion!==-1||region){
    gl.activeTexture(gl.TEXTURE1)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,regionSky(range))
    gl.generateMipmap(gl.TEXTURE_2D)
   }
   const fwd=road(0)
   gl.uniform1f(u.biome,MAP.id==='fuji'?1:MAP.id==='xueling'?2:0)
   const bias=MAP.id==='fuji'?.08:.22
   gl.uniform2f(u.sunset,fwd[0]-bias*fwd[1],fwd[1]+bias*fwd[0])
   drawnRegion=region;gl.uniform1f(u.province,region)
  }
  const back=SAMPLE_M===4?2:3,front=SAMPLE_M===4?2:4
  local.length=back+front+1
  // Prepare the next slab in small deterministic steps; never draw partial geometry.
  const next=(center+front+1)%CHUNKS
  if(pending&&(pending.n!==next||pending.epoch!==chunkEpoch||pending.region!==region)){
   release(pending.parts);pending=null
  }
  if(center!==centerPart){
   centerPart=center
   for(const key of chunks.keys())if((key-center+back+CHUNKS)%CHUNKS>=local.length){
    release(chunks.get(key));chunks.delete(key);chunkStats.released++
   }
   for(let j=-back;j<=front;j++){
    const n=(center+j+CHUNKS)%CHUNKS
    if(!chunks.has(n)){
     const t0=performance.now()
     storeChunk(n,landscape(n).filter((m,i)=>i<3||m.xyz.length).map(compile),performance.now()-t0)
    }
    local[j+back]=chunks.get(n)
   }
  }
  if(idx%50>=9&&!chunks.has(next)){
   if(!pending)pending={n:next,epoch:chunkEpoch,region,job:buildLandscape(next),parts:[],ms:0}
   const t0=performance.now()
   if(!pending.meshes){
    const r=pending.job.next()
    if(r.done)pending.meshes=r.value.filter((m,i)=>i<3||m.xyz.length)
   }else{
    const k=pending.parts.length
    pending.parts.push(compile(pending.meshes[k],k))
   }
   pending.ms+=performance.now()-t0
   if(pending.meshes&&pending.parts.length===pending.meshes.length){
    storeChunk(next,pending.parts,pending.ms);pending=null
   }
  }
  return local
 }
 function target(unit,w,h){
  const fb=gl.createFramebuffer(),tex=gl.createTexture(),z=gl.createRenderbuffer()
  gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  for(let p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE)
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0)
  gl.bindRenderbuffer(gl.RENDERBUFFER,z);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,z)
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('FBO')
  return {fb,w,h,tex}
 }
 const updateClimate=createClimateFX()
 let trails=null
 effects.pool=false
 try{trails=createTrailFX(gl,prog)}catch(err){gl.useProgram(prog);console.warn(err)}
 let optics=null
 try{optics=createOptics(gl,prog)}catch(err){gl.useProgram(prog);console.warn(err)}
 const silver=target(2,576,288)
 let shadowWidth=0,shadowFB=gl.createFramebuffer(),shadowTex=gl.createTexture(),probe
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,shadowTex)
 for(let p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.NEAREST)
 for(let p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE)
 function resizeShadow(){
  const w=visual.shadowPx[visual.tier]
  if(w===shadowWidth)return
  shadowWidth=w
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,shadowTex)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,w,w,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
  gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFB)
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadowTex,0)
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)
 }
 resizeShadow()
 // Alpha-tested foliage and depth use small variants. Neither executes the road shading path.
 const shadow=visual.configure(gl,gl.createProgram(),vertex,fragment.slice(0,fragment.indexOf('uniform sampler2D sky'))+
  'in vec2 uv; uniform highp int kind; void main(){if(kind==2&&foliage(uv).a<.49)discard;}')
 const variants={}
 for(const k of [0,1,2,3,9]){
  const code=fragment.replace('uniform highp int kind,passId;', 'const int kind='+k+';uniform highp int passId;')
  variants[k]=visual.configure(gl,gl.createProgram(),vertex,code)
 }
 try{probe=sceneProbe(gl,vertex,fragment);car3d.attach(gl,prog)}catch(e){console.warn('车辆扩展未启用',e)}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null)
 let display,sky,fwd,weatherFX
 function setup(u){
  gl.uniform1i(u.asphaltTex,11);gl.uniform1i(u.normalTex,12);gl.uniform1i(u.roughTex,13);gl.uniform1i(u.masonryTex,14)
  gl.uniform1f(u.biome,MAP.id==='fuji'?1:MAP.id==='xueling'?2:0)
  const bias=MAP.id==='fuji'?.08:.22
  gl.uniform1i(u.grove,0);gl.uniform1i(u.planeTex,9);gl.uniform1i(u.cityTex,7);gl.uniform1i(u.reefTex,8)
  gl.uniform1i(u.festivalTex,10);gl.uniform1i(u.sky,1);gl.uniform1i(u.vistas,4)
  gl.uniform3f(u.showLight,display?1:0,fest.dark,fest.flash)
  gl.uniform1f(u.alley,MAP.id==='jiuzhou'?clamp(min((idx/N-.6)*300,(2/3-idx/N)*300),0,1):0)
  gl.uniform2f(u.roadAxis,road(idx)[0],road(idx)[1]);gl.uniform4f(u.district,...cities.view(idx),sky[3])
  gl.uniform1f(u.night,+nightRoad());gl.uniform1f(u.nitro,force);gl.uniform1f(u.province,region)
  gl.uniform2f(u.sunset,fwd[0]-bias*fwd[1],fwd[1]+bias*fwd[0])
  gl.uniform4fv(u.scene,sceneData);gl.uniform1f(u.rain,weatherFX.rain)
  if(u.roadWet)gl.uniform1f(u.roadWet,weatherFX.wet)
  if(u.airFX)gl.uniform2f(u.airFX,weatherFX.cover,weatherFX.mist)
  gl.uniform3f(u.car,X,Y,Z);gl.uniform2fv(u.grade,gradient)
  gl.uniform1f(u.time,stamp);gl.uniform1f(u.velocity,clamp(abs(speed)/55,0,1))
  gl.uniform1f(u.quality,visual.post?(stretch>.75?1:.35):0)
  gl.uniform2f(u.res,canvas.width,canvas.height)
  visual.uniforms(gl,u)
 }
 let stamp=0
 return (cam,t)=>{
  visual.calls=0;visual.faces=0;visual.frame++
  gl.useProgram(prog)
  const local=localMeshes();local.sky=buffers[9];sky=climate(idx);fwd=road(0);stamp=t
  weatherFX=updateClimate(sky,cam,t)
  const mid=SAMPLE_M===4?2:3
  const hero=!!probe&&car3d.begin()
  resizeShadow();visual.updateSun(shadowWidth)
  display=fest.frame(t)
  if(display&&uploaded!==fest.stamp){
   uploaded=fest.stamp
   gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D,festivalTex)
   if(allocated)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,display)
   else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,display);allocated=true}
  }
  const widen=1-.025*clamp(abs(speed)/55,0,1)-.025*force
  const sy=cam.scale*widen,sx=sy*canvas.height/canvas.width
  function cameraUniforms(loc){
   gl.uniform3fv(loc.eye,cam.eye);gl.uniform3fv(loc.dir,cam.dir);gl.uniform2f(loc.scale,sx,sy)
  }
  const env=hero?probe.update(local,t,setup):null
  if(env)visual.probe=env

  const ax=typeof vehicleData!=='undefined'&&vehicleData[visual.car||garage.current.id]?.axles||[[.81,1.35],[.81,-1.32]]
  function prepareWorld(program,u){
  gl.useProgram(program);setup(u);cameraUniforms(u)
  gl.uniform2f(u.tailpipes,abs(garage.current.exhausts[0]),-garage.current.tail+.84)
  gl.uniform4f(u.axles,ax[0][0],ax[0][1],ax[1][0],ax[1][1])
  gl.uniform2f(u.rot,sin(yaw),cos(yaw));gl.uniform1f(u.spin,spin);gl.uniform1f(u.steer,turn*.35)
  gl.uniform1f(u.brake,+(visual.brake||keys.s&&speed>=-.15||false))
  if(program===prog){
  near.length=0
  for(const npc of traffic)if(npc.gap>-4&&npc.gap<42)near.push(npc)
  if(near.length>1)near.sort(byGap)
  }
  if(u.trafficA){
   for(let j=0;j<2;j++){
    let npc=near[j],key=j?u.trafficB:u.trafficA
    if(npc){const pose=carPose(npc);gl.uniform4f(key,pose.pos[0],pose.pos[2],...pose.rot)}
    else gl.uniform4f(key,4096,4096,1,0)
   }
  }
  }
  prepareWorld(prog,u)
  const mirror=visual.reflections&&(weatherFX.wet>.22||nightRoad()||sky[3]>.02)
  for(const k of [0,1,2,3,9]){
   const variant=variants[k]
   prepareWorld(variant.prog,variant.u)
   gl.uniform1f(variant.u.useMirror,+mirror)
  }
  gl.useProgram(prog)
  if(visual.shadow){
   gl.useProgram(shadow.prog);setup(shadow.u);gl.uniform1i(shadow.u.passId,2)
   gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFB);gl.viewport(0,0,shadowWidth,shadowWidth)
   gl.clear(gl.DEPTH_BUFFER_BIT)
   for(let k of [1,2])for(let j=mid-1;j<mid+2;j++){
    const b=local[j][k];if(!b.count)continue
    gl.uniform1i(shadow.u.kind,k);gl.bindVertexArray(b.vao);gl.drawArrays(gl.TRIANGLES,0,b.count);visual.calls++
   }
   if(hero)car3d.draw(2,cam,widen,env)
   gl.useProgram(prog)
  }
  for(let pass=mirror?1:0;pass>=0;pass--){
   gl.uniform1i(u.passId,pass)
   gl.uniform1i(u.mirror,pass?0:2);gl.uniform1i(u.sunmap,pass?0:3)
   gl.bindFramebuffer(gl.FRAMEBUFFER,pass?silver.fb:null)
   gl.viewport(0,0,pass?silver.w:canvas.width,pass?silver.h:canvas.height)
   gl.clearColor(.43,.64,.85,1)
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
   function draw(k,b,vehicle){
    if(!b.count)return
    gl.bindVertexArray(b.vao);if(!variants[k])gl.uniform1i(u.kind,k)
    for(let j=0;j<(k==8?4:1);j++){
     if(k==8)gl.uniform3f(u.wheel,(j%2?1:-1)*(vehicle?vehicle.width-.08:.97),vehicle?vehicle.wheel:.374,vehicle?(j<2?vehicle.front:vehicle.rear):(j<2?1.41:-1.42))
     gl.drawArrays(gl.TRIANGLES,0,b.count);visual.calls++
    }
   }
   for(let k of pass?[1,2,9]:[0,1,2,3,9]){
    if(k===3)scenery.reflectLake(gl,variants,local,mid,cam)
    const v=variants[k];gl.useProgram(v.prog)
    gl.uniform1i(v.u.kind,k);gl.uniform1i(v.u.passId,pass)
    gl.uniform1i(v.u.mirror,pass?0:2);gl.uniform1i(v.u.sunmap,pass?0:3)
    if(k>=3)draw(k,buffers[k])
    else for(let j=pass||sky[3]===1?mid-1:0;j<(pass||sky[3]===1?mid+2:local.length);j++)draw(k,local[j][k])
   }
   gl.useProgram(prog)
   if(display&&fest.flight!==null){
    gl.uniform1f(u.flight,fest.flight)
    gl.uniform2f(u.flightAxis,road(idx)[0],road(idx)[1])
    if(!longBuffer)longBuffer=compile(longMesh(),11)
    draw(11,longBuffer)
   }
   if(pass===0&&MAP.id==='jiuzhou'&&local.some(slab=>slab[3])){
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false)
    for(const slab of local)if(slab[3])draw(10,slab[3])
    gl.depthMask(true);gl.disable(gl.BLEND)
   }
   if(hero){if(pass===0||weatherFX.wet>.22||nightRoad())car3d.draw(pass,cam,widen,env)}
   else if(view!==1||pass===1){
    gl.uniform3fv(u.paint,garage.paint.rgb)
    const vehicle=garage.current,meshes=playerBuffers[garage.vehicles.indexOf(vehicle)]
    for(let k=4;k<=8;k++)draw(k,meshes[k],vehicle)
   }
   if(pass===0)for(let npc of traffic){
    if(!(npc.gap> -1.8&&npc.gap<90))continue
    let pose=carPose(npc)
    gl.uniform3fv(u.car,pose.pos);gl.uniform2fv(u.rot,pose.rot);gl.uniform2fv(u.grade,pose.grade)
    gl.uniform3fv(u.paint,paints[npc.paint]);gl.uniform1f(u.steer,0);gl.uniform1f(u.brake,0)
    const vi=garage.vehicles.findIndex(v=>v.id===npc.rival?.id);for(let k=4;k<=8;k++)if(vi>=0)draw(k,playerBuffers[vi][k],garage.vehicles[vi]);else draw(k,buffers[k])
   }
  }
  if(trails)visual.calls+=trails(cam,sx,sy,weatherFX,ax[1])
  effects.stats.post=0
  if(visual.post&&effects.post&&optics&&fx.level&&visual.tier>0&&(!effects.auto||stretch>.75)){visual.calls+=optics(canvas.width,canvas.height,fx.reduced?0:force,max(nightRoad()?1:0,sky[3]),region===1?1:0)}
 }
}
