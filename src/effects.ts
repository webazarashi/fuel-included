import { layout, Program, type GL } from './gl'
import { scene } from './shaders'
import { Trail, type GroundHeight, type Mark } from './trail'
import { clamp } from './world'

export const effectVert = scene + `
layout(location=0) in vec3 point;
layout(location=1) in vec2 corner;
layout(location=2) in vec3 tint;
layout(location=3) in vec4 sizeAlpha;
out vec2 uv;
out vec4 paint;
flat out float kind;
out float vertical;
out vec2 dust;
void main(){
  dust=sizeAlpha.zw;
  if(sizeAlpha.x < -1.){
    gl_Position=vec4(point.xy,-.94,1.);
    kind=-2.; vertical=0.; uv=corner;
    paint=vec4(tint,sizeAlpha.y);
    return;
  }
  kind=sign(sizeAlpha.x);
  vec3 p=point-min(sizeAlpha.x,0.)*(corner.x*rightAxis.xyz+corner.y*upAxis.xyz);
  gl_Position=project(p);
  vec4 hub=project(vec3(origin.z,bike.x+.22,origin.w)-vec3(bike.y,0.,bike.z)*.77);
  vertical=gl_Position.y/gl_Position.w-hub.y/hub.w;
  uv=corner;
  paint=vec4(tint*(.39+.61*day),sizeAlpha.y);
}`
export const effectFrag = scene + `
in vec2 uv;
in vec4 paint;
flat in float kind;
in float vertical;
in vec2 dust;
out vec4 color;
void main() {
  float alpha=paint.a;
  if(kind < -1.){
    alpha*=(1.-abs(uv.x))*(1.-abs(uv.y));
  }else if(kind>0.){
    vec2 p=uv*2.24+dust.y*vec2(71.,113.);
    float swirl=noiseAt(p)+.43*noiseAt(p*2.7)-.715;
    float radius=dot(uv,uv);
    float edge=1.-smoothstep(.015,.82+.23*swirl,radius+.28*swirl*(1.-radius));
    float contact=smoothstep(0.,1.,dust.x*(1.+.42*swirl));
    float cover=1.-smoothstep(-.025,.14,vertical+.04*swirl);
    alpha*=contact*edge*cover*clamp(.84+.49*swirl,0.,1.);
  }else if(kind<0.){
    alpha*=1.-smoothstep(.73,.96,abs(uv.x)+abs(uv.y)*.75);
  }else{
    alpha*=1.-smoothstep(.42,1.,abs(uv.x));
    alpha*=.83+.17*noiseAt(uv*vec2(5.,2.));
  }
  color=vec4(paint.rgb,alpha);
}`

const corners = [-1,-1,1,-1,1,1,-1,-1,1,1,-1,1]
const quadIndices = [0,1,3,0,3,2]

export class Effects extends Trail {
  private count=0
  readonly data=new Float32Array((this.dust.length+this.tracks.length+this.pebbles.length+16)*72)
  private readonly program: Program
  private readonly vao: WebGLVertexArrayObject
  private readonly buffer: WebGLBuffer

  constructor(private gl:GL,private heightAt:GroundHeight) {
    super()
    this.program=new Program(gl,effectVert,effectFrag)
    this.buffer=gl.createBuffer()!
    this.vao=layout(gl,this.buffer,[3,2,3,4])
    gl.bufferData(gl.ARRAY_BUFFER,this.data.byteLength,gl.DYNAMIC_DRAW)
  }

  private put(x:number,y:number,z:number,u:number,v:number,tint:number,r:number,a:number,gap=0,variation=0) {
    const data=this.data
    let i=this.count
    data[i++]=x; data[i++]=y; data[i++]=z; data[i++]=u; data[i++]=v
    data[i++]=(tint>>16)/255; data[i++]=((tint>>8)&255)/255; data[i++]=(tint&255)/255
    data[i++]=r; data[i++]=a; data[i++]=gap; data[i++]=variation
    this.count=i
  }

  private cloud(d:Mark,stone:boolean,a:Float32Array) {
    if (!this.sample(d,stone,a)) return
    const p=this.particle
    if (stone) {
      for (let j=0;j<12;j+=2) this.put(p[0],p[1],p[2],corners[j],corners[j+1],d.tint,p[3],p[4])
      return
    }
    if (!this.dustQuad(d,a,this.heightAt)) return
    this.dustInView++
    const q=this.quad
    for (let j=0;j<6;j++) {
      const i=4*quadIndices[j]
      this.put(q[i],q[i+1],q[i+2],corners[j*2],corners[j*2+1],d.tint,p[3],p[4],q[i+3],d.variation)
    }
  }

  pack(a:Float32Array) {
    this.count=this.dustInView=0
    const n=this.tracks.length
    for (let i=1;i<=n;i++) {
      const end=i===n?this.tip:this.tracks[(this.rear+i)%n]
      const start=this.tracks[(this.rear+i-1)%n]
      if (end.age>5 || end.start || start.age>5 || (i===n && !this.section)) continue
      const stop=i===n-1?!this.section:this.tracks[(this.rear+i+1)%n].start
      for (let j=0;j<12;j+=2) {
        const u=corners[j], v=corners[j+1], m=v<0?start:end
        const fade=m.start || (v>0 && stop && i!==n) ? 0 : clamp((5-m.age)*.53)
        this.put(m.x-a[16]+m.dx*u,u<0?m.leftY:m.rightY,m.z-a[17]+m.dz*u,u,v,0x38160e,0,m.alpha*fade)
      }
    }
    for (let i=0;i<this.dust.length;i++) this.cloud(this.dust[(i+this.head)%this.dust.length],false,a)
    for (let i=0;i<this.pebbles.length;i++) this.cloud(this.pebbles[i],true,a)
    const wind=clamp((a[31]-.49)*2)
    if (wind) for (let i=0;i<16;i++) {
      const u=(a[15]*(1.47+i*.063)+i*.618)%1
      const x=(i%2?1:-1)*(.51+u*.69)
      const y=((i*1.376)%1-.76)*1.36
      for (let j=0;j<12;j+=2) {
        const side=corners[j], along=corners[j+1], reach=1+along*.12*wind
        this.put(x*reach-y*side*.006,.34+y*reach+x*side*.003,0,side,along,0xfff6db,-2,
          .26*wind*Math.sin(Math.PI*u))
      }
    }
    return this.count
  }

  draw(a:Float32Array) {
    if (!this.pack(a)) return 0
    const gl=this.gl
    gl.useProgram(this.program.handle)
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER,0,this.data,0,this.count)
    gl.depthMask(false)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
    gl.drawArrays(gl.TRIANGLES,0,this.count/12)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    return 1
  }
}
