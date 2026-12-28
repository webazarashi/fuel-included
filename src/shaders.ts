import { MORPH_END, MORPH_START, RADIUS, SIDE } from './grid'

export const scene = `
layout(std140) uniform Scene {
  vec4 rightAxis, upAxis, forwardAxis, eye, origin, sun, haze, zenith, storm, bike;
};
#define time eye.w
#define farPlane forwardAxis.w
#define day sun.w
uniform sampler2D grain;
float noiseAt(vec2 p) { return textureLod(grain,(p+.5)/256.,0.).r; }
vec4 project(vec3 p) {
  vec3 v=p-eye.xyz;
  float d=dot(v,forwardAxis.xyz);
  return vec4(dot(v,rightAxis.xyz)/rightAxis.w,dot(v,upAxis.xyz)/upAxis.w,
    d*1.00004-.32,d);
}
vec3 shadowPosition(vec3 p) {
  vec3 dir=normalize(vec3(sun.x,max(.32,sun.y),sun.z));
  vec3 across=normalize(vec3(dir.z,0.,-dir.x));
  vec3 up=cross(dir,across);
  vec3 q=p-vec3(origin.z,bike.x,origin.w);
  return vec3(dot(across,q)/30.,dot(up,q)/30.,-dot(dir,q)/112.);
}
float headlight(vec3 p) {
  vec2 offset=p.xz-origin.zw;
  float forward=dot(offset,bike.yz);
  float side=abs(dot(offset,vec2(bike.z,-bike.y)));
  float cone=1.-smoothstep(.08,.29,side/max(1.,forward+5.));
  return cone*smoothstep(.5,4.,forward)*(1.-smoothstep(6.,54.,length(offset)))*(1.-day);
}
vec3 horizon(vec3 dir) {
  float light=pow(max(0.,dot(dir,sun.xyz)),5.);
  return haze.rgb+vec3(.12,.21,.23)*light*day;
}
vec3 windblownSand() {
  return mix(vec3(.185,.205,.265),vec3(.755,.655,.54),day);
}
vec3 atmosphere(vec3 c,vec3 delta) {
  float d=length(delta);
  vec3 dir=delta/max(.01,d);
  vec3 fog=horizon(dir);
  float amount=(1.-exp(-d*.00128))*.84;
  amount=mix(amount,1.,smoothstep(farPlane*.57,farPlane,d));
  vec2 toStorm=storm.xy-eye.xz;
  float wall=length(dir.xz*clamp(dot(toStorm,dir.xz),0.,d)-toStorm);
  float dust=(1.-smoothstep(260.,1330.,wall))*smoothstep(0.,420.,d);
  dust=max(dust,storm.z*(1.-exp(-d*.017)));
  return mix(mix(c,fog,amount),windblownSand(),dust*.89);
}
vec3 lighting(vec3 n) {
  float direct=max(dot(n,sun.xyz),0.);
  vec3 ambient=mix(vec3(.21,.28,.44),vec3(.57,.55,.55),day);
  vec3 key=mix(vec3(1.08,.99,.82),vec3(1.32,.86,.48),haze.w);
  return ambient*(.72+.28*n.y)+key*(direct+.13)*day;
}
vec3 finishColor(vec3 c,vec2 frag) {
  vec2 uv=frag*.00390625;
  return c+(textureLod(grain,uv,0.).g-.5)*.023;
}
`

export const skyVert = `
out vec2 uv;
void main(){
  uv=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(uv,1.,1.);
}`

