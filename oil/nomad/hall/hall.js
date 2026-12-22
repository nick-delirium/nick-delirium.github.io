// A hall, one opening, a blade of sun and a thread of sand: the inside of the building that stands in the dunes.
//
// The camera never moves, so the picture is built the way an offline renderer builds it. A first version comes from
// layers of bounced light traced once per sun position; it is what is seen while the light moves. As soon as the light
// rests, every frame adds one path traced sample per pixel (a new place in the pixel, a new point on the sun, a new
// bounce) and the average settles. Grains, dust and the moving face of the cone are drawn over it in every frame.

import { figure, FIGURE_GLSL } from "../figure/figure.js";
import { pacer, within } from "../pace.js";

const GLSL_COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2DArray;
#define PI 3.14159265
uniform vec4 uCam;    // distance to the stream, eye height, half height slope, aspect
uniform vec2 uShift;  // lens shift
uniform vec4 uHall;   // ceiling, opening radius, cone height, repose slope
uniform vec4 uA, uB;  // the two volumes: face z, lean, edge x, edge lean
uniform vec3 uSun;    // the way the light travels
uniform vec3 uMan;    // the figure
uniform float uT;
vec3 cam(){return vec3(0.,uCam.y,-uCam.x);}
vec3 rdir(vec2 n){return vec3(n.x*uCam.z*uCam.w+uShift.x,n.y*uCam.z+uShift.y,1.);}
vec3 project(vec3 p){float z=p.z+uCam.x;return vec3((p.x/z-uShift.x)/(uCam.z*uCam.w),((p.y-uCam.y)/z-uShift.y)/uCam.z,z);}
uvec4 pcg(uvec4 v){v=v*1664525u+1013904223u;v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z;v^=v>>16u;v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z;return v;}
vec4 h4(uint a,uint b){return vec4(pcg(uvec4(a,b,a^0x9e37u,77u)))/4294967295.;}
float h21(vec2 p){return h4(uint(int(floor(p.x))+40000),uint(int(floor(p.y))+40000)).x;}
float vn1(float x){ // h21(i,7) and its neighbour, written out as below
 float i=floor(x),f=x-i;f=f*f*(3.-2.*f);const uint M=1664525u,C=1013904223u,W=77u*M+C;uvec2 A=uint(int(i)+40000)+uvec2(0,1),a=A*M+C,b=uvec2(40007u*M+C),z=(A^0x9e37u)*M+C,w;
 a+=b*W;b+=z*a;z+=a*b;w=W+b*z;a^=a>>16u;b^=b>>16u;w^=w>>16u;vec2 v=vec2(a+b*w)/4294967295.;return mix(v.x,v.y,f);}
// h21 at the four corners of a cell in one go: pcg written out for the one component that is used
vec4 h21x4(uint a,uint b){
 const uint M=1664525u,C=1013904223u,W=77u*M+C;uvec4 A=a+uvec4(0,1,0,1),x=A*M+C,y=(b+uvec4(0,0,1,1))*M+C,z=(A^0x9e37u)*M+C,w;
 x+=y*W;y+=z*x;z+=x*y;w=W+y*z;x^=x>>16u;y^=y>>16u;w^=w>>16u;return vec4(x+y*w)/4294967295.;
}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec4 v=h21x4(uint(int(i.x)+40000),uint(int(i.y)+40000));
 return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+17.;a*=.5;}return s;}
float smax(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}
float coneH(float r){return uHall.z-uHall.w*(sqrt(r*r+1.4)-1.18);}
// how much of the sun disc still sees p through the opening, walls ignored
float beam(vec3 p){
 float s=(p.y-uHall.x)/uSun.y; vec2 q=p.xz-uSun.xz*s;
 float w=.1+s*.011; return 1.-smoothstep(uHall.y-w,uHall.y+w,length(q));
}
// shadow of the thread of sand
float thread(vec3 p){
 vec2 l=uSun.xz; float m=length(l); if(m<1e-3)return 1.; l/=m;
 float a=dot(p.xz,l), c=p.x*l.y-p.z*l.x; float up=a/m*-uSun.y+p.y;
 if(a<0.)return 1.;
 float w=.26+a*.006; return 1.-.75*exp(-c*c/(w*w))*smoothstep(uHall.x+10.,uHall.x+4.,up);
}
`;

// flat geometry, used for light transport and shadows
const GLSL_TRACE = `
bool wedge(vec3 ro,vec3 rd,vec3 n1,float c1,vec3 n2,float c2,inout float t,inout vec3 n){
 float a=-1e9,b=1e9; vec3 na=n1; float d=dot(n1,rd),e=c1-dot(n1,ro);
 if(abs(d)<1e-6){if(e<0.)return false;}else if(d<0.)a=e/d;else b=e/d;
 d=dot(n2,rd);e=c2-dot(n2,ro);
 if(abs(d)<1e-6){if(e<0.)return false;}else if(d<0.){if(e/d>a){a=e/d;na=n2;}}else b=min(b,e/d);
 if(a<b&&a>1e-3&&a<t){t=a;n=na;return true;}return false;
}
void plane(vec3 ro,vec3 rd,vec3 n0,float c,inout float t,inout vec3 n,inout int id,int me){
 float d=dot(n0,rd); if(d<-1e-6){float h=(c-dot(n0,ro))/d; if(h>1e-3&&h<t){t=h;n=n0;id=me;}}
}
void coneHit(vec3 ro,vec3 rd,inout float t,inout vec3 n,inout int id){
 float k2=uHall.w*uHall.w,h=uHall.z-ro.y;
 float a=rd.y*rd.y-k2*dot(rd.xz,rd.xz), b=-h*rd.y-k2*dot(ro.xz,rd.xz), c=h*h-k2*dot(ro.xz,ro.xz);
 float D=b*b-a*c; if(D<0.)return; D=-b-(b<0.?-1.:1.)*sqrt(D);
 float t0=D/a,t1=c/D; if(t0>t1){float q=t0;t0=t1;t1=q;}
 for(int i=0;i<2;i++){float s=i==0?t0:t1; float y=ro.y+rd.y*s;
  if(s>1e-3&&s<t&&y>0.&&y<uHall.z){vec3 p=ro+rd*s; t=s;n=normalize(vec3(p.x,length(p.xz)/uHall.w,p.z));n.y=abs(n.y);id=0;return;}}
}
// 0 sand, 1 stone, 3 the opening
void wallsHit(vec3 ro,vec3 rd,inout float t,inout vec3 n,inout int id){
 plane(ro,rd,vec3(0,-1,0),-uHall.x,t,n,id,1);
 if(id==1&&n.y<-.5){vec3 p=ro+rd*t; if(length(p.xz)<uHall.y)id=3;}
 plane(ro,rd,vec3(0,0,-1),-175.,t,n,id,1);
 plane(ro,rd,vec3(0,0,1),-140.,t,n,id,1);
 plane(ro,rd,normalize(vec3(-1.,-.22,0)),-58./1.024,t,n,id,1);
 plane(ro,rd,normalize(vec3(1.,-.22,0)),-74./1.024,t,n,id,1);
 vec3 nA=vec3(0.,uA.y,-1.),nA2=vec3(1.,-uA.w,0.);float l=length(nA),m=length(nA2);
 if(wedge(ro,rd,nA/l,-uA.x/l,nA2/m,uA.z/m,t,n))id=1;
 vec3 nB=vec3(0.,uB.y,-1.),nB2=vec3(-1.,-uB.w,0.);l=length(nB);m=length(nB2);
 if(wedge(ro,rd,nB/l,-uB.x/l,nB2/m,-uB.z/m,t,n))id=1;
}
float traceAll(vec3 ro,vec3 rd,out vec3 n,out int id){
 float t=1e5;n=vec3(0,1,0);id=1; wallsHit(ro,rd,t,n,id); plane(ro,rd,vec3(0,1,0),0.,t,n,id,0); coneHit(ro,rd,t,n,id); return t;
}
`;

const GLSL_AIR = `
uniform vec4 uFog;    // colour of the lit haze, extinction
uniform vec4 uPool;   // where the sun lands, size
uniform vec3 uGlowP,uGlowO;
float glow(vec3 ro,vec3 d,float len,vec3 c,float soft){
 vec3 v=c-ro;float b=dot(v,d),h=sqrt(max(dot(v,v)-b*b,0.)+soft*soft);return (atan((len-b)/h)+atan(b/h))/h;}
float trans(float len){return exp(-uFog.w*max(len-108.,0.));}
vec3 airlight(vec3 ro,vec3 d,float len){
 return uFog.rgb*(1.-trans(len*d.z))+uGlowP*glow(ro,d,len,uPool.xyz,uPool.w)+uGlowO*glow(ro,d,len,vec3(0.,uHall.x-2.,0.),7.);}
`;

// avalanches: the same few slips drive the slope's relief and the grains that run in them
const GLSL_SLIP = `
uniform sampler2D uHM;
float ground(vec2 p){return texture(uHM,p/96.+.5).r;}
#define SLIPS 9
struct Slip{vec2 dir;float age,life,from,front,wide,fade;};
uniform sampler2D uSlip;
Slip slip(int j){vec4 a=texelFetch(uSlip,ivec2(j,0),0),b=texelFetch(uSlip,ivec2(j,1),0);return Slip(a.xy,a.z,a.w,b.x,b.y,b.z,b.w);}
`;

// the lie of the sand
const GLSL_SAND = `
float driftH(vec2 p){
 vec2 d=mat2(.83,.56,-.56,.83)*p; // off the axes, or the crests line up with the noise grid
 float n=fbm(d*vec2(.034,.05)+3.7);
 float h=(n-.40)*2.6+.25*(fbm(d*.16)-.5);
 h+=1.5*exp(-max(uA.x-p.y,0.)/3.)*smoothstep(uA.z+4.,uA.z-3.,p.x)*(.75+.5*fbm(p*vec2(.07,.1)+9.));
 h+=2.3*exp(-max(uB.x-p.y,0.)/4.)*smoothstep(uB.z-5.,uB.z+4.,p.x)*(.3+.9*fbm(p*vec2(.06,.1)+31.));
 float r=length(p); h+=1.5*exp(-max(r-uHall.z/uHall.w+2.,0.)/4.5);
 return h;
}
float sandH(vec2 p){return max(smax(coneH(length(p)),driftH(p),2.6),0.);}
// first hit with the sand along a ray, or a miss
float sandHit(vec3 ro,vec3 rd,float s,float far){
 float s0=s;bool hit=false;for(int i=0;i<240;i++){vec3 p=ro+rd*s;float d=p.y-sandH(p.xz);if(d<0.){hit=true;break;}s0=s;s+=clamp(d*1.25,.16,6.);if(s0>far)break;}
 if(!hit)return 1e5;for(int i=0;i<10;i++){float q=.5*(s0+s);vec3 p=ro+rd*q;if(p.y<sandH(p.xz))s=q;else s0=q;}return s;
}
float sandNear(vec3 ro,vec3 rd,float a,float b){
 vec3 p=ro+rd*a;float ga=p.y-sandH(p.xz);p=ro+rd*b;float gb=p.y-sandH(p.xz);if(ga<0.||gb>0.)return sandHit(ro,rd,max(30.,a-1.5-a*.01),b+40.);
 for(int i=0;i<3;i++){float m=mix(a,b,clamp(ga/(ga-gb),.02,.98));p=ro+rd*m;float g=p.y-sandH(p.xz);if(g>0.){a=m;ga=g;}else{b=m;gb=g;}}return mix(a,b,ga/(ga-gb));
}
vec3 sandN(vec2 q,float e){return normalize(vec3(sandH(q-vec2(e,0))-sandH(q+vec2(e,0)),2.*e,sandH(q-vec2(0,e))-sandH(q+vec2(0,e))));}
`;

const FS_SLIPS = GLSL_COMMON + `
out vec4 o; void main(){int j=int(gl_FragCoord.x);
 vec4 a=h4(uint(j)+900u,5u); float per=6.+5.*a.x,u=uT/per+a.y*7.,k=floor(u); vec4 h=h4(uint(j)+300u,uint(int(k)+100));
 float an=-PI*.5+(h.x-.5)*4.6,age=(u-k)*per,from=mix(.4,6.,h.y*h.y),R=uHall.z/uHall.w;
 if(gl_FragCoord.y<1.)o=vec4(cos(an),sin(an),age,per);
 else o=vec4(from,from+(R-from+1.)*(1.-exp(-age*mix(.28,.5,h.w))),mix(.6,2.2,h.z),smoothstep(0.,.5,age)*smoothstep(per,per*.55,age));
}`;

const VS_FULL = `#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0,1);}`;

