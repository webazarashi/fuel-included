struct Terrain {
  @builtin(position) clip:vec4f,
  @location(0) pos:vec3f,
  @location(1) normalV:vec3f,
  @location(2) soil:vec4f,
  @location(3) paths:vec3f,
}

@vertex fn landVertex(@location(0) terrain:vec4f, @location(1) weights:vec4f,
  @location(2) slope:vec3f, @builtin(vertex_index) id:u32, @builtin(instance_index) level:u32)->Terrain {
  let grid=scene.grids[level];
  let ij=vec2f(f32(id%SIDE),f32(id/SIDE))-RADIUS;
  let xz=grid.xy+ij*grid.z;
  let rel=abs(xz-scene.origin.zw)/grid.z;
  let morph=smoothstep(MORPH_START,MORPH_END,max(rel.x,rel.y));
  let pos=vec3f(xz.x,mix(terrain.x,slope.z,morph),xz.y);
  return Terrain(project(pos),pos,vec3f(slope.x,1.,slope.y),weights,terrain.yzw);
}

fn ellipse(p:vec2f,scale:vec2f)->f32 { return 1.-smoothstep(.21,1.,length(p/scale)); }

// Return a tone delta and a relief in metres. The actual vertex heights stay unchanged.
fn relief(p:vec3f,n:vec3f,px:f32,d:f32,rock:f32,sand:f32,salt:f32)->vec2f {
  let reach=16.+scene.wheel.w*29.;
  let fade=1.-smoothstep(.5*reach,reach,d);
  var detail=vec2f(0.);
  if (fade>0. && px<.12) {
    let uv=p.xz+p.y*vec2f(.51,-.62);
    let keep=tm_keep(.032,px);
    if (keep>0.) {
      let grainValue=tm_vnoise2(uv.x*46.,uv.y*46.,211)-.5;
      let speck=tm_round_sparkle(uv.x,uv.y,.055,.62,481);
      detail+=vec2f(grainValue*.18+speck*.34,grainValue*.0028+speck*.0016)*keep;
    }
    if (sand>.01 && px<.083) {
      let ripple=tm_eval_sand(p.xz,px);
      detail+=vec2f(.095,.009)*ripple*sand;
    }
    if (rock>.02 && px<.052) {
      let bed=solid_stone(p,px);
      detail+=vec2f(.16,.0048)*bed*rock;
    }
    let crust=max(max(rock,salt),.35*(1.-sand));
    if (crust>.05 && px<.062) {
      let plane=select(p.xz,select(p.xy,p.zy,abs(n.x)>abs(n.z)),abs(n.y)<.62);
      let cells=plane*mix(2.9,1.34,rock)+noiseAt(uv*3.5)*.16;
      let edge=earth_plates(cells);
      let crack=(1.-smoothstep(.007,.036+px,edge))*tm_keep(.062,px)*crust;
      detail-=crack*vec2f(.14,.004);
    }
  }
  return detail*fade;
}

fn roughNormal(n:vec3f,dx:vec3f,dy:vec3f,h:f32)->vec3f {
  let a=cross(dy,n);
  let b=cross(n,dx);
  let det=dot(dx,a);
  let grad=dpdx(h)*a+dpdy(h)*b;
  return normalize(n-sign(det)*grad/max(abs(det),1e-8));
}

