import type { Upgrade } from './upgrade'
import { Camera } from './camera'
import { ANCHOR_LIMIT, Grid, indices } from './grid'
import { Effects } from './effects'
import { type GL, layout, Program } from './gl'
import { type Mesh } from './mesh'
import { motorcycle } from './model'
import { type Bike } from './ride'
import { type Kind, models, populate } from './scenery'
import { landFrag, landVert, objectFrag, objectVert, skyFrag, skyVert } from './shaders'
import { hash, mix } from './world'

const distances = [1410,2200,3020,3700]
export class Quality {
  level = 2
  far = distances[this.level]
  fps = 0
  private frames = 0
  private elapsed = 0
  private stable = 0
  get amount() { return .37+this.level*.21 }

  ratio(width:number,height:number,dpr:number) {
    return Math.min(dpr*(.68+.12*this.level),Math.sqrt((330000+this.level*236000)/(width*height)))
  }

  update(dt:number, jsMs=0) {
    this.far = mix(this.far,distances[this.level],Math.min(1,dt*1.6))
    this.frames++
    this.elapsed += dt
    if (this.elapsed<1) return
    this.fps = Math.round(this.frames/this.elapsed)
    this.frames = this.elapsed = 0
    if ((this.fps<27 || jsMs>13) && this.level>0) this.level--
    this.stable = this.fps>=55 && jsMs<8 ? this.stable+1 : 0
    if (this.stable>=5 && this.level<3) {
      this.level++
      this.stable=0
    }
  }
}

type Layer = { revision:number, uploaded:number, grid:Grid, vao:WebGLVertexArrayObject, buffer:WebGLBuffer }

function anchor(layers: Layer[], bx:number, bz:number, x:number, z:number, fallback:number) {
  const distance=Math.max(Math.abs(bx-x),Math.abs(bz-z))
  let i=0
  while (i<layers.length && distance>=layers[i].grid.step*ANCHOR_LIMIT) i++
  return layers[i]?.grid.anchor(x,z,bx,bz) ?? fallback
}

class Batch {
  private readonly vao: WebGLVertexArrayObject
  private readonly buffer: WebGLBuffer
  private readonly size: number
  private readonly poses: Float64Array
  readonly visible: Float32Array<ArrayBuffer>
  count = 0

  constructor(private gl:GL, model: Mesh, capacity:number) {
    this.vao=layout(gl,gl.createBuffer()!,[3,3,3,1])
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(model.vertices),gl.STATIC_DRAW)
    this.size=model.vertices.length/10
    this.poses=new Float64Array(capacity*6)
    this.visible=new Float32Array(capacity*6)
    this.buffer=gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER,this.visible.byteLength,gl.DYNAMIC_DRAW)
    for (let i=4;i<6;i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,i===4?4:2,gl.FLOAT,false,24,(i-4)*16)
      gl.vertexAttribDivisor(i,1)
    }
  }

  add(x:number,y:number,z:number,scale:number,yaw:number,range:number) {
    const p=this.poses
    let k=this.count
    if (k>=p.length) return
    p[k++]=x; p[k++]=y; p[k++]=z; p[k++]=scale; p[k++]=yaw; p[k++]=range
    this.count=k
  }

  pack(a:Float32Array, quality:number, layers:Layer[], b:Bike, cast:boolean, kind:Kind) {
    const wires=kind==='wires'
    const p=this.poses, v=this.visible
    let k=0
    for (let i=0;i<this.count;i+=6) {
      const x=p[i]-a[16], z=p[i+2]-a[17], dx=x-a[12], dz=z-a[14]
      const radius=p[i+5]>1000?170:p[i+5]>360?48:7
      const range=p[i+5]*(p[i+5]>1000 ? 1 : .56+.44*quality)
      const limit=cast ? Math.min(128,38+radius) : Math.min(range,a[11])+radius
      if (dx*dx+dz*dz>limit*limit) continue
      if (!cast && range>1000 && dx*dx+dz*dz<2601) {
        const h=a[13]-p[i+1]
        if (kind==='arch' && h<37 && Math.abs(dz)<13 &&
            ((Math.abs(dx)>11 && Math.abs(dx)<41) || h>24 && Math.abs(dx)<22)) continue
        if (kind==='spire' && h<122 && (Math.abs(dx)-25)**2+dz*dz<(24-.11*h)**2) continue
        if (kind==='tower' && h<147 && Math.abs(dx)+Math.abs(dz)<Math.max(2,9-h*.06)) continue
        if (kind==='wind' && h<70 && dx*dx+dz*dz<9) continue
      }
      const depth=a[8]*dx+a[10]*dz+a[9]*(p[i+1]-a[13])
      if (!cast && (depth < -radius || Math.abs(a[0]*dx+a[2]*dz)>depth*a[3]+radius*(1+a[3]))) continue
      let y=anchor(layers,b.x,b.z,p[i],p[i+2],p[i+1])
      if (p[i+5]<=341 && dx*dx+dz*dz<1024) {
        const lift=b.contacts.lift(p[i],p[i+2])
        if (lift<=-1) continue
        y+=lift<0?lift*p[i+3]*3.5:lift
      }
      const scale=wires?anchor(layers,b.x,b.z,p[i]+p[i+4],p[i+2]+37,p[i+1]+p[i+3])-y:p[i+3]
      v[k++]=x; v[k++]=y; v[k++]=z; v[k++]=scale; v[k++]=p[i+4]; v[k++]=range
    }
    return k
  }

  draw(k:number) {
    const gl=this.gl,v=this.visible
    if (!k) return 0
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER,0,v,0,k)
    gl.drawArraysInstanced(gl.TRIANGLES,0,this.size,k/6)
    return 1
  }
}