// ---------- what a ray from the camera meets, with all that is too small to trace put into its normal ----------
const GLSL_SEE = `
// the traveller from the dunes, made solid: two legs, a long coat, shoulders, a hood, a tail lifted by the draught
float bone(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 q=b-a;float h=clamp(dot(p-a,q)/dot(q,q),0.,1.);return length(p-a-q*h)-mix(r1,r2,h);}
float blend(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
#define TALL 1.36
float manSd(vec3 p){
 p/=TALL;p.x=-p.x;
 float d=bone(p*vec3(1.,1.,1.15),vec3(0.,.32,0.),vec3(.02,1.26,0.),.235,.17)-.012*sin(atan(p.z,p.x)*7.+p.y*2.)*smoothstep(1.1,.3,p.y);
 d=blend(d,bone(p,vec3(-.11,1.32,0.),vec3(.15,1.32,0.),.095,.09),.07);
 d=blend(d,bone(p,vec3(.02,1.45,0.),vec3(.045,1.66,0.),.085,.118),.04);
 d=blend(d,bone(p,vec3(.14,.98,-.03),vec3(.52,.44,.02),.12,.03),.08);
 d=min(d,min(bone(p,vec3(-.09,.02,.03),vec3(-.04,.5,0.),.07,.12),bone(p,vec3(.10,.03,-.05),vec3(.05,.5,0.),.065,.12)));
 return d*TALL*.85;
}
float manHit(vec3 ro,vec3 rd,float far){
 vec3 c=uMan+vec3(-.15,.9,0.)*TALL-ro;float r=1.02*TALL,dd=dot(rd,rd),b=dot(c,rd)/dd,h=dot(c,c)-b*b*dd;if(h>r*r)return 1e5;
 float w=sqrt((r*r-h)/dd),t=max(b-w,.01),e=min(b+w,far);for(int i=0;i<48&&t<e;i++){float d=manSd(ro+rd*t-uMan);if(d<.003)return t;t+=d/sqrt(dd);}return 1e5;
}
float groove(float x,float per,float w){float d=abs(fract(x/per+.5)-.5)*per;return 1.-smoothstep(w*.4,w,d);}
// cast stone: lifts, panels, boards, ties; height in metres, tone in y
vec2 stone(vec2 u){
 float lift=groove(u.y,5.5,.085),pan=groove(u.x,11.,.07);
 float row=floor(u.y/.42),off=h21(vec2(row,3.))*9.,col=floor((u.x+off)/6.),f=fract(u.y/.42);
 float b=h21(vec2(col,row)),b2=h21(vec2(col+91.,row));
 float seam=smoothstep(.09,0.,min(f,1.-f))*(.25+.75*vn(vec2(u.x*.35,row*3.7)));
 vec2 g=abs(fract(u/vec2(2.75,2.75)-.5)-.5)*2.75; float tie=1.-smoothstep(.07,.13,length(g));
 float pit=smoothstep(.80,.93,vn(u*3.1+7.))*smoothstep(.45,.7,fbm(u*.13+60.));
 float h=(b-.5)*.022-seam*.012-lift*.07-pan*.05-tie*.09-pit*.03+(fbm(u*.5)-.5)*.13+(fbm(u*2.3+9.)-.5)*.05+(vn(u*vec2(1.5,9.))-.5)*.012;
 float stain=fbm(vec2(u.x*.5,u.y*.035)+5.), blot=fbm(u*.06+40.);
 float tone=.72+.5*blot+.30*(stain-.5)+(b2-.5)*.09-lift*.16-pan*.12-tie*.3-seam*.04-pit*.12+.16*(fbm(u*1.1+80.)-.5);
 float wash=fbm(vec2(u.x*1.7,u.y*.05)+77.); tone-=.16*smoothstep(.55,.8,wash)*smoothstep(0.,6.,mod(-u.y,5.5)+1.);
 return vec2(h,tone);
}
// how far p, which is on one of the walls, is from the next one: x for the ceiling, y for the nearest upright
vec2 corner(vec3 p){
 float A=max((dot(vec3(0.,uA.y,-1.),p)+uA.x)/length(vec2(uA.y,1.)),(p.x-uA.w*p.y-uA.z)/length(vec2(1.,uA.w)));
 float B=max((dot(vec3(0.,uB.y,-1.),p)+uB.x)/length(vec2(uB.y,1.)),(-p.x-uB.w*p.y+uB.z)/length(vec2(1.,uB.w)));
 float d=1e3,q[5]=float[5](175.-p.z,(-p.x-.22*p.y+58.)/1.024,(p.x-.22*p.y+74.)/1.024,A,B);
 for(int i=0;i<5;i++)if(q[i]>.02)d=min(d,q[i]);return vec2(uHall.x-p.y,d);}
struct Hit{float t,tone;vec3 n,ng;int id;};
// known: the nearest and farthest depth around this pixel when all of it is one stretch of sand, else y is 0
Hit see(vec3 ro,vec3 rd,vec2 known,float px){
 float t=1e5,tone=1.;vec3 n=vec3(0,1,0);int id=1; wallsHit(ro,rd,t,n,id); if(id==3)t=400.;
 float s=known.y>0.?sandNear(ro,rd,known.x,known.y):sandHit(ro,rd,known.x,t); if(s<t){t=s;id=0;}
 vec3 ng=n;
 vec3 p=ro+rd*t;
 if(id==0){
  float e=max(.03,px*t*1.2); vec2 q=p.xz;
  n=sandN(q,e); ng=n;
  float r=length(q),onCone=smoothstep(.03,.12,1.-n.y);
  // wind ripples on the flat, down-slope rills on the cone
  vec2 w=q+1.4*vec2(fbm(q*.13),fbm(q*.13+50.)); float amp=(1.-onCone)*smoothstep(-.1,.2,p.y);
  float ph=dot(w,normalize(vec2(.35,1.)))*PI*2./1.15; float rp=cos(ph)+.35*cos(2.*ph+.8);
  n.xz+=normalize(vec2(.35,1.))*rp*.30*amp*(.4+fbm(q*.2+8.));
  float an=atan(q.y,q.x); vec2 td=vec2(-q.y,q.x)/max(r,.1); vec2 ru=vec2(an*24.,r*.16);
  float rl=fbm(ru+vec2(.12,0))-fbm(ru-vec2(.12,0)); n.xz+=td*rl*.55*onCone*smoothstep(0.,4.,r);
  vec2 rv=vec2(an*70.,r*.5); n.xz+=td*(vn(rv+.3)-vn(rv-.3))*.12*onCone;
  n.xz+=(vec2(h21(gl_FragCoord.xy),h21(gl_FragCoord.xy+517.))-.5)*.16;
  n=normalize(n);
  tone=.9+.22*fbm(q*.11+4.)+.10*(h21(gl_FragCoord.xy+99.)-.5);
  tone*=mix(.72,1.,smoothstep(-.02,.10,p.y+.12*(vn(q*3.)-.5)));
 }else if(id==1){
  vec3 u=abs(n.x)>.5?vec3(0,0,1):vec3(1,0,0),v=normalize(cross(n,u)); if(abs(n.y)<.7&&v.y<0.)v=-v;
  vec2 c=vec2(dot(p,u),dot(p,v)); float e=max(.03,px*t*.75);
  // the walls are cast in blocks of their own, counted down from the slab they carry, with their joints between its joints
  bool roof=n.y<-.7; if(!roof){c.y=(p.y-uHall.x)/v.y;c.x+=4.1;}
  vec2 a=stone(c); float dx=stone(c+vec2(e,0)).x-a.x,dy=stone(c+vec2(0,e)).x-a.x;
  n=normalize(n-(u*dx+v*dy)/e*.55); tone=a.y;
  tone*=mix(.8,1.,smoothstep(.0,3.,p.y));
  // where two of them meet: the wall stops short and leaves a dark gap, its edge catches a little light, and the corner is dim
  vec2 k=corner(p); float gap=roof?1.:smoothstep(.46,.60,k.x)*smoothstep(.16,.26,k.y),near=roof?k.y:min(k.x,k.y);
  tone*=(1.-.48*exp(-near/1.9)-.24*exp(-near/8.))*(1.+(roof?0.:.45*exp(-pow((k.x-.80)/.16,2.)))); tone=mix(.05,tone,gap); if(roof)tone*=.90;
 }else if(id==2){
  vec2 e=vec2(.012,0);vec3 q=p-uMan;float d=manSd(q);n=normalize(vec3(manSd(q+e.xyy),manSd(q+e.yxy),manSd(q+e.yyx))-d);ng=n;tone=.8;
 }else{
  // inside the opening: a flared mouth of drifted sand, then sky
  float u=0.;bool wall=false;p=ro+rd*(uHall.x-ro.y)/rd.y;vec3 q=p;for(int i=0;i<60;i++){q=p+rd*u;if(length(q.xz)>uHall.y+(q.y-uHall.x)*.8){wall=true;break;}if(q.y>uHall.x+5.)break;u+=.3;}
  tone=wall?.1+clamp((q.y-uHall.x)/5.,0.,1.)*.8:2.; n=normalize(vec3(-q.x,.8*length(q.xz),-q.z));
 }
 return Hit(t,clamp(tone,0.,4.),n,ng,id);
}
`;

// ---------- once per size: depth, normals, tone ----------
const FS_GEO = GLSL_COMMON + GLSL_TRACE + GLSL_SAND + GLSL_SEE + `
uniform vec2 uRes; layout(location=0) out vec2 oT; layout(location=1) out vec4 oN;
void main(){Hit h=see(cam(),rdir(gl_FragCoord.xy/uRes*2.-1.),vec2(30.,0.),2.*uCam.z/uRes.y);oT=vec2(floor(h.t),fract(h.t));oN=vec4(h.n,float(h.id)*8.+h.tone);}`;

// ---------- bounced light, one layer per sun position plus one for the sky ----------
const FS_GEO_LOW = GLSL_COMMON + GLSL_TRACE + GLSL_SAND + `
uniform vec2 uRes; out vec4 o;
void main(){vec3 n=vec3(0,1,0),ro=cam(),rd=rdir(gl_FragCoord.xy/uRes*2.-1.);int id=1;float t=1e5;wallsHit(ro,rd,t,n,id);
 float s=sandHit(ro,rd,30.,t);if(s<t){t=s;n=sandN((ro+rd*s).xz,.35);}o=vec4(n,t);}`;
const FS_HEIGHT = GLSL_COMMON + GLSL_SAND + `
uniform vec2 uRes; out vec4 o; void main(){o=vec4(sandH((gl_FragCoord.xy/uRes-.5)*96.),0,0,1);}`;