export const skyFrag = scene + `
in vec2 uv;
out vec4 color;
void main() {
  vec3 dir=normalize(forwardAxis.xyz+rightAxis.xyz*uv.x*rightAxis.w+upAxis.xyz*uv.y*upAxis.w);
  float h=max(0.,dir.y);
  vec3 sky=mix(horizon(dir),zenith.rgb,1.-exp(-h*4.2));
  sky=mix(sky,zenith.rgb*.66,smoothstep(.33,1.,h));
  float r=length(sun.xyz-dir);
  float glow=exp(-r*5.);
  sky+=vec3(.86,.44,.12)*glow*(.45+.55*haze.w)*day;
  float disk=1.-smoothstep(.045,.048,r);
  sky=mix(sky,vec3(1.,1.,.88),disk*day);
  vec2 p=dir.xz/max(.035,h+.052)*vec2(1.7,3.8)+vec2(time*.048,0.);
  float cloud=.53*noiseAt(p)+.28*noiseAt(p*2.6)+.13*noiseAt(p*6.1)+.06*noiseAt(p*14.);
  float coverage=smoothstep(.54,.72,cloud)*smoothstep(.018,.12,h);
  vec3 vapor=mix(vec3(.34,.34,.42),vec3(1.,.96,.87),day);
  vapor-=vec3(.08,.17,.20)*haze.w*(1.-glow);
  sky=mix(sky,vapor+glow*.48,coverage*.73*(1.-disk*.83));
  vec2 toStorm=storm.xy-eye.xz;
  float rangeToWall=length(toStorm);
  vec2 axis=toStorm/max(.01,rangeToWall);
  vec2 view=dir.xz/max(.001,length(dir.xz));
  float wall=smoothstep(.54,.91,dot(axis,view))*(1.-smoothstep(2900.,5500.,rangeToWall));
  if(wall>0. && h<.32) {
    float across=dot(view,vec2(axis.y,-axis.x));
    float billow=noiseAt(vec2(across*3.8-time*.052,6.*h+17.))-.5;
    float sweep=noiseAt(vec2(across*9.-time*.21,h*39.+billow*1.6))-.5;
    float veil=1.-smoothstep(.015,.265,h-.064*billow-.013*sweep);
    vec3 sand=windblownSand()+vec3(.135,.16,.18)*smoothstep(.0,.235,h);
    sky=mix(sky,sand,wall*veil*(.87+.12*sweep+.08*billow));
  }
  sky=mix(sky,windblownSand(),storm.z*.86);
  if(day<.94) {
    vec2 star=dir.xz/(.22+h)*330.;
    float fleck=step(.991,noiseAt(floor(star)))*(1.-smoothstep(.04,.29,length(fract(star)-.5)));
    sky+=vec3(fleck*(1.-day)*smoothstep(.08,.3,h));
  }
  sky*=1.-.075*dot(uv,uv);
  color=vec4(finishColor(sky,gl_FragCoord.xy),1.);
}`

export const landVert = scene + `
layout(location=0) in vec4 terrain;
layout(location=1) in vec4 weights;
layout(location=2) in vec3 slope;
uniform vec3 grid;
out vec3 pos;
out vec3 normalV;
out vec4 soil;
out vec3 paths;
void main(){
  vec2 ij=vec2(gl_VertexID % ${SIDE}, gl_VertexID / ${SIDE})-${RADIUS}.;
  vec2 xz=grid.xy+ij*grid.z;
  vec2 rel=abs(xz-origin.zw)/grid.z;
  float morph=smoothstep(${MORPH_START}.,${MORPH_END}.,max(rel.x,rel.y));
  pos=vec3(xz.x,mix(terrain.x,slope.z,morph),xz.y);
  normalV=vec3(slope.x,1.,slope.y);
  soil=weights;
  paths=terrain.yzw;
  gl_Position=project(pos);
}`

