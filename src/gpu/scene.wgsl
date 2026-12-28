struct Scene {
  rightAxis:vec4f, upAxis:vec4f, forwardAxis:vec4f, eye:vec4f, origin:vec4f,
  sun:vec4f, haze:vec4f, zenith:vec4f, storm:vec4f, bike:vec4f,
  ride:vec4f, wheel:vec4f, spin:vec4f, grids:array<vec4f,8>,
}
@group(0) @binding(0) var<uniform> scene:Scene;
@group(0) @binding(1) var grain:texture_2d<f32>;
@group(0) @binding(2) var linearRepeat:sampler;
@group(1) @binding(0) var shadows:texture_depth_2d;
@group(1) @binding(1) var compareShadow:sampler_comparison;

fn noiseAt(p:vec2f)->f32 {
  return textureSampleLevel(grain,linearRepeat,(p+.5)/256.,0.).r;
}

fn project(p:vec3f)->vec4f {
  let v=p-scene.eye.xyz;
  let d=dot(v,scene.forwardAxis.xyz);
  return vec4f(dot(v,scene.rightAxis.xyz)/scene.rightAxis.w,
               dot(v,scene.upAxis.xyz)/scene.upAxis.w,d*1.00002-.16,d);
}

fn shadowPosition(p:vec3f)->vec3f {
  let dir=normalize(vec3f(scene.sun.x,max(.32,scene.sun.y),scene.sun.z));
  let across=normalize(vec3f(dir.z,0.,-dir.x));
  let up=cross(dir,across);
  let q=p-vec3f(scene.origin.z,scene.bike.x,scene.origin.w);
  return vec3f(dot(across,q)/30.,dot(up,q)/30.,.5-dot(dir,q)/224.);
}

fn headlight(p:vec3f)->f32 {
  let offset=p.xz-scene.origin.zw;
  let forward=dot(offset,scene.bike.yz);
  let side=abs(dot(offset,vec2f(scene.bike.z,-scene.bike.y)));
  let cone=1.-smoothstep(.08,.29,side/max(1.,forward+5.));
  return cone*smoothstep(.5,4.,forward)*(1.-smoothstep(6.,54.,length(offset)))*(1.-scene.sun.w);
}

fn horizon(dir:vec3f)->vec3f {
  let light=pow(max(0.,dot(dir,scene.sun.xyz)),5.);
  return scene.haze.rgb+vec3f(.12,.21,.23)*light*scene.sun.w;
}

fn windblownSand()->vec3f {
  return mix(vec3f(.185,.205,.265),vec3f(.755,.655,.54),scene.sun.w);
}

fn atmosphere(c:vec3f,delta:vec3f)->vec3f {
  let d=length(delta);
  let dir=delta/max(.01,d);
  let fog=horizon(dir);
  let farPlane=scene.forwardAxis.w;
  let amount=mix((1.-exp(-d*.00128))*.84,1.,smoothstep(farPlane*.57,farPlane,d));
  let toStorm=scene.storm.xy-scene.eye.xz;
  let wall=length(dir.xz*clamp(dot(toStorm,dir.xz),0.,d)-toStorm);
  let dust=max((1.-smoothstep(260.,1330.,wall))*smoothstep(0.,420.,d),scene.storm.z*(1.-exp(-d*.017)));
  return mix(mix(c,fog,amount),windblownSand(),dust*.89);
}

fn lighting(n:vec3f)->vec3f {
  let direct=max(dot(n,scene.sun.xyz),0.);
  let ambient=mix(vec3f(.21,.28,.44),vec3f(.57,.55,.55),scene.sun.w);
  let key=mix(vec3f(1.08,.99,.82),vec3f(1.32,.86,.48),scene.haze.w);
  return ambient*(.72+.28*n.y)+key*(direct+.13)*scene.sun.w;
}

fn finishColor(c:vec3f,frag:vec2f)->vec4f {
  let dither=textureSampleLevel(grain,linearRepeat,frag/256.,0.).g;
  return vec4f(c+(dither-.5)*.023,1.);
}

struct Sky {
  @builtin(position) clip:vec4f, @location(0) uv:vec2f,
}
@vertex fn skyVertex(@builtin(vertex_index) i:u32)->Sky {
  let uv=vec2f(select(-1.,3.,i==1u),select(-1.,3.,i==2u));
  return Sky(vec4f(uv,1.,1.),uv);
}
@fragment fn skyColor(input:Sky)->@location(0) vec4f {
  let uv=input.uv;
  var dir=normalize(scene.forwardAxis.xyz+scene.rightAxis.xyz*uv.x*scene.rightAxis.w+scene.upAxis.xyz*uv.y*scene.upAxis.w);
  var h=max(0.,dir.y);
  var sky=mix(horizon(dir),scene.zenith.rgb,1.-exp(-h*4.2));
  sky=mix(sky,scene.zenith.rgb*.66,smoothstep(.33,1.,h));
  var r=length(scene.sun.xyz-dir);
  var glow=exp(-r*5.);
  sky+=vec3f(.86,.44,.12)*glow*(.45+.55*scene.haze.w)*scene.sun.w;
  var disk=1.-smoothstep(.045,.048,r);
  sky=mix(sky,vec3f(1.,1.,.88),disk*scene.sun.w);
  var p=dir.xz/max(.035,h+.052)*vec2f(1.7,3.8)+vec2f(scene.eye.w*.048,0.);
  var cloud=.53*noiseAt(p)+.28*noiseAt(p*2.6)+.13*noiseAt(p*6.1)+.06*noiseAt(p*14.);
  var coverage=smoothstep(.54,.72,cloud)*smoothstep(.018,.12,h);
  var vapor=mix(vec3f(.34,.34,.42),vec3f(1.,.96,.87),scene.sun.w);
  vapor-=vec3f(.08,.17,.20)*scene.haze.w*(1.-glow);
  sky=mix(sky,vapor+glow*.48,coverage*.73*(1.-disk*.83));
  var toStorm=scene.storm.xy-scene.eye.xz;
  var rangeToWall=length(toStorm);
  var axis=toStorm/max(.01,rangeToWall);
  var view=dir.xz/max(.001,length(dir.xz));
  var wall=smoothstep(.54,.91,dot(axis,view))*(1.-smoothstep(2900.,5500.,rangeToWall));
  if(wall>0. && h<.32) {
    var across=dot(view,vec2f(axis.y,-axis.x));
    var billow=noiseAt(vec2f(across*3.8-scene.eye.w*.052,6.*h+17.))-.5;
    var sweep=noiseAt(vec2f(across*9.-scene.eye.w*.21,h*39.+billow*1.6))-.5;
    var veil=1.-smoothstep(.015,.265,h-.064*billow-.013*sweep);
    var sand=windblownSand()+vec3f(.135,.16,.18)*smoothstep(.0,.235,h);
    sky=mix(sky,sand,wall*veil*(.87+.12*sweep+.08*billow));
  }
  sky=mix(sky,windblownSand(),scene.storm.z*.86);
  if(scene.sun.w<.94) {
    var star=dir.xz/(.22+h)*330.;
    var fleck=step(.991,noiseAt(floor(star)))*(1.-smoothstep(.04,.29,length(fract(star)-.5)));
    sky+=vec3f(fleck*(1.-scene.sun.w)*smoothstep(.08,.3,h));
  }
  sky*=1.-.075*dot(uv,uv);
  return finishColor(sky,input.clip.xy);
}