// light that reaches p out of the opening: from the sky, or from the sun by way of the place it lands on
const GLSL_PATH = `
uvec4 sd; vec4 rnd(){sd=pcg(sd);sd.w+=1u;return vec4(sd)/4294967295.;}
float alb(int id){return id==0?.52:.34;}
vec3 lightDir;
float light(vec3 p,vec3 n,vec4 r,bool sky){
 float a=r.x*2.*PI,q=sqrt(r.y)*uHall.y; vec3 s=vec3(cos(a)*q,uHall.x-.02,sin(a)*q); float A=PI*uHall.y*uHall.y;
 vec3 m;int id;
 if(sky){vec3 d=s-p;float D=length(d);d/=D;lightDir=d;float c=dot(n,d);if(c<=0.)return 0.;
  if(traceAll(p+n*.03,d,m,id)<D-.2)return 0.;return A*c*max(d.y,0.)/(D*D);}
 float t=traceAll(s,uSun,m,id); vec3 hit=s+uSun*t; vec3 d=hit-p;float D=length(d);d/=D;lightDir=d;
 float c=dot(n,d),k=-dot(m,d); if(c<=0.||k<=0.)return 0.;
 float L=alb(id)/PI*-uSun.y*A*c*k/max(D*D,6.); vec3 m2;int i2;
 if(traceAll(p+n*.03,d,m2,i2)<D-.3)return 0.;return L;
}
vec3 cosdir(vec3 n,vec4 r){float a=r.x*2.*PI,z=sqrt(1.-r.y),q=sqrt(r.y);vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))),b=cross(n,t);return normalize(n*z+t*cos(a)*q+b*sin(a)*q);}
`;
const FS_GI = GLSL_COMMON + GLSL_TRACE + GLSL_PATH + `
uniform vec2 uRes; uniform int uPass,uSpp,uSky; uniform sampler2D uLow; out vec4 o;
void main(){
 vec4 g=texelFetch(uLow,ivec2(gl_FragCoord.xy),0); vec3 p=cam()+rdir(gl_FragCoord.xy/uRes*2.-1.)*g.w,n=g.xyz;
 sd=uvec4(uvec2(gl_FragCoord.xy),uint(uPass),uint(uSky)*7u+3u); o=vec4(0);
 for(int i=0;i<uSpp;i++){
  float e=light(p,n,rnd(),uSky==1); o+=vec4(lightDir*e,e);
  vec3 q=p,m=n,d0=vec3(0),d;float thr=1.,L=0.;
  for(int b=0;b<3;b++){
   d=cosdir(m,rnd());if(b==0)d0=d;vec3 m2;int id;float t=traceAll(q+m*.03,d,m2,id);if(id==3||t>1e4)break;
   q=q+m*.03+d*t;m=m2;thr*=alb(id);L+=thr*light(q,m,rnd(),uSky==1);}
  o+=vec4(d0*L,L);
 }
}`;

const FS_GI_BLUR = GLSL_COMMON + `
uniform sampler2D uSrc,uLow; uniform float uScale; uniform vec2 uRes; out vec4 o;
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy),sz=textureSize(uSrc,0); vec4 g=texelFetch(uLow,p,0); vec3 P=cam()+rdir(gl_FragCoord.xy/uRes*2.-1.)*g.w; vec4 s=vec4(0);float w=0.;
 for(int y=-5;y<=5;y++)for(int x=-5;x<=5;x++){ivec2 q=clamp(p+ivec2(x,y)*2,ivec2(0),sz-1);vec4 h=texelFetch(uLow,q,0);
  vec3 Q=cam()+rdir((vec2(q)+.5)/uRes*2.-1.)*h.w;
  float k=exp(-float(x*x+y*y)/14.)*pow(max(dot(h.xyz,g.xyz),0.),24.)*exp(-abs(dot(Q-P,g.xyz))*1.5);
  s+=k*texelFetch(uSrc,q,0);w+=k;}
 o=s/max(w,1e-4)*uScale;
}`;

const GLSL_SHADE = `
uniform sampler2DArray uGI; uniform sampler2D uLow; uniform vec3 uKey; // layer a, layer b, blend
uniform vec3 uSunC,uSkyC,uBounce,uStone,uSand,uFill;
uniform float uSkyLayer;
void giAt(vec2 uv,vec3 n,float t,out vec4 sun,out vec4 sky,out vec3 ng){
 ivec2 sz=textureSize(uLow,0);vec2 f=uv*vec2(sz)-.5;ivec2 i=ivec2(floor(f));f-=vec2(i);sun=sky=vec4(0);ng=vec3(0);float w=0.;
 for(int k=0;k<4;k++){ivec2 o=ivec2(k&1,k>>1),q=clamp(i+o,ivec2(0),sz-1);vec4 g=texelFetch(uLow,q,0);
  float b=(o.x==1?f.x:1.-f.x)*(o.y==1?f.y:1.-f.y)+.001;
  b*=exp(-abs(g.w-t)/(t*.02+.4))*(.02+pow(max(dot(g.xyz,n),0.),6.))+1e-6;
  sun+=b*mix(texelFetch(uGI,ivec3(q,int(uKey.x)),0),texelFetch(uGI,ivec3(q,int(uKey.y)),0),uKey.z);
  sky+=b*texelFetch(uGI,ivec3(q,int(uSkyLayer)),0);ng+=b*g.xyz;w+=b;}
 sun/=w;sky/=w;ng=normalize(ng);
}
float bent(vec4 e,vec3 n,vec3 g){vec3 d=e.xyz/max(e.w,1e-6);return e.w*clamp(1.+2.*(dot(n,d)-dot(g,d))/max(dot(g,d),.22),.12,3.);}
`;

// ---------- the still picture, as a function of what the ray met ----------
const GLSL_STILL = GLSL_SHADE + `
uniform vec3 uSkyDisc;
float manShade(vec3 p,vec3 l){ // how much the traveller leaves of light coming from l
 vec3 q=p-uMan;float a=dot(q.xz,l.xz),b=dot(l.xz,l.xz)+1e-5;float s=max(-a/b,0.);float y=q.y+l.y*s;
 float d=length(q.xz+l.xz*s);float r=mix(.42,.14,clamp(y/2.2,0.,1.));return 1.-smoothstep(r+.05+s*.012,r-.04-s*.006,d)*step(y,2.36+.03*s)*step(-.4,y)*step(.02,s);
}
vec3 mouth(vec3 n,float tone){return tone>1.5?uSkyDisc:uSkyDisc*mix(.10,.42,tone)+uSunC*.12*max(dot(n,-uSun),0.)*smoothstep(.1,.9,tone);}
float edge(vec3 n,vec3 dn){return pow(1.-max(dot(n,-dn),0.),2.);}
// bounced light and sky out of the layers
vec2 layers(vec2 uv,vec3 p,vec3 n,float t,int id,vec3 dn){
 vec4 e,k;vec3 ng;giAt(uv,n,t,e,k,ng);
 if(id==2){float nl=dot(n,normalize(uPool.xyz-p));return vec2(e.w*(max(nl*.7+.3,0.)*1.1+edge(n,dn)*max(nl+.2,0.)*7.),k.w*.3);}
 float ao=mix(.45,1.,manShade(p,normalize(uPool.xyz+vec3(0,2.5,0)-p)))*(1.-.6*exp(-dot(p-uMan,p-uMan)*2.2));return vec2(bent(e,n,ng),bent(k,n,ng))*ao;
}
// light from the place the sun lands on, caught along the traveller's outline
vec3 rim(vec3 p,vec3 n,vec3 dn){vec3 l=uPool.xyz+vec3(0,2,0)-p;float d=dot(l,l);return uSand/PI*uBounce*pow(1.-max(dot(n,-dn),0.),1.3)*max(dot(n,l)/sqrt(d)+.10,0.)*mix(7.,34.,smoothstep(6.,19.,uSunC.x))/(d+400.);}
vec3 paint(int id,float tone,vec3 n,float sun,vec2 e){return (id==0?uSand:id==1?uStone:vec3(.05,.045,.04))*tone/PI*(sun*uSunC+e.x*uBounce+e.y*uSkyC+uFill*(.6+.4*n.y));}
`;

// at once, from what is known of every pixel: this is what is seen while the light moves
const FS_LIT = GLSL_COMMON + GLSL_TRACE + GLSL_AIR + GLSL_STILL + `
uniform sampler2D uGT,uGN; uniform vec2 uRes; out vec4 o;
void main(){
 ivec2 ip=ivec2(gl_FragCoord.xy);vec2 uv=gl_FragCoord.xy/uRes;vec2 tt=texelFetch(uGT,ip,0).xy;float t=tt.x+tt.y;vec4 g=texelFetch(uGN,ip,0);
 vec3 ro=cam(),rd=rdir(uv*2.-1.),dn=normalize(rd),p=ro+rd*t,n=normalize(g.xyz);int id=int(floor(g.w/8.+.001));float tone=g.w-float(id)*8.;
 if(id==3){o=vec4(mouth(n,tone),1);return;}
 float sun=beam(p)*max(dot(n,-uSun),0.);
 if(sun>0.){vec3 m;int i;float D=(uHall.x-p.y)/-uSun.y;if(traceAll(p+n*.05-uSun*.05,-uSun,m,i)<D-.3)sun=0.;sun*=thread(p)*(id==2?1.:manShade(p,-uSun));}
 vec3 c=paint(id,tone,n,sun,layers(uv,p,n,t,id,dn));if(id==2)c+=rim(p,n,dn);
 o=vec4(c*trans(t)+airlight(ro,dn,t*length(rd)),1.);
}`;

// one sample more: a new place in the pixel, a new point on the sun, and for the first ones real paths of light
const FS_SAMPLE = GLSL_COMMON + GLSL_TRACE + GLSL_SAND + GLSL_SEE + GLSL_PATH + GLSL_AIR + GLSL_STILL + `
uniform sampler2D uGT,uGN; uniform vec2 uRes,uJit; uniform float uNth,uPaths; out vec4 o;
bool hidden(vec3 q,vec3 d,float far){return manHit(q+d*.1,d,far)<far;}
void main(){
 vec2 uv=(gl_FragCoord.xy+uJit)/uRes;vec3 ro=cam(),rd=rdir(uv*2.-1.),dn=normalize(rd);
 // what is there already says where to look
 float a0=1e5,b0=0.;bool sandy=true;ivec2 ip=ivec2(gl_FragCoord.xy),z=textureSize(uGT,0)-1;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ivec2 q=clamp(ip+ivec2(i,j),ivec2(0),z);vec2 t=texelFetch(uGT,q,0).xy;a0=min(a0,t.x+t.y);b0=max(b0,t.x+t.y);sandy=sandy&&texelFetch(uGN,q,0).w<7.9;}
 sandy=sandy&&b0-a0<a0*.06;Hit h=see(ro,rd,sandy?vec2(a0-.02,b0+.02):vec2(max(30.,a0*.985-.5),0.),2.*uCam.z/uRes.y);vec3 p=ro+rd*h.t,n=h.n;
 if(h.id==3){o=vec4(mouth(n,h.tone),1);return;}
 sd=uvec4(uvec2(gl_FragCoord.xy),uint(uNth),11u);vec2 r=fract(h4(uint(ip.x)+uint(ip.y)*8192u,9u).xy+uNth*vec2(.7548776662,.5698402910));vec3 m,q=p+h.ng*.05;int i;if(h.id==0)q.y+=.05;
 // the sun is wide because there is dust in front of it
 vec3 X=normalize(cross(uSun,vec3(0,0,1))),Y=cross(X,uSun),S=normalize(uSun+(X*cos(r.x*2.*PI)+Y*sin(r.x*2.*PI))*sqrt(r.y)*.012);
 float D=(uHall.x-p.y)/-S.y-.3,sun=beam(p)*max(dot(n,-S),0.);
 if(sun>0.){if(traceAll(q,-S,m,i)<D||h.id!=2&&hidden(q,-S,D))sun=0.;sun*=thread(p);}
 vec2 e=vec2(0);
 if(uPaths<1.)e=layers(uv,p,n,h.t,h.id,dn);
 if(uPaths>0.){
  // light off the place where the sun lands, light of the sky, and two bounces of both
  float a=light(q,n,rnd(),false);if(a>0.&&hidden(q,lightDir,60.))a=0.;float b=light(q,n,rnd(),true);if(b>0.&&hidden(q,lightDir,60.))b=0.;
  vec3 k=n,w=q;float thr=1.;
  for(int j=0;j<2;j++){vec3 d=cosdir(k,rnd());if(j==0&&dot(d,h.ng)<=0.)break;float t=traceAll(w,d,m,i);if(i==3||t>1e4||j==0&&hidden(w,d,t))break;w+=d*t+m*.03;k=m;thr*=alb(i)*(j==1?1.35:1.);a+=thr*light(w,k,rnd(),false);b+=thr*light(w,k,rnd(),true);}
  if(h.id==2){a*=1.1+edge(n,dn)*7.;b*=.4;}
  e=mix(e,vec2(a,b),uPaths);
 }
 vec3 c=min(paint(h.id,h.tone,n,sun,e),vec3(20.));if(h.id==2)c+=rim(p,n,dn);
 o=vec4(c*trans(h.t)+airlight(ro,dn,h.t*length(rd)),1.);
}`;