export const landFrag = scene + `
uniform highp sampler2DShadow shadows;
in vec3 pos;
in vec3 normalV;
in vec4 soil;
in vec3 paths;
out vec4 color;
float ellipse(vec2 p, vec2 scale) { return 1.-smoothstep(.21,1.,length(p/scale)); }
void main(){
  vec3 v=pos-eye.xyz;
  float d=length(v);
  vec2 p=pos.xz+origin.xy;
  vec3 face=normalize(cross(dFdx(pos),dFdy(pos)));
  if(face.y<0.) face=-face;
  vec3 n=normalize(mix(normalize(normalV),face,.26));
  float rock=max(soil.z,smoothstep(.16,.58,1.-n.y));
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  float broad=mix(noiseAt(p*.069),.5,smoothstep(2.,14.,footprint));
  float fleck=mix(noiseAt(p*.59),.5,smoothstep(.35,1.65,footprint));
  vec3 earth=mix(vec3(.83,.43,.22),vec3(1.,.73,.43),broad*.64+fleck*.23);
  earth=mix(earth,vec3(1.06,.78,.44),soil.x);
  float fault=noiseAt(p*.017+pos.y*.023);
  float bed=pos.y*.139+fault*.77+sin(p.x*.024)*.31;
  float bands=bed+.31*sin(bed*2.33)+.17*broad;
  float resolve=(1.-smoothstep(.08,.42,fwidth(bands)))*(1.-smoothstep(85.,510.,d));
  float vein=smoothstep(.13,.32,fract(bands))*(1.-smoothstep(.32,.59,fract(bands)));
  float layers=noiseAt(vec2(bands*.53,3.2));
  vec3 strata=mix(vec3(.48,.202,.149),vec3(.95,.505,.28),
    .23+fault*.37+.16*fleck+mix(.11,layers*.25,resolve));
  strata+=resolve*(.11*vein-.056)*smoothstep(.13,.67,broad);
  earth=mix(earth,strata,rock);
  earth=mix(earth,mix(vec3(.52,.38,.3),vec3(.94,.79,.58),fleck),soil.w);
  earth=mix(earth,vec3(1.05,1.12,1.18)*(.87+.13*broad),soil.y);
  float edge=abs(paths.x)+(broad-.5)*.72+(fleck-.5)*.37;
  float track=abs(paths.y)+(fleck-.5)*.48;
  float road=1.-smoothstep(3.82,5.22,edge);
  float trail=1.-smoothstep(2.,3.64,track);
  float ruts=min(abs(abs(paths.x)-1.6)+.25*fleck,abs(track-1.03));
  vec3 lane=mix(vec3(.68,.365,.204),vec3(.97,.698,.44),.51*broad+.28*fleck);
  lane+=.155*(1.-smoothstep(.34,1.19,ruts));
  float lines=step(3.51,edge)*step(edge,3.66)+step(abs(paths.x),.106)*step(.47,fract(p.y*.088));
  vec3 tar=vec3(.285,.272,.271)+.102*fleck+.065*broad;
  tar+=vec3(.56,.44,.24)*lines*smoothstep(.27,.42,fleck);
  float asphalt=road*smoothstep(.14,.76,paths.z-(1.-fleck)*.23);
  earth=mix(earth,lane,max(road,trail)*(1.-smoothstep(240.,610.,d)));
  earth=mix(earth,tar,asphalt*(1.-smoothstep(220.,540.,d)));
  if(d<88.){
    float fine=noiseAt(p*6.2);
    float ripple=sin(23.*p.y+8.*p.x+6.*fleck);
    float sand=soil.x*(1.-road);
    float detail=(fine-.5)*.19+(noiseAt(p*37.)-.5)*.18*(1.-smoothstep(5.,19.,d));
    detail+=ripple*.056*sand*(1.-smoothstep(10.,28.,d));
    detail-=smoothstep(.77,.91,fine)*.2*(1.-sand);
    detail-=smoothstep(.395,.48,abs(noiseAt(p*1.46)-.5))*.17*soil.y;
    float grit=.5*(noiseAt(p*5.-bike.yz*.44)+noiseAt(p*5.+bike.yz*.44));
    detail+=(grit-.5)*.093*zenith.w*(1.-smoothstep(4.,13.,d));
    earth+=detail*(1.-smoothstep(16.,88.,d))*(1.-smoothstep(.09,.55,footprint));
  }
  vec3 lit=earth*(lighting(n)+vec3(.85,.71,.48)*headlight(pos));
  float grazing=1.-clamp(dot(n,-normalize(v)),0.,1.);
  lit+=vec3(.18,.16,.14)*soil.y*pow(grazing,5.)*day;
  lit=mix(lit,horizon(normalize(v)),soil.y*smoothstep(65.,380.,d)*smoothstep(.88,.99,grazing)*.84);
  vec2 rel=pos.xz-origin.zw;
  if(day>.02 && dot(rel,rel)<841.){
    vec3 uv=shadowPosition(pos)*.5+.5;
    float shade=texture(shadows,uv+vec3(0.,0.,.00016));
    lit*=1.-.45*day*(1.-shade)*(1.-smoothstep(19.,29.,length(rel)));
  }
  if(dot(rel,rel)<42.){
    float alt=clamp(bike.x-pos.y,0.,5.);
    mat2 turn=mat2(bike.z,bike.y,-bike.y,bike.z);
    vec2 q=turn*rel;
    float ao=ellipse(q,vec2(.51,1.61))*exp(-alt*2.1);
    float tire=ellipse(vec2(q.x,abs(q.y)-.77),vec2(.25,.51))*exp(-alt*4.);
    lit*=1.-clamp(.38*ao+.46*tire,0.,.64);
  }
  color=vec4(finishColor(atmosphere(lit,v),gl_FragCoord.xy),1.);
}`