function elementBuffer(gl:GL,data:Uint16Array) {
  const buffer=gl.createBuffer()!
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data,gl.STATIC_DRAW)
  return {buffer,count:data.length}
}

export function grainData() {
  const bytes=new Uint8Array(256*256*2)
  for (let i=0;i<bytes.length;i++) bytes[i]=hash(i,87,513)*256
  return bytes
}

function noiseMap(gl:GL) {
  const bytes=grainData()
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,256,256,0,gl.RG,gl.UNSIGNED_BYTE,bytes)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
}

export const shadowSize=768
function shadowMap(gl:GL) {
  const fb=gl.createFramebuffer()!
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
  gl.activeTexture(gl.TEXTURE1)
  const tex=gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D,tex)
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT16,shadowSize,shadowSize)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
    throw new Error('影用フレームバッファを作成できません')
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  gl.activeTexture(gl.TEXTURE0)
  return fb
}

export function gridMeshes() {
  return [indices(),indices(0,0),indices(1,0),indices(0,1),indices(1,1)]
}

export class Renderer {
  readonly motion=new Float32Array(12)
  readonly camera = new Camera()
  readonly quality = new Quality()
  readonly effects: Effects
  calls = 0
  readonly shaderMs:number
  private readonly uniform: WebGLBuffer
  private readonly sky: Program
  private readonly land: Program
  private readonly object: Program
  private readonly cast: Program
  private readonly shadows: WebGLFramebuffer
  readonly layers
  private readonly meshes
  readonly batches:Record<Kind,Batch>
  readonly kinds: Kind[]
  private readonly bikeVAO:WebGLVertexArrayObject
  private readonly bikeCount:number
  private lastX=Infinity
  private lastZ=Infinity
  private detail=1