// ---------- every frame: the slope is alive ----------
// the traveller, seen from the same place and lit by the same light: by what the sun lands on, and by the sun itself when the shaft passes over them
const FS_MAN = GLSL_COMMON + GLSL_AIR + FIGURE_GLSL + `
uniform sampler2D uGT,uDust,uFig; uniform vec2 uRes; uniform vec4 uBox; uniform vec3 uKeyC,uFillC; out vec4 o;
void main(){
 vec2 uv=gl_FragCoord.xy/uRes;vec3 ro=cam(),rd=rdir(uv*2.-1.);float t=uMan.z-ro.z;vec3 p=ro+rd*t;vec2 q=(p.xy-uMan.xy-vec2(0.,.03))/2.42;
 vec4 f=figureAt(uFig,uBox,q);if(f.a<.003)discard;vec2 tt=texelFetch(uGT,ivec2(gl_FragCoord.xy),0).xy;f.a*=smoothstep(-1.4,-.4,tt.x+tt.y-t);
 vec3 c=vec3(.038,.031,.025)*(uKeyC*(f.r*.7+f.b*2.2)+uFillC*f.g);vec4 d=texture(uDust,uv);
 // a little less haze than there is between us, or they would be a ghost
 o=vec4((c*trans(t)+.62*airlight(ro,normalize(rd),t*length(rd)))*mix(1.,d.a,.7)+d.rgb*.7,1.)*f.a;
}`;
const FS_BASE = GLSL_COMMON + GLSL_AIR + GLSL_SHADE + GLSL_SLIP + `
uniform sampler2D uGT,uGN,uLit,uDust; uniform vec2 uRes; out vec4 o;
vec2 relief(vec2 p){ // height, activity
 float h=0.,act=0.;
 for(int j=0;j<SLIPS;j++){Slip s=slip(j);float a=dot(p,s.dir);if(a<0.)continue;float c=p.x*s.dir.y-p.y*s.dir.x;
  c+=.12*sin(a*.7+float(j)*2.);float w=s.wide*(.5+a*.09);float lat=exp(-c*c/(w*w));if(lat<.01)continue;
  float d=a-s.front;float nose=exp(-d*d*(d>0.?9.:1.6)),trail=smoothstep(.2,-1.,d)*smoothstep(s.from-.6,s.from+.6,a);
  h+=s.fade*lat*(nose*.16-trail*.075);act+=s.fade*lat*(nose+trail*.7*exp(d*.22));}
 return vec2(h,act);
}
vec3 slope(){
 ivec2 ip=ivec2(gl_FragCoord.xy);vec3 lit=texelFetch(uLit,ip,0).rgb;vec4 g=texelFetch(uGN,ip,0);if(g.w>=7.9)return lit;
 vec2 uv=gl_FragCoord.xy/uRes;vec2 tt=texelFetch(uGT,ip,0).xy;float t=tt.x+tt.y;vec3 ro=cam(),rd=rdir(uv*2.-1.),p=ro+rd*t;float r=length(p.xz);
 float R=uHall.z/uHall.w;if(r>R+2.)return lit;
 vec3 n=normalize(g.xyz);float tone=g.w,len=t*length(rd);
 float e=.09,hx=0.,hz=0.;vec2 h=relief(p.xz);if(h.y>.002){hx=relief(p.xz+vec2(e,0)).x-h.x;hz=relief(p.xz+vec2(0,e)).x-h.x;}
 float on=smoothstep(R+2.,R-1.,r)*smoothstep(.02,.12,dot(n,-normalize(rd))+.04);
 n.xz-=vec2(hx,hz)/e*on;
 // grain running in the slips, and a slower creep everywhere
 float an=atan(p.z,p.x);float fl=vn(vec2(an*90.,r*2.2-uT*7.))-.5,cr=vn(vec2(an*60.,r*1.6-uT*2.6))-.5;
 float act=clamp(h.y,0.,1.);vec2 td=vec2(-p.z,p.x)/max(r,.2);
 n.xz+=td*(fl*.75*act+cr*.10*smoothstep(R,2.,r))*on;tone*=1.+(fl*.22*act+cr*.05)*on;
 n=normalize(n);
 vec4 es,k;vec3 ng;giAt(uv,n,t,es,k,ng);
 float b=beam(p)*thread(p);float nl=max(dot(n,-uSun),0.);
 vec3 c=uSand*tone/PI*(b*nl*uSunC+bent(es,n,ng)*uBounce+bent(k,n,ng)*uSkyC+uFill*(.6+.4*n.y));
 // a few facets that happen to face us
 vec4 q=h4(uint(ip.x)+uint(ip.y)*8192u,uint(int(uT*act*6.)));vec3 f=normalize(vec3(q.x-.5,q.y*.8+.1,q.z-.5));vec3 hv=normalize(-uSun-normalize(rd));
 c+=uSunC*b*smoothstep(.985,.999,dot(f,hv))*.5*step(.6,q.w);
 return mix(lit,c*trans(t)+airlight(ro,normalize(rd),len),on);
}
void main(){
 // average away the 4x4 dither of the march
 vec2 uv=gl_FragCoord.xy/uRes,q=1./vec2(textureSize(uDust,0));vec4 s=vec4(0);for(int k=0;k<4;k++)s+=.25*texture(uDust,uv+(vec2(k&1,k>>1)*2.-1.)*q);
 o=vec4(slope()*s.a+s.rgb,1);
}`;

// ---------- dust in the air ----------
const FS_DUST = GLSL_COMMON + GLSL_AIR + `
uniform sampler2D uHM;

uniform sampler2D uGT; uniform sampler3D uN3; uniform vec2 uRes,uFull; uniform vec4 uAir; uniform vec3 uShaft,uDustA,uWire; uniform float uSkirt; out vec4 o;
float n3(vec3 p){return texture(uN3,p).r;}
vec3 stir(vec3 p){vec2 d=p.xy-uAir.xy;return vec3(uAir.zw*exp(-dot(d,d)/60.),0.);}
void main(){
 vec2 uv=gl_FragCoord.xy/uRes;vec2 tt=texelFetch(uGT,ivec2(uv*uFull),0).xy;float t=tt.x+tt.y;vec3 ro=cam(),rd=rdir(uv*2.-1.);float rl=length(rd);
 float j=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
 vec3 acc=vec3(0);float T=1.;
 // the shaft: a sheared cylinder is a circle once every height is slid back to the opening
 vec2 k=uSun.xz/uSun.y;vec2 q0=ro.xz-k*(ro.y-uHall.x),q1=rd.xz-k*rd.y;float R=uHall.y+.7;
 float a=dot(q1,q1),b=dot(q0,q1),c=dot(q0,q0)-R*R,D=b*b-a*c;
 if(D>0.){D=sqrt(D);float t0=max((-b-D)/a,0.),t1=min((-b+D)/a,t);if(rd.y>0.)t1=min(t1,(uHall.x-ro.y)/rd.y);
  float ph=dot(normalize(rd),uSun);float hg=.55+.9*pow(max(ph*.5+.5,0.),2.)+.25;
  if(t1>t0){const int N=18;float dt=(t1-t0)/float(N);
   for(int i=0;i<N;i++){vec3 p=ro+rd*(t0+dt*(float(i)+j));float m=beam(p);if(m<=0.)continue;vec3 q=p-stir(p);
    float fall=(uHall.x-p.y)/-uSun.y;
    float n=n3(q*.021+vec3(uT*.0035,uT*.007,-uT*.002)),n2=n3(q*.075+vec3(-uT*.006,uT*.016,uT*.004)+n*.4);
    float den=.25+1.9*smoothstep(.36,.78,n)*(.45+1.1*n2);
    den*=exp(-fall*.012);
    acc+=uShaft*hg*m*thread(p)*den*dt*rl*T;}}}
 // fine dust carried down with the thread: a veil that widens as it falls
 {float y=ro.y+rd.y*uCam.x,x=rd.x*uCam.x,fell=(uHall.x-y)/(uHall.x-uHall.z);if(t>uCam.x-1.&&fell>0.&&fell<1.03){vec3 p=vec3(x,y,0.);p-=stir(p);float w=.4+1.7*fell*fell;
   float st=n3(vec3(p.x*.20+.03*sin(y*.23+uT*.4),p.y*.011+uT*.060,uT*.012)),s2=n3(vec3(p.x*.55,p.y*.028+uT*.13,.4+uT*.015));
   float al=.15*exp(-p.x*p.x/(w*w))*smoothstep(.34,.72,st*.58+s2*.42)*smoothstep(0.,.15,fell)/(.4+w*.45);vec3 L=uShaft*11.*beam(vec3(x,y,0.))+uWire*.07*mix(1.,.45,fell)+uDustA*.6+uFog.rgb*.8;acc+=T*L*al;T*=1.-al;}}
 // dust rolling out over the floor, then the plume where the sand lands
 for(int k2=0;k2<2;k2++){bool plume=k2==1;float half_=plume?7.:34.,top=plume?uHall.z+7.:9.;
  float s0=uCam.x-half_,s1=min(uCam.x+half_,t);if(rd.y>0.)s1=min(s1,(top-ro.y)/rd.y);
  if(s1<=s0||ro.y+rd.y*s0>top||plume&&abs(rd.x*uCam.x)>8.)continue;
  int N=plume?9:18;float dt=(s1-s0)/float(N);
  for(int i=0;i<N;i++){vec3 p=ro+rd*(s0+dt*(float(i)+j));float r=length(p.xz),hgt=p.y-texture(uHM,p.xz/96.+.5).r;if(!plume&&(hgt>6.||r>33.))continue;
   vec3 q=p-stir(p);vec2 dir=q.xz/max(r,.5);
   // two phases of outward drift, blended, so the noise never stretches
   float ph=uT*.11,f0=fract(ph),f1=fract(ph+.5),w=abs(1.-2.*f0);
   vec3 a0=vec3(q.x-dir.x*f0*13.,q.y-uT*.25,q.z-dir.y*f0*13.)*.052,a1=vec3(q.x-dir.x*f1*13.,q.y-uT*.25,q.z-dir.y*f1*13.)*.052+.37;
   float m=mix(n3(a0*2.7+.2),n3(a1*2.7+.6),w),den;
   if(plume){float pf=length(vec2(r,(p.y-uHall.z)*.8));den=(exp(-pf*pf/7.)*1.3+.35*exp(-r*r/16.)*exp(-max(hgt,0.)/1.2))*(.25+1.4*smoothstep(.35,.75,m));}
   else{float n=mix(n3(a0),n3(a1),w),foot=uHall.z/uHall.w;
    den=exp(-max(hgt,0.)/(.28+.045*max(r-foot+6.,0.)))*smoothstep(4.,foot,r)*smoothstep(33.,foot+2.,r)*smoothstep(.40,.72,n*.68+m*.32)*1.5;}
   vec3 pl=p-uPool.xyz,L=uShaft*14.*beam(p)*thread(p)+uDustA*(.25+260./(dot(pl,pl)+70.))+uFog.rgb*.8;
   float al=1.-exp(-uSkirt*den*dt*rl);acc+=T*L*al;T*=1.-al;}}
 o=vec4(acc,T);
}`;