@fragment fn landColor(input:Terrain)->@location(0) vec4f {
  let pos=input.pos;
  let soil=input.soil;
  let paths=input.paths;
  let normalV=input.normalV;

  let v=pos-scene.eye.xyz;
  let d=length(v);
  let p=pos.xz+scene.origin.xy;
  var face=normalize(cross(dpdx(pos),dpdy(pos)));
  if(face.y<0.) { face=-face; }
  var n=normalize(mix(normalize(normalV),face,.26));
  let rock=max(soil.z,smoothstep(.16,.58,1.-n.y));
  let footprint=max(length(dpdx(p)),length(dpdy(p)));
  let broad=mix(noiseAt(p*.069),.5,smoothstep(2.,14.,footprint));
  let fleck=mix(noiseAt(p*.59),.5,smoothstep(.35,1.65,footprint));
  var earth=mix(vec3f(.83,.43,.22),vec3f(1.,.73,.43),broad*.64+fleck*.23);
  earth=mix(earth,vec3f(1.06,.78,.44),soil.x);
  let fault=noiseAt(p*.017+pos.y*.023);
  let bed=pos.y*.139+fault*.77+sin(p.x*.024)*.31;
  let bands=bed+.31*sin(bed*2.33)+.17*broad;
  let resolve=(1.-smoothstep(.08,.42,fwidth(bands)))*(1.-smoothstep(85.,510.,d));
  let vein=smoothstep(.13,.32,fract(bands))*(1.-smoothstep(.32,.59,fract(bands)));
  let layers=noiseAt(vec2f(bands*.53,3.2));
  var strata=mix(vec3f(.48,.202,.149),vec3f(.95,.505,.28),
    .23+fault*.37+.16*fleck+mix(.11,layers*.25,resolve));
  strata+=resolve*(.11*vein-.056)*smoothstep(.13,.67,broad);
  earth=mix(earth,strata,rock);
  earth=mix(earth,mix(vec3f(.52,.38,.3),vec3f(.94,.79,.58),fleck),soil.w);
  earth=mix(earth,vec3f(1.05,1.12,1.18)*(.87+.13*broad),soil.y);
  let edge=abs(paths.x)+(broad-.5)*.72+(fleck-.5)*.37;
  let track=abs(paths.y)+(fleck-.5)*.48;
  let road=1.-smoothstep(3.82,5.22,edge);
  let trail=1.-smoothstep(2.,3.64,track);
  let ruts=min(abs(abs(paths.x)-1.6)+.25*fleck,abs(track-1.03));
  var lane=mix(vec3f(.68,.365,.204),vec3f(.97,.698,.44),.51*broad+.28*fleck);
  lane+=.155*(1.-smoothstep(.34,1.19,ruts));
  let lines=step(3.51,edge)*step(edge,3.66)+step(abs(paths.x),.106)*step(.47,fract(p.y*.088));
  var tar=vec3f(.285,.272,.271)+.102*fleck+.065*broad;
  tar+=vec3f(.56,.44,.24)*lines*smoothstep(.27,.42,fleck);
  let asphalt=road*smoothstep(.14,.76,paths.z-(1.-fleck)*.23);
  earth=mix(earth,lane,max(road,trail)*(1.-smoothstep(240.,610.,d)));
  earth=mix(earth,tar,asphalt*(1.-smoothstep(220.,540.,d)));
  if(d<88.){
    let fine=noiseAt(p*6.2);
    let sand=soil.x*(1.-road);
    var detail=(fine-.5)*.19+(noiseAt(p*37.)-.5)*.18*(1.-smoothstep(5.,19.,d));

    detail-=smoothstep(.77,.91,fine)*.2*(1.-sand);
    detail-=smoothstep(.395,.48,abs(noiseAt(p*1.46)-.5))*.17*soil.y;
    let grit=.5*(noiseAt(p*5.-scene.bike.yz*.44)+noiseAt(p*5.+scene.bike.yz*.44));
    detail+=(grit-.5)*.093*scene.zenith.w*(1.-smoothstep(4.,13.,d));
    earth+=detail*(1.-smoothstep(16.,88.,d))*(1.-smoothstep(.09,.55,footprint));
  }
  let dx=dpdx(pos);
  let dy=dpdy(pos);
  let px=max(length(dx),length(dy));
  let material=relief(vec3f(p.x,pos.y,p.y),n,px,d,rock,soil.x*(1.-road),soil.y)*(1.-asphalt);
  n=roughNormal(n,dx,dy,material.y);
  earth+=material.x;
  var lit=earth*(lighting(n)+vec3f(.85,.71,.48)*headlight(pos));
  let grazing=1.-clamp(dot(n,-normalize(v)),0.,1.);
  lit+=vec3f(.18,.16,.14)*soil.y*pow(grazing,5.)*scene.sun.w;
  lit=mix(lit,horizon(normalize(v)),soil.y*smoothstep(65.,380.,d)*smoothstep(.88,.99,grazing)*.84);
  let rel=pos.xz-scene.origin.zw;
  if(scene.sun.w>.02 && dot(rel,rel)<841.){
    let uv=shadowPosition(pos);
    let shade=textureSampleCompareLevel(shadows,compareShadow,uv.xy*vec2f(.5,-.5)+.5,uv.z+.00016);
    lit*=1.-.45*scene.sun.w*(1.-shade)*(1.-smoothstep(19.,29.,length(rel)));
  }
  if(dot(rel,rel)<42.){
    let alt=clamp(scene.bike.x-pos.y,0.,5.);
    let turn=mat2x2f(vec2f(scene.bike.z,scene.bike.y),vec2f(-scene.bike.y,scene.bike.z));
    let q=turn*rel;
    let ao=ellipse(q,vec2f(.51,1.61))*exp(-alt*2.1);
    let tire=ellipse(vec2f(q.x,abs(q.y)-.77),vec2f(.25,.51))*exp(-alt*4.);
    lit*=1.-clamp(.38*ao+.46*tire,0.,.64);
  }
  return finishColor(atmosphere(lit,v),input.clip.xy);
}