  constructor(private gl:GL) {
    const begin=performance.now()
    this.sky=new Program(gl,skyVert,skyFrag)
    this.land=new Program(gl,landVert,landFrag)
    this.object=new Program(gl,objectVert,objectFrag)
    this.cast=new Program(gl,'#define CAST\n'+objectVert,'void main(){}')
    this.shaderMs=performance.now()-begin
    this.shadows=shadowMap(gl)
    gl.useProgram(this.land.handle)
    gl.uniform1i(this.land.loc('shadows'),1)
    this.uniform=gl.createBuffer()!
    gl.bindBuffer(gl.UNIFORM_BUFFER,this.uniform)
    gl.bufferData(gl.UNIFORM_BUFFER,this.camera.data.byteLength,gl.DYNAMIC_DRAW)
    gl.bindBufferBase(gl.UNIFORM_BUFFER,0,this.uniform)
    noiseMap(gl)
    gl.bindVertexArray(null)
    this.meshes=gridMeshes().map(a=>elementBuffer(gl,a))
    this.layers=Array.from({length:8},(_,i)=>{
      const grid=new Grid(1<<i), buffer=gl.createBuffer()!
      const vao=layout(gl,buffer,[4,4,3])
      gl.bufferData(gl.ARRAY_BUFFER,grid.data.byteLength,gl.DYNAMIC_DRAW)
      return {grid,buffer,vao,revision:0,uploaded:-1}
    })
    const bike=motorcycle()
    this.bikeVAO=layout(gl,gl.createBuffer()!,[3,3,3,1])
    this.bikeCount=bike.vertices.length/10
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(bike.vertices),gl.STATIC_DRAW)
    const scenery=models()
    this.kinds=Object.keys(scenery) as Kind[]
    this.batches={} as Record<Kind,Batch>
    for (const k of this.kinds)
      this.batches[k]=new Batch(gl,scenery[k],k==='rock'?7200:k==='yucca'||k==='cactus'?2800:64)
    const effectsStart=performance.now()
    this.effects=new Effects(gl,(x,z)=>{
      const a=this.camera.data
      return anchor(this.layers,a[16]+a[18],a[17]+a[19],x,z,a[36])
    })
    this.shaderMs+=performance.now()-effectsStart
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.clearColor(.78,.56,.43,1)
  }

  private place = (k:Kind,x:number,y:number,z:number,s:number,r:number,f:number) =>
    this.batches[k].add(x,y,z,s,r,f)

  cut(i:number) {
    const grid=this.layers[i].grid, inner=this.layers[i-1]?.grid
    return inner?1+(inner.x-grid.x)/grid.step+2*(inner.z-grid.z)/grid.step:0
  }

  pack(kind:Kind, b:Bike, cast:boolean) {
    return this.batches[kind].pack(this.camera.data,this.detail,this.layers,b,cast,kind)
  }

  private ground() {
    const gl=this.gl, a=this.camera.data, l=this.land.loc('grid')
    gl.useProgram(this.land.handle)
    for (let i=0;i<this.layers.length;i++) {
      const {grid,vao}=this.layers[i], d=grid.step
      if (i && d*15>this.quality.far+10) break
      const mesh=this.meshes[this.cut(i)]
      const layer=this.layers[i]
      if (layer.uploaded!==layer.revision) {
        gl.bindBuffer(gl.ARRAY_BUFFER,layer.buffer)
        gl.bufferSubData(gl.ARRAY_BUFFER,0,grid.data)
        layer.uploaded=layer.revision
      }
      gl.uniform3f(l,grid.x-a[16],grid.z-a[17],d)
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.buffer)
      gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0)
      this.calls++
    }
  }

  private objects(b:Bike,cast:boolean) {
    const gl=this.gl, program=cast?this.cast:this.object
    gl.useProgram(program.handle)
    gl.uniform4fv(program.loc('ride'),this.motion,0,4)
    gl.uniform3fv(program.loc('wheel'),this.motion,4,3)
    gl.uniform4fv(program.loc('spin'),this.motion,8,4)
    gl.bindVertexArray(this.bikeVAO)
    gl.drawArrays(gl.TRIANGLES,0,this.bikeCount)
    this.calls++
    for (let i=0;i<this.kinds.length;i++) {
      const kind=this.kinds[i]
      this.calls+=this.batches[kind].draw(this.pack(kind,b,cast))
    }
  }

  draw(b:Bike,started:boolean,dt:number,time:number,hour:number,w:number,h:number,upgrade?:Upgrade) {
    const gl=this.gl, canvas=gl.canvas as HTMLCanvasElement, q=this.quality
    const ratio=q.ratio(w,h,devicePixelRatio)
    const width=Math.max(1,Math.round(w*ratio)), height=Math.max(1,Math.round(h*ratio))
    if (canvas.width!==width || canvas.height!==height) {
      canvas.width=width; canvas.height=height
    }
    this.camera.update(b,w/h,started,dt,time,hour,q.far)
    const a=this.camera.data
    const st=b.stunts, m=this.motion
    m[0]=b.yaw; m[1]=b.pitch
    m[2]=b.lean+st.wobble*.5*Math.sin(st.wobble*24)+1.17*Math.sin(st.crash*Math.PI/.49)
    m[3]=b.suspension; m[4]=b.wheel; m[5]=b.steer*.31-b.slide*.44; m[6]=st.tuck
    m[7]=q.amount
    m.set(st.rotation,8)
    this.calls=0
    for (const layer of this.layers) {
      if (layer.grid.update(b.world,b.x,b.z)) layer.revision++
    }
    if (Math.abs(this.lastX-b.x)>21 || Math.abs(this.lastZ-b.z)>21) {
      this.lastX=b.x; this.lastZ=b.z
      for (const k of this.kinds) this.batches[k].count=0
      populate(b.world,b.x,b.z,this.place)
    }
    this.detail=mix(this.detail,q.amount,Math.min(dt,1))
    if (upgrade?.draw(this,b,width,height,dt)) return
    gl.bindBuffer(gl.UNIFORM_BUFFER,this.uniform)
    gl.bufferSubData(gl.UNIFORM_BUFFER,0,a)
    if (a[23]>.02) {
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadows)
      gl.viewport(0,0,shadowSize,shadowSize)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      this.objects(b,true)
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    }
    gl.viewport(0,0,width,height)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    this.ground()
    this.objects(b,false)
    gl.bindVertexArray(null)
    gl.useProgram(this.sky.handle)
    gl.drawArrays(gl.TRIANGLES,0,3)
    this.calls++
    this.calls+=this.effects.draw(a)
  }
}