// smooth the edges of the still picture
const FS_EDGE = `#version 300 es
precision highp float; uniform sampler2D uBase; uniform vec2 uRes; out vec4 o;
float L(vec3 c){float l=dot(c,vec3(.3,.6,.1));return l/(1.+l);}
void main(){
 vec2 px=1./uRes,uv=gl_FragCoord.xy*px;vec3 m=texture(uBase,uv).rgb;
 float nw=L(texture(uBase,uv+px*vec2(-1,1)).rgb),ne=L(texture(uBase,uv+px).rgb),sw=L(texture(uBase,uv-px).rgb),se=L(texture(uBase,uv+px*vec2(1,-1)).rgb),c=L(m);
 float lo=min(c,min(min(nw,ne),min(sw,se))),hi=max(c,max(max(nw,ne),max(sw,se)));
 if(hi-lo>.035){vec2 d=vec2(-(nw+ne-sw-se),nw+sw-ne-se);d/=min(abs(d.x),abs(d.y))+max((nw+ne+sw+se)*.03,.008);d=clamp(d,-6.,6.)*px;
  vec3 a=.5*(texture(uBase,uv-d*.166).rgb+texture(uBase,uv+d*.166).rgb),b=a*.5+.25*(texture(uBase,uv-d*.5).rgb+texture(uBase,uv+d*.5).rgb);float l=L(b);m=l<lo||l>hi?a:b;}
 o=vec4(m,1);
}`;

// ---------- the grains ----------
const VS_GRAIN = GLSL_COMMON + GLSL_AIR + GLSL_SLIP + `
uniform int uKind; uniform float uShut,uPx; uniform vec2 uRes; uniform vec3 uSunC,uGlowG,uAmbG,uWire; uniform vec4 uAir; uniform vec2 uGust[64];
out vec3 vC; out float vA; out vec2 vQ; flat out vec2 vS; flat out float vZ;
#define GR 7.2
// how far a grain has fallen after t seconds and how fast it goes, with air holding it back
vec2 fall(float t,float v0,float vt){float x=GR*t/vt,e=exp(-2.*x);return vec2(v0*t+vt*vt/GR*(x+log(.5+.5*e)),v0+vt*(1.-e)/(1.+e));}
vec2 gust(float sp){float x=sp*12.8;float i=floor(x);int a=int(mod(i,64.)),b=int(mod(i+1.,64.));return mix(uGust[a],uGust[b],x-i);}
vec3 streamAt(float tau,float sp,vec4 h,vec4 g,vec4 k,out float amp){
 bool core=h.x<.80;
 // sand leaves the lip in breaths; faster breaths catch the slower ones on the way down, and it thins between them
 float v0=3.4+1.5*(vn1(sp*2.3)-.5)+1.1*(vn1(sp*7.)-.5)+.25*(g.w-.5);
 float vt=core?46.:mix(7.,24.,g.z);float H=uHall.x+7.;
 // it falls in strands: each has its place in the thread, turns slowly, and frays on its own
 float st=floor(h.z*26.);vec4 s4=h4(uint(st)+5000u,1u);float a1=s4.x*2.*PI+sp*(s4.y-.5)*.8,a2=h.w*91.7;vec2 u=vec2(cos(a1),sin(a1))*sqrt(s4.z),e=vec2(cos(a2),sin(a2))*sqrt(-2.*log(max(h.y,1e-4)))*.5;
 float D=H-uHall.z+.4;float tl=sqrt(2.*D/GR)*.8;for(int i=0;i<3;i++){vec2 f=fall(tl,v0,vt);tl-=(f.x-D)/f.y;}
 float t=min(tau,tl);vec2 fl=fall(t,v0,vt);float y=H-fl.x,v=fl.y;
 float neck=mix(1.,sqrt(3.4/v),.75),sway=t*t;
 vec2 q=(core?u*.20+e*.085:e*.30)*neck+(core?u*s4.w*.0085+e*.0035:e*.030*(.3+1.4*g.x))*sway;
 q+=vec2(vn1(sp*1.1+3.)-.5,vn1(sp*1.3+90.)-.5)*.013*sway+vec2(vn1(sp*4.1+31.)-.5,vn1(sp*3.7+9.)-.5)*.007*sway;
 if(!core)q+=vec2(vn1(y*.35+uT*.5+g.x*3.)-.5,vn1(y*.31-uT*.4+50.+g.x*3.)-.5)*.05*sway;
 q+=gust(sp)*(core?1.:1.7);
 amp=(core?1.:.42)*(.5+vn1(sp*7.+400.))*(.55+.9*vn1(sp*2.6+st*13.));
 if(tau<=tl)return vec3(q.x,y,q.y);
 // it lands: some of it hops and slides, the rest is taken in
 float s=tau-tl;float r0=length(q);y=min(y,coneH(r0));
 if(k.y>.40){amp*=smoothstep(.10,0.,s);return vec3(q.x,y,q.y);}
 float a3=k.x*2.*PI;vec2 o=vec2(cos(a3),sin(a3));float c=k.z*k.z;float vr=.2+2.9*c,vy=.15+2.5*k.w*k.w*k.w;
 float w=uHall.w,q1=2.*(vy+w*vr)/9.,r=0.,up=0.;
 if(s<q1){r=vr*s;up=(vy+w*vr)*s-4.5*s*s;}
 else{r=vr*q1;s-=q1;float v2=vr*.55,w2=vy*.3+.15,q2=2.*(w2+w*v2)/9.;if(s<q2){r+=v2*s;up=(w2+w*v2)*s-4.5*s*s;}else{r+=v2*q2;s-=q2;r+=1.6*(1.-exp(-s*.9))*(.4+g.x*2.);amp*=exp(-s*.9);}}
 vec2 z=q+o*r;amp*=.75;return vec3(z.x,ground(z)+up+.03,z.y);
}
vec3 slopeAt(float t,int i,vec4 h,vec4 g,out float amp){
 float R=uHall.z/uHall.w;
 if(h.x<.62){Slip s=slip(i%SLIPS);float lag=h.y*(s.front-s.from)*.95;float a=s.front-lag+.3*(g.x-.5);
  float gz=sqrt(-2.*log(max(h.z,1e-4)))*cos(g.y*2.*PI)*.55;float w=s.wide*(.5+a*.09);float c=gz*w-.12*sin(a*.7+float(i%SLIPS)*2.);
  // grains slip past the front and are overrun again
  a+=.5*sin(t*(1.+g.z*3.)+g.w*6.);
  vec2 p=s.dir*a+vec2(s.dir.y,-s.dir.x)*c;amp=.55*s.fade*smoothstep(R+2.5,R-3.,a)*(1.-h.y*.8);
  float r=length(p);return vec3(p.x,ground(p)+.02+.10*g.w*g.w*abs(sin(t*9.*(.5+g.x)+g.z*6.)),p.y);}
 float per=5.+7.*g.x,u=t/per+g.y;float f=fract(u);vec4 q=h4(uint(i)+7000u,uint(int(floor(u))+50));float an=-PI*.5+(q.x-.5)*3.8;
 float run=f+.055*sin(f*26.+g.w*6.);float r=mix(.5,R-2.,q.y)+run*per*(.8+1.4*g.z)*.8;amp=.5*smoothstep(0.,.1,f)*smoothstep(1.,.7,f)*smoothstep(R+1.,R-2.,r);
 an+=.02*sin(r*1.5+g.w*6.);vec2 p=vec2(cos(an),sin(an))*r;return vec3(p.x,ground(p)+.02,p.y);
}
vec3 skirtAt(float t,int i,vec4 h,vec4 g,out float amp){
 float R=uHall.z/uHall.w,per=5.+6.*g.x,u=t/per+g.y,f=fract(u);vec4 q=h4(uint(i)+90000u,uint(int(floor(u))+50));
 float an=q.x*2.*PI,go=1.3+2.2*g.z*g.z;float r=R-5.+q.y*11.+(1.-pow(1.-f,1.6))*per*go;
 // long, narrow, wandering, and only where a gust is
 float wob=an+.05*vn(vec2(an*5.,r*.12-t*.15)),sn=vn(vec2(wob*30.,r*.11-t*.36))*.6+.4*vn(vec2(wob*80.,r*.28-t*.8)),gs=vn(vec2(an*2.6+7.,r*.08-t*.24));
 amp=smoothstep(.46,.76,sn)*smoothstep(.30,.60,gs)*smoothstep(0.,.12,f)*smoothstep(1.,.5,f)*mix(.24,.75,q.w)*smoothstep(R+22.,R+8.,r);
 an+=.10*sin(r*.22+t*.2)*(q.z-.5);
 float hop=fract(t*mix(1.1,2.4,g.w)+q.w);vec2 p=vec2(cos(an),sin(an))*r;return vec3(p.x,ground(p)+.03+mix(.03,.45,q.z*q.z*q.z)*4.*hop*(1.-hop),p.y);
}
vec3 moteAt(float t,vec4 h,vec4 g,out float amp){
 vec3 b=vec3(uB.y>0.?48.:48.,uHall.x,38.);vec3 v=(g.xyz-.5)*vec3(.5,.34,.5)+vec3(.05,-.05,.03);
 vec3 p=mod(h.xyz*b+v*t+.6*vec3(sin(t*.31+g.x*9.),sin(t*.27+g.y*9.),cos(t*.23+g.z*9.)),b);
 float tw=sin(t*(.5+2.2*g.w)+h.w*40.);amp=.10+1.5*pow(max(tw,0.),10.);return p+vec3(-39.,0.,-14.);
}
void main(){
 int i=gl_InstanceID;vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);uint id=uint(i)*4u+uint(uKind);vec4 h=h4(id,1u),g=h4(id,2u);
 vec3 a,b,push=vec3(0);vec4 z=vec4(0);float amp=1.,am2,w=1.,tau=0.,sp=0.;
 if(uKind==0){float per=6.4,o=h.w*per,k=floor((uT+o)/per);tau=uT+o-k*per;sp=uT-tau;h=h4(id,uint(int(k)+20));g=h4(id,uint(int(k)+9000));z=h4(id,uint(int(k)+50000));a=streamAt(tau,sp,h,g,z,amp);}
 else if(uKind==1)a=slopeAt(uT,i,h,g,amp);
 else if(uKind==2)a=skirtAt(uT,i,h,g,amp);
 else{a=moteAt(uT,h,g,amp);vec2 d=a.xy-uAir.xy;float s=exp(-dot(d,d)/50.);push=vec3(uAir.zw,0.)*s*(1.+g.x*2.)+vec3(-d.y,d.x,0.)*s*.12*length(uAir.zw);a+=push;}
 // most grains are not to be seen at any moment, or are behind the cone; only the others are worked out twice, for their streak
 float bm=beam(a);
 if(amp<.01||uKind==3&&(bm<=0.||amp<.02)||uKind==1&&a.z>.3*length(a.xz)){gl_Position=vec4(2,2,2,1);vC=vec3(0);vA=0.;vQ=vec2(0);vS=vec2(1);vZ=0.;return;}
 if(uKind==0){b=streamAt(max(tau-uShut,0.),sp,h,g,z,am2);w=(.8+.7*g.x)*(a.y<uHall.z-.3||a.y<ground(a.xz)+1.2?.55:h.x<.80?1.:.75);}
 else if(uKind==1){b=slopeAt(uT-uShut*2.,i,h,g,am2);w=.75+.6*g.x;}
 else if(uKind==2){b=skirtAt(uT-uShut*3.,i,h,g,am2);w=.7+.6*g.x;}
 else{b=moteAt(uT-uShut,h,g,am2)+push;w=.75+.9*g.y*g.y;}
 vec3 A=project(a),B=project(b);vec2 pa=(A.xy*.5+.5)*uRes,pb=(B.xy*.5+.5)*uRes;vec2 d=pa-pb;float l=length(d);if(l>160.||length(a-b)>4.){d=vec2(0);l=0.;pb=pa;}
 d=l>1e-3?d/l:vec2(0,1);w*=uPx*uCam.x/A.z;float hw=max(w,1.)*.5+.6;vec2 nn=vec2(-d.y,d.x);
 vec2 e=c*2.-1.;vec2 P=mix(pb,pa,c.y)+nn*e.x*hw+d*e.y*hw;gl_Position=vec4(P/uRes*2.-1.,0,1);
 vQ=vec2(e.x*hw,(e.y*.5+.5)*(l+2.*hw)-hw);vS=vec2(max(w,1.)*.5,l);vZ=A.z;
 float cov=min(w,1.)*min(w,1.);vA=amp*cov*mix(1.,.55,clamp(l/30.,0.,1.));
 vec3 al=vec3(.62,.505,.378)*(.5+1.3*g.z*g.z);
 vec3 pl=a-uPool.xyz;float nr=1./(dot(pl,pl)+(uKind==0?60.:900.));
 vec3 L=uAmbG+uGlowG*nr*700.;float side=1.;
 if(uKind==0){
  // the thread is thick enough to have a lit side
  vec2 s=uSun.xz;float m=length(s);side=m>.2?.75+.5*clamp(-dot(a.xz,s)/m/.35,-1.,1.):1.;
  L+=uWire*mix(.35,1.,smoothstep(uHall.z,uHall.x,a.y))*side;
  if(a.y>uHall.x)bm=.25;}
 float ll=length(a-cam());
 if(uKind==1||uKind==2)L*=.5;
 vC=al*(L+uSunC*bm*side*mix(.21,.16,uWire.x/8.))*(uKind==3?1.6:1.);
 vC=vC*trans(A.z)+airlight(cam(),normalize(a-cam()),ll);
}`;
const FS_GRAIN = `#version 300 es
precision highp float; uniform sampler2D uGT; in vec3 vC; in float vA; in vec2 vQ; flat in vec2 vS; flat in float vZ; out vec4 o;
void main(){vec2 t=texelFetch(uGT,ivec2(gl_FragCoord.xy),0).xy;if(vZ>t.x+t.y+.9)discard;
 vec2 q=vec2(abs(vQ.x),max(max(-vQ.y,vQ.y-vS.y),0.));float d=length(q)-vS.x;float a=clamp(.5-d,0.,1.)*vA;if(a<.004)discard;o=vec4(vC*a,a);}`;

