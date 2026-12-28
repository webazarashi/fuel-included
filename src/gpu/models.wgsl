struct Vertex {
  @location(0) point:vec3f, @location(1) normal:vec3f, @location(2) pigment:vec3f,
  @location(3) part:f32, @location(4) pose:vec4f, @location(5) prop:vec2f,
}
struct Model {
  @builtin(position) clip:vec4f,
  @location(0) albedo:vec3f, @location(1) normal:vec3f, @location(2) delta:vec3f,
  @location(3) @interpolate(flat) kind:f32,
}
fn rotate(a:f32)->mat2x2f {
  let c=cos(a);
  let s=sin(a);
  return mat2x2f(vec2f(c,s),vec2f(-s,c));
}
fn turnBike(v:vec3f)->vec3f {
  let spin=scene.spin;
  return v+2.*cross(spin.xyz,cross(spin.xyz,v)+spin.w*v);
}
fn xzTurn(v:vec3f,a:f32)->vec3f {
  return vec3f(rotate(a)*v.xz,v.y).xzy;
}

fn model(v:Vertex,shadow:bool)->Model {
  var p=v.point;
  var n=v.normal;
  var kind=select(0.,1.,v.part==7.);
  if (v.part>0. && v.part<6.) {
    kind=-1.;
    let ride=scene.ride;
    let wheel=scene.wheel;
    if (v.part<2.5) {
      let axle=vec2f(.36,select(.77,-.77,v.part==1.));
      p=vec3f(p.x,axle+rotate(wheel.x)*(p.yz-axle));
      n=vec3f(n.x,rotate(wheel.x)*n.yz);
    } else {p.y+=ride.w;}
    if (v.part==2. || v.part==4.) {
      let pivot=vec3f(0.,0.,.65);
      p=pivot+xzTurn(p-pivot,-wheel.y);
      n=xzTurn(n,-wheel.y);
    }
    if (v.part==5.) {
      let extent=max(-p.z,0.);
      p.y+=extent*(.096*sin(scene.eye.w*15.+p.z*12.)+.32*scene.zenith.w);
      p.x+=extent*(.14*sin(scene.eye.w*8.+p.z*4.)-scene.bike.w*.71);
    }
    if (v.part==3. || v.part==5.) {
      p+=vec3f(0.,-.2,.16)*wheel.z*smoothstep(1.12,1.7,v.point.y);
    }
    let pivot=vec3f(0.,.94,0.);
    p=pivot+turnBike(p-pivot);
    n=turnBike(n);
    p=vec3f(rotate(-ride.z)*p.xy,p.z);
    n=vec3f(rotate(-ride.z)*n.xy,n.z);
    p=vec3f(p.x,rotate(-ride.y)*p.yz);
    n=vec3f(n.x,rotate(-ride.y)*n.yz);
    p=xzTurn(p,-ride.x)+vec3f(scene.origin.z,scene.bike.x,scene.origin.w);
    n=xzTurn(n,-ride.x);
  } else {
    if (v.part==6.) {
      let rotor=rotate(scene.eye.w*.64+v.prop.x*10.);
      p=vec3f(rotor*(p.xy-vec2f(0.,66.))+vec2f(0.,66.),p.z);
      n=vec3f(rotor*n.xy,n.z);
    }
    let d=length(v.pose.xyz-scene.eye.xyz);
    let growth=1.-smoothstep(v.prop.y*.77,v.prop.y,d);
    if (v.part==7.) {
      p+=vec3f(v.prop.x,v.pose.w,0.)*p.z/37.;
      p.y-=16.*(1.-growth);
    } else {
      p=xzTurn(p,v.prop.x)*v.pose.w*growth;
      n=xzTurn(n,v.prop.x);
      if (v.part==8.) { kind=2.; }
    }
    p+=v.pose.xyz;
  }
  var clip=project(p);
  if (shadow) { clip=vec4f(shadowPosition(p),1.); }
  return Model(clip,v.pigment,n,p-scene.eye.xyz,kind);
}
@vertex fn modelVertex(v:Vertex)->Model { return model(v,false); }
@vertex fn shadowVertex(v:Vertex)->@builtin(position) vec4f { return model(v,true).clip; }

@fragment fn modelColor(v:Model)->@location(0) vec4f {
  let dir=normalize(v.delta);
  var n=normalize(v.normal);
  if (dot(n,dir)>0.) {n=-n;}
  let pos=v.delta+scene.eye.xyz;
  let d=length(v.delta);
  let dx=dpdx(v.delta);
  let dy=dpdy(v.delta);
  var detail=vec2f(0.);
  if (v.kind==2.) {
    detail=relief(pos+vec3f(scene.origin.x,0.,scene.origin.y),n,max(length(dx),length(dy)),d,1.,0.,0.);
  }
  n=roughNormal(n,dx,dy,detail.y);
  if (v.kind>=0. && v.kind!=1. && d<12.) {
    let reach=length(vec3f(scene.origin.z,scene.bike.x+1.,scene.origin.w)-scene.eye.xyz);
    if (smoothstep(reach-.35,reach+1.35,d)<=noiseAt(floor(v.clip.xy))) {discard;}
  }
  if (v.kind==1. && d<16. && smoothstep(5.,16.,d)<=noiseAt(floor(v.clip.xy))) {discard;}
  var lit=v.albedo*(1.+detail.x)*(lighting(n)+vec3f(.67,.59,.4)*headlight(pos));
  let rim=pow(max(0.,1.-abs(dot(n,dir))),3.);
  let shine=pow(max(0.,dot(reflect(dir,n),scene.sun.xyz)),22.);
  lit+=vec3f(1.,.82,.55)*scene.sun.w*(.13*rim+.29*shine);
  if (v.albedo.r>.99 && v.albedo.g<.13) {lit+=vec3f(.54,.036,0.);}
  return finishColor(atmosphere(lit,v.delta),v.clip.xy);
}
