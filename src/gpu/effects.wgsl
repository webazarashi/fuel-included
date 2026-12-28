struct Particle {
  @builtin(position) clip:vec4f, @location(0) uv:vec2f, @location(1) paint:vec4f,
  @location(2) @interpolate(flat) kind:f32, @location(3) vertical:f32, @location(4) dust:vec2f,
}
@vertex fn effectVertex(@location(0) point:vec3f,@location(1) corner:vec2f,
  @location(2) tint:vec3f,@location(3) sizeAlpha:vec4f)->Particle {
  if (sizeAlpha.x < -1.) {
    return Particle(vec4f(point.xy,.03,1.),corner,vec4f(tint,sizeAlpha.y),-2.,0.,sizeAlpha.zw);
  }
  let p=point-min(sizeAlpha.x,0.)*(corner.x*scene.rightAxis.xyz+corner.y*scene.upAxis.xyz);
  let clip=project(p);
  let hub=project(vec3f(scene.origin.z,scene.bike.x+.22,scene.origin.w)-vec3f(scene.bike.y,0.,scene.bike.z)*.77);
  return Particle(clip,corner,vec4f(tint*(.39+.61*scene.sun.w),sizeAlpha.y),sign(sizeAlpha.x),
                  clip.y/clip.w-hub.y/hub.w,sizeAlpha.zw);
}
@fragment fn effectColor(input:Particle)->@location(0) vec4f {
  let uv=input.uv;
  let dust=input.dust;
  let paint=input.paint;
  let kind=input.kind;
  let vertical=input.vertical;

  var alpha=paint.a;
  if(kind < -1.){
    alpha*=(1.-abs(uv.x))*(1.-abs(uv.y));
  }else if(kind>0.){
    var p=uv*2.24+dust.y*vec2f(71.,113.);
    var swirl=noiseAt(p)+.43*noiseAt(p*2.7)-.715;
    var radius=dot(uv,uv);
    var edge=1.-smoothstep(.015,.82+.23*swirl,radius+.28*swirl*(1.-radius));
    var contact=smoothstep(0.,1.,dust.x*(1.+.42*swirl));
    var cover=1.-smoothstep(-.025,.14,vertical+.04*swirl);
    alpha*=contact*edge*cover*clamp(.84+.49*swirl,0.,1.);
  }else if(kind<0.){
    alpha*=1.-smoothstep(.73,.96,abs(uv.x)+abs(uv.y)*.75);
  }else{
    alpha*=1.-smoothstep(.42,1.,abs(uv.x));
    alpha*=.83+.17*noiseAt(uv*vec2f(5.,2.));
  }
  return vec4f(paint.rgb,alpha);
}