// ---------- lens and film ----------
const FS_DOWN = `#version 300 es
precision highp float; uniform sampler2D uSrc; uniform vec2 uPxl; uniform float uFirst; in vec2 v; out vec4 o;
void main(){vec2 uv=gl_FragCoord.xy*uPxl;vec2 p=.5/vec2(textureSize(uSrc,0))*2.;
 vec3 c=texture(uSrc,uv).rgb*4.+texture(uSrc,uv+p).rgb+texture(uSrc,uv-p).rgb+texture(uSrc,uv+vec2(p.x,-p.y)).rgb+texture(uSrc,uv+vec2(-p.x,p.y)).rgb;c/=8.;
 if(uFirst>0.)c=min(c,vec3(9.));o=vec4(c,1);}`.replace('in vec2 v; ', '');
const FS_UP = `#version 300 es
precision highp float; uniform sampler2D uSrc,uAdd; uniform vec2 uPxl; uniform float uMix; out vec4 o;
void main(){vec2 uv=gl_FragCoord.xy*uPxl,p=1./vec2(textureSize(uSrc,0));vec3 c=vec3(0);
 c+=texture(uSrc,uv+p*vec2(-1,0)).rgb+texture(uSrc,uv+p*vec2(1,0)).rgb+texture(uSrc,uv+p*vec2(0,1)).rgb+texture(uSrc,uv+p*vec2(0,-1)).rgb;c*=2.;
 c+=texture(uSrc,uv+p).rgb+texture(uSrc,uv-p).rgb+texture(uSrc,uv+p*vec2(1,-1)).rgb+texture(uSrc,uv+p*vec2(-1,1)).rgb;
 o=vec4(mix(texture(uAdd,uv).rgb,c/12.,uMix),1);}`;
const FS_FILM = `#version 300 es
precision highp float; precision highp int; uniform sampler2D uSrc,uBloom,uWide; uniform vec2 uRes; uniform float uExp,uGrain,uSeed; uniform vec3 uLift,uTint,uCast,uPaper; uniform vec2 uGlowK; uniform float uSeen,uCell; out vec4 o;
float dither(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h(vec2 p){uvec2 q=uvec2(p);uint n=q.x*1973u+q.y*9277u+uint(uSeed)*26699u;n=(n<<13u)^n;n=n*(n*n*15731u+789221u)+1376312589u;return float(n&0x7fffffffu)/2147483647.;}
void main(){
 vec2 uv=gl_FragCoord.xy/uRes,at=uv;float have=1.,est=1.;const float P=.10;
 // arriving, as the dunes do: each cell has had only so many samples, some none yet, and they land closer every time
 if(uSeen<11.){
  vec2 cell=floor(gl_FragCoord.xy/uCell);float N=exp2(max(0.,uSeen-1.4*uv.x))-.9;int full=int(min(N,28.));float got=step(1.-P*fract(min(N,28.)),dither(cell+700.));
  for(int i=0;i<full;i++)got+=step(1.-P,dither(cell+float(i)*23.7+40.));
  have=got>0.?1.:smoothstep(5.,6.6,uSeen);
  float few=got/max(P*min(N,28.),.05)*(1.-pow(1.-P,max(min(N,28.),1.))),many=1.+(dither(cell+311.)+dither(cell+517.)-1.)*2.4*sqrt((1.-P)/(P*max(N,1.)));
  est=mix(1.,max(0.,mix(few,many,smoothstep(12.,40.,N))),.7);
  float a=6.2832*dither(cell+211.),rad=sqrt(dither(cell+97.))*90.*exp(-uSeen*.75);at+=vec2(cos(a),sin(a))*rad*uCell/uRes;
 }
 vec3 c=texture(uSrc,at).rgb,b=texture(uBloom,at).rgb,w=texture(uWide,at).rgb;
 c=mix(c,b,uGlowK.x)+w*vec3(1.,.52,.28)*uGlowK.y;
 c*=uExp*uCast*est;
 float l=dot(c,vec3(.25,.6,.15));c=mix(vec3(l),c,uTint.x);
 c=1.-exp(-c*(1.+c*.18));               // shoulder
 c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),smoothstep(.7,1.,l)*.25);
 c=mix(c,c*c*(3.-2.*c),uTint.y);
 c=uLift+c*(1.-uLift);
 c=pow(c,vec3(1./2.2));
 float g=(h(gl_FragCoord.xy)+h(gl_FragCoord.xy+vec2(3.,71.)))-1.;float y=dot(c,vec3(.3,.6,.1));
 c+=g*uGrain*(.35+1.3*y*(1.-y)*2.);
 o=vec4(mix(uPaper,c,have),1);
}`;

// ================================================================

const lerp = (a, b, x) => a + (b - a) * x, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix3 = (a, b, x) => a.map((v, i) => lerp(v, b[i], x));
const mixLog = (a, b, x) => a.map((v, i) => v * Math.pow(b[i] / v, x));
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };

// two compositions: a wide frame with its quiet side on the left, a tall one with it below
const WIDE = {
  cam: [112, 4.2], hh: .262, foot: .205, axis: .64, hall: [44, 5, 11, .65],
  A: [11, .11, -22, .20], B: [42, .10, 31, .34], man: [-18.9, -2.4],
  day: [-1.9, -44, -4.6], dusk: [-29, -23.6, 13.6],
};
const TALL = {
  cam: [112, 4.6], hh: .345, foot: .30, axis: .60, hall: [49, 5, 9.5, .65],
  A: [10, .09, -12, .125], B: [40, .08, 17.5, .20], man: [-15.8, -3.0],
  day: [-1.7, -49, -4.2], dusk: [-17.6, -24.5, 15],
};
const PAPER = [[.878, .859, .827], [.066, .060, .062]];   // what the picture arrives on, as in the dunes