export const objectVert = scene + `
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 pigment;
layout(location=3) in float part;
layout(location=4) in vec4 pose;
layout(location=5) in vec2 prop;
uniform vec4 ride;
uniform vec3 wheel;
uniform vec4 spin;
out vec3 albedo;
out vec3 surfaceNormal;
out vec3 delta;
flat out float wire;
mat2 rotate(float a) {
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c);
}
vec3 turnBike(vec3 v){
  return v+2.*cross(spin.xyz,cross(spin.xyz,v)+spin.w*v);
}
void main(){
  vec3 p=point, n=normal;
  wire=part==7.?1.:0.;
  if(part>0. && part<6.){
    wire=-1.;
    if(part<2.5) {
      vec2 axle=vec2(.36,part==1.?-.77:.77);
      p.yz=axle+rotate(wheel.x)*(p.yz-axle);
      n.yz=rotate(wheel.x)*n.yz;
    } else p.y+=ride.w;
    if(part==2. || part==4.) {
      p.xz=vec2(0.,.65)+rotate(-wheel.y)*(p.xz-vec2(0.,.65));
      n.xz=rotate(-wheel.y)*n.xz;
    }
    if(part==5.) {
      float extent=max(-p.z,0.);
      p.y+=extent*(.096*sin(time*15.+p.z*12.)+.32*zenith.w);
      p.x+=extent*(.14*sin(time*8.+p.z*4.)-bike.w*.71);
    }
    if(part==3. || part==5.){
      float tuck=wheel.z*smoothstep(1.12,1.7,point.y);
      p.yz+=vec2(-.2,.16)*tuck;
    }
    vec3 pivot=vec3(0.,.94,0.);
    p=pivot+turnBike(p-pivot);
    n=turnBike(n);
    p.xy=rotate(-ride.z)*p.xy;
    n.xy=rotate(-ride.z)*n.xy;
    p.yz=rotate(-ride.y)*p.yz;
    n.yz=rotate(-ride.y)*n.yz;
    p.xz=rotate(-ride.x)*p.xz;
    n.xz=rotate(-ride.x)*n.xz;
    p+=vec3(origin.z,bike.x,origin.w);
  }else{
    if(part==6.){
      mat2 rotor=rotate(time*.64+prop.x*10.);
      p.xy=rotor*(p.xy-vec2(0.,66.))+vec2(0.,66.);
      n.xy=rotor*n.xy;
    }
    float d=length(pose.xyz-eye.xyz);
    float growth=1.-smoothstep(prop.y*.77,prop.y,d);
    if(part==7.){
      p.xy+=vec2(prop.x,pose.w)*p.z/37.;
      p.y-=16.*(1.-growth);
    }else{
      p.xz=rotate(prop.x)*p.xz;
      n.xz=rotate(prop.x)*n.xz;
      p*=pose.w*growth;
    }
    p+=pose.xyz;
  }
  albedo=pigment;
  surfaceNormal=n;
  delta=p-eye.xyz;
#ifdef CAST
  gl_Position=vec4(shadowPosition(p),1.);
#else
  gl_Position=project(p);
#endif
}`

export const objectFrag = scene + `
in vec3 albedo;
in vec3 surfaceNormal;
in vec3 delta;
flat in float wire;
out vec4 color;
void main(){
  if(wire==0. && dot(delta,delta)<144.){
    float reach=length(vec3(origin.z,bike.x+1.,origin.w)-eye.xyz);
    float opacity=smoothstep(reach-.35,reach+1.35,length(delta));
    if(opacity<1. && opacity<=noiseAt(floor(gl_FragCoord.xy))) discard;
  }
  if(wire>.5 && length(delta)<16.){
    float fade=smoothstep(5.,16.,length(delta));
    if(fade<=noiseAt(floor(gl_FragCoord.xy))) discard;
  }
  vec3 dir=normalize(delta);
  vec3 n=normalize(surfaceNormal);
  if(dot(n,dir)>0.) n=-n;
  vec3 lit=albedo*(lighting(n)+vec3(.67,.59,.4)*headlight(delta+eye.xyz));
  float rim=pow(1.-abs(dot(n,dir)),3.);
  float shine=pow(max(0.,dot(reflect(dir,n),sun.xyz)),22.);
  lit+=vec3(1.,.82,.55)*day*(.13*rim+.29*shine);
  if(albedo.r>.99 && albedo.g<.13) lit+=vec3(.54,.036,0.);
  color=vec4(finishColor(atmosphere(lit,delta),gl_FragCoord.xy),1.);
}`
