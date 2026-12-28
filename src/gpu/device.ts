import type { GpuView } from '../upgrade'
import type { Bike } from '../ride'
import { grainData, gridMeshes, shadowSize, type Renderer } from '../render'
import { SIDE, STRIDE, RADIUS, MORPH_START, MORPH_END } from '../grid'
import type { Mesh } from '../mesh'
import { motorcycle } from '../model'
import { models, type Kind } from '../scenery'
import scene from './scene.wgsl?raw'
import terrain from './terrain.wgsl?raw'
import objects from './models.wgsl?raw'
import effects from './effects.wgsl?raw'
import matsynth from '../../public/licenses/matsynth/material.wgsl?raw'

export const wgsl=[
  'const SIDE='+SIDE+'u; const RADIUS='+RADIUS+'.;',
  'const MORPH_START='+MORPH_START+'.; const MORPH_END='+MORPH_END+'.;',
  scene,matsynth,terrain,objects,effects
].join('\n')

function layout(sizes:number[],instance=false):GPUVertexBufferLayout {
  let stride=0
  const attributes=sizes.map((size,i)=>{
    const offset=stride
    stride+=size*4
    const format=(size===1?'float32':'float32x'+size) as GPUVertexFormat
    return {shaderLocation:i+(instance?4:0),offset,format}
  })
  return {arrayStride:stride,attributes,stepMode:instance?'instance':'vertex'}
}

export const terrainLayout=layout([4,4,3])

async function pipelines(device:GPUDevice,format:GPUTextureFormat) {
  const module=device.createShaderModule({label:'kouya-rider',code:wgsl})
  const info=await module.getCompilationInfo()
  const error=info.messages.find(m=>m.type==='error')
  if (error) throw Error(error.lineNum+' '+error.message)
  const fragment=GPUShaderStage.FRAGMENT
  const shared=device.createBindGroupLayout({entries:[
    {binding:0,visibility:GPUShaderStage.VERTEX|fragment,buffer:{}},
    {binding:1,visibility:fragment,texture:{}},
    {binding:2,visibility:fragment,sampler:{}},
  ]})
  const depth=device.createBindGroupLayout({entries:[
    {binding:0,visibility:fragment,texture:{sampleType:'depth'}},
    {binding:1,visibility:fragment,sampler:{type:'comparison'}},
  ]})
  const common=device.createPipelineLayout({bindGroupLayouts:[shared]})
  const ground=device.createPipelineLayout({bindGroupLayouts:[shared,depth]})
  const model=[layout([3,3,3,1]),layout([4,2],true)]
  const blend:GPUBlendState={
    color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
    alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},
  }
  const make=(label:string,buffers:GPUVertexBufferLayout[])=>device.createRenderPipelineAsync({
    label, layout:label==='land'?ground:common,
    vertex:{module,entryPoint:label+'Vertex',buffers},
    fragment:label==='shadow'?undefined:{
      module,entryPoint:label+'Color',targets:[{format,blend:label==='effect'?blend:undefined}],
    },
    depthStencil:{
      format:label==='shadow'?'depth16unorm':'depth24plus',
      depthWriteEnabled:label!=='effect',depthCompare:'less-equal',
    },
  })
  const [sky,land,modelPass,shadow,effect]=await Promise.all([
    make('sky',[]),make('land',[terrainLayout]),make('model',model),
    make('shadow',model),make('effect',[layout([3,2,3,4])]),
  ])
  return {shared,depth,sky,land,model:modelPass,shadow,effect}
}