// opt: light (0 day .. 1 dusk), time (seconds), onlight(k) while the light moves, onseen(0 .. 12) while it arrives,
// paper(k): the colour it arrives on, glare: how blinded we are at first, asleep: draw nothing until wake(true)
export function hall(canvas, opt = {}) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const KEYS = 20, SKY = KEYS, PASSES = 8, SPP = 8, PATHS = 5, MOST = 21, GUSTS = 64, GUST_DT = 1 / 12.8;
  let P, tex3, W = 0, H = 0, sw = 0, sh = 0, R = {}, V = null, place, shape = "";
  let quality = 1, count = 1, spare = 1, awake = 0; const pace = pacer({ most: 40 }), near = within(canvas);
  let wanted = !opt.asleep, compiled = false, dead = false, paused = false, visible = false, shown = false, raf = 0, nap = 0;
  let warmed = false, busy = false, traced = 0, told = -1, clock = opt.time || 40, last = 0, frame = 0, seen = 0;
  // k runs from day to dusk at the pace of the dunes; s is where the sun is for it, easing at both ends
  let k = clamp(opt.light || 0), kTo = k, v = 0, s = smooth(0, 1, k);
  let litS = -1, n = 0, band = 0, bands = 1, baked = [], job = null;
  const gust = new Float32Array(GUSTS * 2), gustV = new Float32Array(GUSTS * 2);
  const air = { x: 0, y: 20, dx: 0, dy: 0, px: null, py: null, vx: 0, vy: 0, at: 0 };

  // ---------- small tools ----------
  function program(fs, vs = VS_FULL) {
    const p = gl.createProgram(), [a, b] = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, src]) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); gl.attachShader(p, o); return o; });
    gl.linkProgram(p); return { p, a, b, loc: null };
  }
  function ready(o) {
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error([gl.getShaderInfoLog(o.a), gl.getShaderInfoLog(o.b), gl.getProgramInfoLog(o.p)].join("\n"));
    o.loc = {}; const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(o.p, i); o.loc[u.name.replace("[0]", "")] = [gl.getUniformLocation(o.p, u.name), u.type]; }
  }
  let cur, unit;
  function use(pr, more) { cur = pr; unit = 0; gl.useProgram(pr.p); for (const k in V) put(k, V[k]); for (const k in more) put(k, more[k]); }
  function put(k, v) {
    const u = cur.loc[k]; if (!u) return; const l = u[0];
    switch (u[1]) {
      case gl.FLOAT: gl.uniform1f(l, v); break;
      case gl.INT: gl.uniform1i(l, v); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(l, v); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(l, v); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(l, v); break;
    }
  }
  function bind(list) {
    for (const k in list) { const u = cur.loc[k]; if (!u) continue; const kind = u[1] === gl.SAMPLER_3D ? gl.TEXTURE_3D : u[1] === gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, list[k]); gl.uniform1i(u[0], unit++); }
  }
  function texture(w, h, f, filter = gl.LINEAR) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  function target(w, h, ...texs) {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    texs.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(texs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return { f, w, h, t: texs[0], texs };
  }
  function drop(...names) {
    for (const k of names) { for (const r of [].concat(R[k] || [])) { if (r.f) { gl.deleteFramebuffer(r.f); r.texs.forEach(t => gl.deleteTexture(t)); } else gl.deleteTexture(r); } delete R[k]; }
  }
  function draw(r) { gl.bindFramebuffer(gl.FRAMEBUFFER, r ? r.f : null); gl.viewport(0, 0, r ? r.w : W, r ? r.h : H); put("uRes", [r ? r.w : W, r ? r.h : H]); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  // tiling noise for the dust
  function noise3() {
    const N = 64, d = new Uint8Array(N * N * N), f = new Float32Array(N * N * N); let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [per, amp] of [[4, .5], [8, .27], [16, .15], [32, .08]]) {
      const g = new Float32Array(per ** 3).map(rnd), idx = [], fr = [];
      for (let i = 0; i < N; i++) { const x = i / N * per, a = Math.floor(x), t = x - a; idx.push([a % per, (a + 1) % per]); fr.push(t * t * (3 - 2 * t)); }
      for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) {
        const [z0, z1] = idx[z], [y0, y1] = idx[y], fz = fr[z], fy = fr[y], A = (z0 * per + y0) * per, B = (z0 * per + y1) * per, C = (z1 * per + y0) * per, D = (z1 * per + y1) * per;
        for (let x = 0; x < N; x++, o++) { const [a, b] = idx[x], u = fr[x], q = i => g[i + a] + (g[i + b] - g[i + a]) * u; f[o] += amp * lerp(lerp(q(A), q(B), fy), lerp(q(C), q(D), fy), fz); }
      }
    }
    for (let i = 0; i < d.length; i++) d[i] = clamp(f[i]) * 255;
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, N, N, N, 0, gl.RED, gl.UNSIGNED_BYTE, d);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
    return t;
  }

  // ---------- the sun ----------
  function sunAt(x) {
    const a = place.dayN, b = place.duskN, w = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)), k = Math.sin(w);
    return norm(a.map((v, i) => (Math.sin((1 - x) * w) * v + Math.sin(x * w) * b[i]) / k));
  }
  // where the middle of the shaft lands
  function landing(d) {
    const [Hc, , hc, k] = place.hall, A = place.A; let t = Hc / -d[1];
    const l = Math.hypot(d[0], d[2]), tc = (Hc - hc) / (-d[1] - k * l); if (tc > 0 && l * tc < hc / k) t = Math.min(t, tc);
    const ta = (A[0] + Hc * A[1]) / (d[2] - d[1] * A[1]); if (ta > 0 && d[0] * ta < A[2] + (Hc + d[1] * ta) * A[3]) t = Math.min(t, ta);
    return [d[0] * t, Hc + d[1] * t, d[2] * t];
  }

  // ---------- the light, as colours ----------
  let film, arriving = true;
  function look(x) {
    const warm = smooth(.15, .95, x), d = sunAt(x);
    const sun = mix3([6.2, 5.6, 4.72], [19, 7.0, 2.05], warm), sky = mixLog([5.2, 5.0, 4.7], [1.5, .62, .34], warm);
    const ind = mix3([1, .94, .855], [1, .50, .26], warm), gain = lerp(17.4, 6.8, warm), haze = lerp(1, .40, smooth(.1, .9, x));
    V = {
      ...place.V, uSun: d, uT: clock,
      uSunC: sun, uBounce: sun.map((v, i) => v * gain * lerp(1, [1, .9, .82][i], .7)), uSkyC: sky.map(v => v * lerp(3.2, 1.2, warm)),
      uFill: mixLog([.17, .158, .14], [.030, .017, .015], warm), uSkyDisc: mix3([2.3, 2.1, 1.75], [2.2, .80, .28], warm),
      uStone: [.36, .335, .305], uSand: [.62, .505, .378],
      uFog: [...mixLog([.41, .364, .300], [.0335, .0200, .0205], smooth(.05, .95, x)), lerp(1 / 88, 1 / 100, warm)],
      uPool: [...landing(d), 7], uGlowP: ind.map(v => v * .065 * haze), uGlowO: mix3([.20, .19, .172], [.12, .046, .019], warm),
      uShaft: mix3([.040, .0368, .0315], [.050, .0186, .0055], warm), uDustA: ind.map((v, i) => v * lerp(.36, .11, warm) * [1, .94, .82][i]), uSkirt: .30,
      uAmbG: mix3([.56, .52, .46], [.05, .025, .02], warm), uGlowG: ind.map(v => v * lerp(.75, 1.9, warm)), uWire: mix3([0, 0, 0], [7.5, 2.5, .68], smooth(.25, 1, x)),
      uAir: [air.x, air.y, air.dx, air.dy],
    };
    const q = clamp(x) * (KEYS - 1); let a = Math.floor(q), b = Math.min(a + 1, KEYS - 1);
    const near = i => { for (let j = 0; j < KEYS; j++) { if (baked[i - j]) return i - j; if (baked[i + j]) return i + j; } return i; };
    if (!baked[a] || !baked[b]) { a = near(a); b = near(b); }
    V.uKey = [a, b, q - Math.floor(q)]; V.uSkyLayer = SKY;
    film = {
      uExp: lerp(1.56, 1.6, x), uLift: mix3([.017, .0155, .014], [.0085, .0055, .006], warm), uTint: [lerp(.9, 1, warm), lerp(.42, .12, warm), 0], uCast: mix3([1.045, .985, .925], [1, 1, 1], warm),
      uGlowK: [lerp(.10, .12, warm), lerp(.035, .06, warm)], uGrain: lerp(.036, .04, warm), uPaper: opt.paper ? opt.paper(k) : mix3(PAPER[0], PAPER[1], s),
    };
  }

  // ---------- sizes ----------
  function size(later) {
    const cw = canvas.clientWidth || 2, ch = canvas.clientHeight || 2, most = opt.most || 5.6e6; let q = Math.min(devicePixelRatio || 1, 2);
    if (cw * ch * q * q > most) q = Math.sqrt(most / (cw * ch));
    const w = Math.max(2, Math.round(cw * q)), h = Math.max(2, Math.round(ch * q));
    if (shape !== w + "x" + h) { W = canvas.width = w; H = canvas.height = h; shape = w + "x" + h; build(later); }
    if (!R.lit) pixels(later);
  }
  // what depends on the shape of the frame: the composition, the lie of the sand, the bounced light
  function build(later) {
    drop(...Object.keys(R)); const a = W / H, p = a < .9 ? TALL : WIDE, hh = p.hh;
    place = { ...p, dayN: norm(p.day), duskN: norm(p.dusk), V: { uCam: [...p.cam, hh, a], uShift: [(.5 - p.axis) * 2 * hh * a, hh * (1 - 2 * p.foot)], uHall: p.hall, uA: p.A, uB: p.B, uMan: [p.man[0], 0, p.man[1]] } };
    const F = gl.RGBA16F, q = Math.sqrt(1.15e5 / (W * H)), w = Math.round(W * q), h = Math.round(H * q);
    R.slip = target(9, 2, texture(9, 2, F, gl.NEAREST)); R.hm = target(640, 640, texture(640, 640, gl.RG16F));
    R.low = target(w, h, texture(w, h, F, gl.NEAREST)); R.sum = target(w, h, texture(w, h, F, gl.NEAREST));
    R.gi = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, R.gi); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, F, w, h, KEYS + 1);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.NEAREST);
    R.layer = { f: gl.createFramebuffer(), w, h, texs: [] };
    V = { ...place.V, uSun: place.dayN, uT: 0 }; gl.disable(gl.BLEND); use(P.height); draw(R.hm);
    // the figure stands on whatever sand is there
    const at = new Float32Array(4), m = place.V.uMan; gl.readPixels(...[m[0], m[2]].map(v => Math.round((v / 96 + .5) * 640)), 1, 1, gl.RGBA, gl.FLOAT, at); m[1] = at[0] - .06;
    use(P.low); draw(R.low);
    baked = []; job = null; if (!later) needed();
  }
  // what depends on how many pixels we can afford
  function pixels(later) {
    const w0 = sw, h0 = sh; sw = Math.round(W * quality); sh = Math.round(H * quality); const same = R.geo && w0 === sw && h0 === sh; drop("raw", "lit", "scene", "dust", "down", "up"); if (!same) drop("geo");
    const F = gl.RGBA16F, one = (w, h) => target(w, h, texture(w, h, F));
    if (!same) { R.geo = target(sw, sh, texture(sw, sh, gl.RG16F, gl.NEAREST), texture(sw, sh, F, gl.NEAREST)); traced = 0; } R.lit = one(sw, sh); R.scene = one(sw, sh);
    const q = Math.sqrt(3.4e5 / (W * H)); R.dust = one(Math.round(W * q), Math.round(H * q));
    R.down = []; R.up = []; let w = sw >> 1, h = sh >> 1;
    for (let i = 0; i < 7 && h > 6 && w > 6; i++) { R.down.push(one(w, h)); if (i) R.up.push(one(R.down[i - 1].w, R.down[i - 1].h)); w >>= 1; h >>= 1; }
    litS = -1; if (!later) trace(1);
  }
  // what every pixel looks at, down to a part of the picture
  function trace(to) {
    if (traced >= to) return; const a = Math.floor(sh * traced), b = Math.floor(sh * to); traced = to;
    V = { ...place.V, uSun: place.dayN, uT: 0 }; gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, a, sw, b - a); use(P.geo); draw(R.geo); gl.disable(gl.SCISSOR_TEST);
  }

  // ---------- bounced light, in layers ----------
  function pass(layer, i) {
    V = { ...place.V, uSun: layer === SKY ? place.dayN : sunAt(layer / (KEYS - 1)), uT: 0 };
    use(P.gi, { uPass: i + 1, uSpp: SPP, uSky: layer === SKY ? 1 : 0 }); bind({ uLow: R.low.t });
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.sum.f); if (!i) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); draw(R.sum); gl.disable(gl.BLEND);
  }
  function settle(layer) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.layer.f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, R.gi, 0, layer);
    use(P.blur, { uScale: 1 / (PASSES * SPP) }); bind({ uSrc: R.sum.t, uLow: R.low.t }); draw(R.layer); baked[layer] = true;
  }
  function bake(layer) { if (!baked[layer]) { for (let i = 0; i < PASSES; i++) pass(layer, i); settle(layer); job = null; } }
  function needed() { const c = s * (KEYS - 1); bake(SKY); bake(Math.floor(c)); bake(Math.ceil(c)); }
  // the other sun positions are filled in while nobody is waiting, nearest first
  function chore() {
    if (!job) { const c = s * (KEYS - 1); let best = -1; for (let i = 0; i < KEYS; i++) if (!baked[i] && (best < 0 || Math.abs(i - c) < Math.abs(best - c))) best = i; if (best < 0) return; job = { layer: best, i: 0 }; }
    pass(job.layer, job.i++); if (job.i === PASSES) { settle(job.layer); job = null; }
  }

  // ---------- a breath of air ----------
  function wind(dt) {
    const f = Math.exp(-dt * 6), slack = Math.exp(-dt * .5); air.vx *= f; air.vy *= f;
    air.dx = clamp((air.dx + air.vx * dt * .5) * slack, -5, 5); air.dy = clamp((air.dy + air.vy * dt * .5) * slack, -5, 5);
    // the thread is a row of slugs; each keeps the push it was given while it falls
    const near = Math.exp(-air.x * air.x / 40), top = place.hall[0] + 7, first = Math.floor(clock / GUST_DT);
    for (let j = 0; j < GUSTS; j++) {
      const i = first - j, m = ((i % GUSTS) + GUSTS) % GUSTS * 2, age = clock - i * GUST_DT;
      if (j === GUSTS - 1 || age < 0.1) { gust[m] = gust[m + 1] = gustV[m] = gustV[m + 1] = 0; continue; }
      const d = top - 3.4 * age - 3.4 * age * age - air.y, p = near * Math.exp(-d * d / 26) * dt;
      gustV[m] = (gustV[m] + clamp(air.vx, -40, 40) * p * .55) * slack; gustV[m + 1] = (gustV[m + 1] + clamp(air.vy, -40, 40) * p * .2) * slack;
      gust[m] = clamp(gust[m] + gustV[m] * dt, -3, 3); gust[m + 1] = clamp(gust[m + 1] + gustV[m + 1] * dt, -3, 3);
    }
  }
  addEventListener("pointermove", e => {
    if (!place || !visible) return; const b = canvas.getBoundingClientRect(), nx = (e.clientX - b.left) / b.width * 2 - 1, ny = 1 - (e.clientY - b.top) / b.height * 2, C = place.V.uCam, S = place.V.uShift;
    const x = (nx * C[2] * C[3] + S[0]) * C[0], y = (ny * C[2] + S[1]) * C[0] + C[1], t = performance.now();
    if (air.px !== null && t - air.at < 120) { const q = Math.max(t - air.at, 4) / 1000; air.vx = lerp(air.vx, clamp((x - air.px) / q, -60, 60), .3); air.vy = lerp(air.vy, clamp((y - air.py) / q, -60, 60), .3); }
    air.px = air.x = x; air.py = air.y = y; air.at = t;
  }, { passive: true });

  // ---------- a frame ----------
  const N = { stream: 190000, slope: 132000, skirt: 165000, motes: 70000 };
  function grains(kind, n, w) { put("uKind", kind); put("uPx", w * sh / 900 * .262 / place.hh); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(n)); }
  // the still picture as the layers give it, at once
  function first() {
    const F = gl.RGBA16F; if (!R.raw) R.raw = target(sw, sh, texture(sw, sh, F));
    use(P.lit); bind({ uGT: R.geo.texs[0], uGN: R.geo.texs[1], uLow: R.low.t, uGI: R.gi }); draw(R.raw);
    use(P.edge); bind({ uBase: R.raw.t }); draw(R.lit); litS = s; n = arriving ? 0 : PATHS; arriving = false; band = 0; bands = Math.ceil(sw * sh / 3.2e5);
  }
  // One sample more, a band of the picture at a time so that no frame is long. An arrival starts with a few samples of
  // real paths of light (n up to PATHS), which is where its noise comes from; then samples lit from the layers take over
  function sample(whole) {
    if (!band) { n++; bands = Math.ceil(sw * sh / 3.2e5 * spare); } const paths = n <= PATHS, y = Math.floor(sh * band / bands), y1 = whole ? sh : Math.floor(sh * (band + 1) / bands);
    gl.enable(gl.BLEND); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); gl.blendColor(0, 0, 0, paths ? 1 / n : 1 / (n - PATHS + 2)); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, sw, y1 - y);
    use(P.sample, { uJit: [n * .7548776662 % 1 - .5, n * .5698402910 % 1 - .5], uNth: n, uPaths: paths ? 1 : 0 }); bind({ uGT: R.geo.texs[0], uGN: R.geo.texs[1], uLow: R.low.t, uGI: R.gi }); draw(R.lit);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); band = whole ? 0 : (band + 1) % bands; if (n >= MOST && !band) drop("raw");
  }
  // they stand and look at the falling sand
  let body = figure(gl, { pose: "stand" });
  function traveller() {
    if (!body.ready()) return; const m = place.V.uMan, d = m[2] - -place.V.uCam[0], high = 2.42 / (d * 2 * place.hh), S = V.uSun, pool = V.uPool;
    // how much of the shaft falls on them, and where the brightest place is from there
    const a = (m[1] + 1.5 - place.hall[0]) / S[1], off = Math.hypot(m[0] - S[0] * a, m[2] - S[2] * a), on = 1 - smooth(place.hall[1] - .9, place.hall[1] + .9, off), to = [pool[0] - m[0], pool[1] + 2.5 - m[1], pool[2] - m[2]], far = Math.hypot(...to);
    const L = norm(to).map((v, i) => lerp(v, -S[i], on)), warm = smooth(.15, .95, s), key = V.uBounce.map((v, i) => v * lerp(5.5, 80, warm * warm) / (far * far + 400) + V.uSunC[i] * on * .55), fill = V.uFill.map((v, i) => v * 1.5 + V.uSkyC[i] * lerp(.010, .004, warm));
    const f = body.draw({ px: high * sh, time: calm ? 9 : clock, wind: .2, yaw: 1.15, pitch: .01, sun: L }); if (!f) return;
    use(P.man, { uBox: f.box, uKeyC: key, uFillC: fill }); bind({ uGT: R.geo.texs[0], uDust: R.dust.t, uFig: f.tex });
    const c = project(m), w = high * .8 * sh, x = (c[0] * .5 + .5) * sw, y = (c[1] * .5 + .5) * sh; gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.max(0, x - w), Math.max(0, y - high * sh * .1), 2 * w, high * sh * 1.25);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); draw(R.scene); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
  }
  const project = q => { const C = place.V.uCam, H = place.V.uShift, z = q[2] + C[0]; return [(q[0] / z - H[0]) / (C[2] * C[3]), ((q[1] - C[1]) / z - H[1]) / C[2]]; };
  if (calm) { const wait = () => body.ready(true) ? run() : setTimeout(wait, 120); setTimeout(wait, 120); }
  // only: one part of it, for warming up
  function paint(only) {
    const part = i => only === undefined || only === i;
    look(s); if (part(0)) { if (litS !== s) first(); else if ((n < MOST || band) && v === 0) sample(); }
    const geo = { uGT: R.geo.texs[0], uGN: R.geo.texs[1] };
    if (part(1)) { use(P.slips); draw(R.slip); }
    if (part(2)) { use(P.dust, { uFull: [sw, sh] }); bind({ ...geo, uHM: R.hm.t, uN3: tex3 }); draw(R.dust); }
    if (part(3)) { use(P.base); bind({ ...geo, uLit: R.lit.t, uLow: R.low.t, uGI: R.gi, uSlip: R.slip.t, uDust: R.dust.t }); draw(R.scene); traveller(); }
    if (part(4)) { use(P.grain, { uRes: [sw, sh], uShut: 1 / 40 }); bind({ ...geo, uHM: R.hm.t, uSlip: R.slip.t }); gl.uniform2fv(cur.loc.uGust[0], gust);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const q = count * (quality < 1 ? .8 : 1);
    grains(2, N.skirt * q, .25); grains(1, N.slope * q, .27); grains(3, N.motes * q, .44); grains(0, N.stream * q, .42); gl.disable(gl.BLEND); }
    if (part(5)) { R.down.forEach((r, i) => { use(P.down, { uPxl: [1 / r.w, 1 / r.h], uFirst: i ? 0 : 1 }); bind({ uSrc: i ? R.down[i - 1].t : R.scene.t }); draw(r); });
    let from = R.down[R.down.length - 1]; for (let i = R.up.length - 1; i >= 0; i--) { const r = R.up[i]; use(P.up, { uPxl: [1 / r.w, 1 / r.h], uMix: .62 }); bind({ uSrc: from.t, uAdd: R.down[i].t }); draw(r); from = r; } }
    if (part(6)) { use(P.film, { ...film, uExp: film.uExp * (1 + (opt.glare || 0) * Math.exp(-seen * .42)), uSeed: calm ? 5 : frame % 997, uSeen: seen, uCell: W / Math.max(1, canvas.clientWidth) >= 1.6 ? 2 : 1 }); bind({ uSrc: R.scene.t, uBloom: R.up[0].t, uWide: R.up[Math.min(3, R.up.length - 1)].t }); draw(null); }
  }
  function step(now) {
    raf = requestAnimationFrame(step); const keep = pace.pace(now, awake > 1.5 && v === 0); if (keep === 1 || !near.seen && awake > 1) return; if (keep) { if (n < MOST && spare < 4) spare *= 2; else if (count > .75) count = .6; else if (quality > .55) { quality = quality > .8 ? .75 : .5; pixels(); } else if (count > .4) count = .35; }
    const gap = last ? now - last : 16; last = now; const dt = Math.min(gap, 50) / 1000; frame++; clock += dt; awake += dt;
    if (shown) seen = Math.min(12, seen + dt * lerp(4.6, 6.6, clamp(seen / 8)));
    // the same law as the dunes, so both move together; it can be turned round at any point
    if (k !== kTo) { const d = Math.sign(kTo - k); v = lerp(v, d / 4.4, Math.min(1, dt * 3)); k = clamp(k + v * dt); if (d > 0 ? k >= kTo : k <= kTo) { k = kTo; v = 0; } s = smooth(0, 1, k); if (opt.onlight) opt.onlight(k); } else v = 0;
    wind(dt); paint(); if (awake > .5) chore(); if (opt.onseen && told !== seen) opt.onseen(told = seen);
  }
  // no motion wanted: a finished frame, and another when something changes
  function whole() { k = kTo; s = smooth(0, 1, k); seen = 12; if (opt.onlight) opt.onlight(k); const c = s * (KEYS - 1); bake(Math.floor(c)); bake(Math.ceil(c)); paint(); band = 0; while (n < MOST) { look(s); sample(true); } paint(); if (opt.onseen) opt.onseen(told = seen); }
  function run() {
    cancelAnimationFrame(raf); raf = 0; clearTimeout(nap); if (!compiled || dead) return;
    if (visible && wanted && !document.hidden) { size(); last = 0; if (calm) whole(); else if (!paused) raf = requestAnimationFrame(step); }
    // out of sight for a good while: give the large textures back
    else if (R.lit) nap = setTimeout(() => { drop("raw", "lit", "scene", "dust", "down", "up"); }, 45000);
  }

  // ---------- starting ----------
  function init() {
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return false;
    const par = gl.getExtension("KHR_parallel_shader_compile"); R = {}; shape = ""; compiled = false;
    P = { geo: program(FS_GEO), low: program(FS_GEO_LOW), height: program(FS_HEIGHT), slips: program(FS_SLIPS), gi: program(FS_GI), blur: program(FS_GI_BLUR), lit: program(FS_LIT), sample: program(FS_SAMPLE), base: program(FS_BASE), dust: program(FS_DUST), edge: program(FS_EDGE), grain: program(FS_GRAIN, VS_GRAIN), man: program(FS_MAN), down: program(FS_DOWN), up: program(FS_UP), film: program(FS_FILM) };
    // shaders are compiled in the background where the browser can say when they are done
    const wait = () => {
      if (gl.isContextLost()) return; if (par && !Object.values(P).every(o => gl.getProgramParameter(o.p, par.COMPLETION_STATUS_KHR))) return setTimeout(wait, 16);
      try { Object.values(P).forEach(ready); } catch (e) { console.error(e); dead = true; return; }
      tex3 = noise3(); gl.bindVertexArray(gl.createVertexArray()); compiled = true; run();
    };
    wait(); return true;
  }
  if (!init()) return null;
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); compiled = false; cancelAnimationFrame(raf); }); canvas.addEventListener("webglcontextrestored", () => { body = figure(gl, { pose: "stand" }); warmed = false; init(); });
  let late = 0; new ResizeObserver(() => { clearTimeout(late); late = setTimeout(() => { if (compiled && visible && R.geo) { size(); if (calm || paused) paint(); } }, 120); }).observe(canvas);
  document.addEventListener("visibilitychange", run);
  new IntersectionObserver(e => { const x = e[e.length - 1], was = visible; visible = x.intersectionRatio > .001; if (x.intersectionRatio > .3) shown = true; if (visible !== was) run(); }, { rootMargin: "5% 0px", threshold: [0, .002, .31] }).observe(canvas);

  return {
    light(x) { kTo = clamp(x); if (calm) run(); },
    pause(p) { paused = !!p; run(); },
    // draw, or give the graphics card back to somebody else
    wake(on) { if (wanted !== !!on) { wanted = !!on; if (wanted && R.gi) needed(); if (wanted && R.lit) trace(1); run(); } },
    // get the slow things done before anybody looks, one at a time. whole: the first use of every program too
    warm(whole) {
      if (!compiled || dead || wanted || calm || busy || (R.lit && traced >= 1 && (!whole || warmed))) return; busy = true; clearTimeout(nap); size(true);
      const c = s * (KEYS - 1), todo = [];
      for (let i = 1; i <= 36; i++) todo.push(() => trace(i / 36));
      for (const layer of new Set([SKY, Math.floor(c), Math.ceil(c)])) if (!baked[layer]) for (let i = 0; i < PASSES; i++) todo.push(() => { if (baked[layer]) return; pass(layer, i); if (i === PASSES - 1) settle(layer); });
      if (whole && !warmed) for (const i of [0, 0, 1, 2, 3, 4, 5, 6]) todo.push(() => paint(i)); if (whole) warmed = true;
      const next = () => { if (wanted || !R.lit) return busy = false; const job = todo.shift(); if (job) { job(); setTimeout(next, whole ? 45 : 24); } else { busy = false; litS = -1; run(); } }; next();
    },
    // the one program that takes long enough to notice: to be called while the picture outside is still noise
    prime() { if (!compiled || dead || wanted || calm) return false; size(true); trace(1 / 36); pass(SKY, 0); return true; },
    // the light is already at x: no swinging round to it
    at(x) { k = kTo = clamp(x); v = 0; s = smooth(0, 1, k); if (R.gi) needed(); },
    // let it arrive out of the noise again
    reveal() { seen = 0; shown = true; arriving = true; litS = -1; if (calm) run(); },
    state: () => ({ k, n, seen, W, H, quality, count, layers: baked.filter(Boolean).length, awake: !!R.geo, visible, warmed }),
    // a given moment, finished (seen 12) or part of the way out of the noise; samples 0 is the picture while the light moves
    probe(x, t, at = 12, samples = MOST) { paused = true; cancelAnimationFrame(raf); size(); k = kTo = clamp(x); s = smooth(0, 1, k); if (t) clock = t; const c = s * (KEYS - 1); bake(Math.floor(c)); bake(Math.ceil(c)); litS = -1; arriving = true; look(s); first(); while (n < samples) sample(true); const m = n; n = MOST; seen = at; paint(); n = m; if (opt.onlight) opt.onlight(k); },
  };
}