export async function createView(device:GPUDevice,format:GPUTextureFormat):Promise<GpuView> {
  const pipes=await pipelines(device,format)
  const canvas=document.createElement('canvas')
  canvas.id='enhanced'
  canvas.hidden=true
  canvas.setAttribute('aria-hidden','true')
  const context=canvas.getContext('webgpu')
  if (!context) throw Error('GPUCanvasContext')
  context.configure({device,format,alphaMode:'opaque'})
  const queue=device.queue
  const dynamic=(size:number,usage:number=GPUBufferUsage.VERTEX)=>device.createBuffer({
    size,usage:usage|GPUBufferUsage.COPY_DST,
  })
  function fixed(data:Uint16Array|Float32Array,usage:number) {
    const buffer=device.createBuffer({size:(data.byteLength+3)&~3,usage,mappedAtCreation:true})
    new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(data.buffer,data.byteOffset,data.byteLength))
    buffer.unmap()
    return buffer
  }
  function mesh(m:Mesh,stone=false) {
    const vertices=new Float32Array(m.vertices)
    if (stone) for (let i=9;i<vertices.length;i+=10) vertices[i]=8
    return {buffer:fixed(vertices,GPUBufferUsage.VERTEX),count:vertices.length/10}
  }

  const state=new Float32Array(52+8*4)
  const uniform=dynamic(state.byteLength,GPUBufferUsage.UNIFORM)
  const grain=device.createTexture({size:[256,256],format:'rg8unorm',
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
  queue.writeTexture({texture:grain},grainData(),{bytesPerRow:512},[256,256])
  const shared=device.createBindGroup({layout:pipes.shared,entries:[
    {binding:0,resource:{buffer:uniform}},
    {binding:1,resource:grain.createView()},
    {binding:2,resource:device.createSampler({magFilter:'linear',minFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'})},
  ]})
  const shadow=device.createTexture({size:[shadowSize,shadowSize],format:'depth16unorm',
    usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}).createView()
  const shadows=device.createBindGroup({layout:pipes.depth,entries:[
    {binding:0,resource:shadow},
    {binding:1,resource:device.createSampler({compare:'less-equal',magFilter:'linear',minFilter:'linear'})},
  ]})
  const grids=Array.from({length:8},()=>({buffer:dynamic(SIDE*SIDE*STRIDE*4),revision:-1}))
  const indices=gridMeshes().map(i=>({buffer:fixed(i,GPUBufferUsage.INDEX),count:i.length}))
  const bike=mesh(motorcycle()), blank=dynamic(24)
  const scenery=models()
  const geometry={} as Record<Kind,ReturnType<typeof mesh>>
  const mainInstances:Partial<Record<Kind,GPUBuffer>>={}
  const shadowInstances:Partial<Record<Kind,GPUBuffer>>={}
  for (const kind of Object.keys(scenery) as Kind[]) {
    geometry[kind]=mesh(scenery[kind],kind==='rock'||kind==='arch'||kind==='spire')
  }
  let particles:GPUBuffer|undefined, depth:GPUTexture|undefined, depthView:GPUTextureView
  let calls=0, lastRenderer:Renderer|undefined

  function drawModels(pass:GPURenderPassEncoder,r:Renderer,b:Bike,cast:boolean) {
    const instances=cast?shadowInstances:mainInstances
    pass.setPipeline(cast?pipes.shadow:pipes.model)
    pass.setBindGroup(0,shared)
    pass.setVertexBuffer(0,bike.buffer)
    pass.setVertexBuffer(1,blank)
    pass.draw(bike.count)
    calls++
    for (const kind of r.kinds) {
      const n=r.pack(kind,b,cast)
      if (!n) continue
      const packed=r.batches[kind].visible
      const buffer=instances[kind]??=dynamic(packed.byteLength)
      queue.writeBuffer(buffer,0,packed,0,n)
      pass.setVertexBuffer(0,geometry[kind].buffer)
      pass.setVertexBuffer(1,buffer)
      pass.draw(geometry[kind].count,n/6)
      calls++
    }
  }

  function draw(r:Renderer,b:Bike,width:number,height:number) {
    if (!depth || width!==canvas.width || height!==canvas.height) {
      canvas.width=width; canvas.height=height
      depth?.destroy()
      depth=device.createTexture({size:[width,height],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT})
      depthView=depth.createView()
    }
    calls=0
    const a=r.camera.data
    state.set(a)
    state.set(r.motion,40)
    for (let i=0;i<r.layers.length;i++) {
      const layer=r.layers[i], grid=layer.grid, dest=grids[i]
      if (lastRenderer!==r || dest.revision!==layer.revision) {
        queue.writeBuffer(dest.buffer,0,grid.data)
        dest.revision=layer.revision
      }
      const at=52+i*4
      state[at]=grid.x-a[16];state[at+1]=grid.z-a[17];state[at+2]=grid.step
    }
    lastRenderer=r
    queue.writeBuffer(uniform,0,state)
    const encoder=device.createCommandEncoder()
    if (a[23]>.02) {
      const cast=encoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:{
        view:shadow,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store',
      }})
      drawModels(cast,r,b,true)
      cast.end()
    }
    const pass=encoder.beginRenderPass({
      colorAttachments:[{view:context!.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store'}],
      depthStencilAttachment:{view:depthView,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'},
    })
    pass.setPipeline(pipes.land)
    pass.setBindGroup(0,shared)
    pass.setBindGroup(1,shadows)
    for (let i=0;i<grids.length;i++) {
      if (i && r.layers[i].grid.step*15>r.quality.far+10) break
      const cut=indices[r.cut(i)]
      pass.setVertexBuffer(0,grids[i].buffer)
      pass.setIndexBuffer(cut.buffer,'uint16')
      pass.drawIndexed(cut.count,1,0,0,i)
      calls++
    }
    drawModels(pass,r,b,false)
    pass.setPipeline(pipes.sky)
    pass.draw(3)
    calls++
    const n=r.effects.pack(a)
    if (n) {
      particles??=dynamic(r.effects.data.byteLength)
      queue.writeBuffer(particles,0,r.effects.data,0,n)
      pass.setPipeline(pipes.effect)
      pass.setVertexBuffer(0,particles)
      pass.draw(n/12)
      calls++
    }
    pass.end()
    queue.submit([encoder.finish()])
    return calls
  }
  document.querySelector('#view')!.after(canvas)
  return {canvas,draw,dispose(){
    canvas.remove()
    context.unconfigure()
  }}
}
