import { afterEach, expect, it, vi } from 'vitest'
import { Upgrade, retryDelay } from '../src/upgrade'
import type { Renderer } from '../src/render'
import type { Bike } from '../src/ride'

afterEach(()=>{ vi.useRealTimers(); vi.unstubAllGlobals() })

function setup() {
  vi.useFakeTimers()
  const store=new Map<string,string>()
  vi.stubGlobal('localStorage',{
    getItem:(k:string)=>store.get(k),setItem:(k:string,v:string)=>store.set(k,v),
    removeItem:(k:string)=>store.delete(k),
  })
  let lost!:()=>void, complete!:()=>void
  const queue={onSubmittedWorkDone:()=>new Promise<void>(resolve=>{complete=resolve})}
  const device=Object.assign(new EventTarget(),{
    lost:new Promise<void>(resolve=>{lost=resolve}),
    queue,destroy:vi.fn(),pushErrorScope:vi.fn(),
    popErrorScope:vi.fn(async():Promise<unknown>=>null),
  })
  const adapter={requestDevice:vi.fn(async()=>device)}
  const requestAdapter=vi.fn(async():Promise<typeof adapter|null>=>adapter)
  const gpu={requestAdapter,getPreferredCanvasFormat:()=> 'bgra8unorm'} as unknown as GPU
  const view={canvas:{hidden:true} as HTMLCanvasElement,draw:vi.fn(()=>26),dispose:vi.fn()}
  const createView=vi.fn(async()=>view)
  const load=vi.fn(async()=>({createView}))
  const scene={calls:0} as Renderer
  const bike={speed:38,z:321} as Bike
  const up=new Upgrade()
  const tick=(dt=1/60)=>up.draw(scene,bike,720,1280,dt)
  async function finish() {
    complete()
    await vi.advanceTimersByTimeAsync(0)
  }
  async function active() {
    await up.start(null,gpu,load)
    tick()
    await finish()
    expect(tick()).toBe(true)
  }
  return {up,store,device,adapter,requestAdapter,gpu,load,view,createView,scene,bike,tick,finish,active,lost}
}

it('does not download the WebGPU bundle on WebGL, missing API, adapter or device',async()=>{
  const {gpu,load,adapter,requestAdapter}=setup()
  await new Upgrade().start('webgl',gpu,load)
  const missing=new Upgrade()
  await missing.start(null,undefined,load)
  expect(missing.reason).toBe('API')
  expect(requestAdapter).not.toHaveBeenCalled()
  requestAdapter.mockResolvedValueOnce(null)
  const absent=new Upgrade()
  await absent.start(null,gpu,load)
  expect(absent.reason).toBe('ADP')
  adapter.requestDevice.mockRejectedValueOnce(Error())
  const invalid=new Upgrade()
  await invalid.start('webgpu',gpu,load)
  expect(invalid.reason).toBe('DEV')
  expect(load).not.toHaveBeenCalled()
})

it('uses the hidden canvas until all scopes and the first queue submission succeed',async()=>{
  const {up,gpu,load,view,device,scene,tick,finish}=setup()
  await up.start(null,gpu,load)
  expect(up.phase).toBe('trial')
  await vi.advanceTimersByTimeAsync(60000) // Portrait rendering has not resumed yet.
  expect(tick()).toBe(false)
  expect(tick()).toBe(false)
  expect(view.draw).toHaveBeenCalledTimes(1)
  expect(view.canvas.hidden).toBe(true)
  expect(up.name).toBe('WebGL2')
  await finish()
  expect(up.phase).toBe('ready')
  expect(view.canvas.hidden).toBe(true)
  expect(tick()).toBe(true)
  expect(view.canvas.hidden).toBe(false)
  expect(up.name).toBe('WebGPU')
  expect(scene.calls).toBe(26)
  expect(device.pushErrorScope.mock.calls.flat()).toEqual(['internal','out-of-memory','validation','internal','out-of-memory','validation'])
  expect(device.popErrorScope).toHaveBeenCalledTimes(6)
})

for (const failure of ['LOAD','PIPE','FRAME','TIME']) {
  it('rejects '+failure+' before making the canvas visible',async()=>{
    const {up,gpu,load,view,device,tick,finish}=setup()
    if (failure==='LOAD') load.mockRejectedValueOnce(Error())
    if (failure==='PIPE') device.popErrorScope.mockResolvedValueOnce(Error())
    await up.start(null,gpu,load)
    if (failure==='FRAME') device.popErrorScope.mockResolvedValueOnce(Error())
    expect(tick()).toBe(false)
    if (failure==='TIME') await vi.advanceTimersByTimeAsync(8100)
    if (failure==='FRAME'||failure==='TIME') await finish()
    expect(up.reason).toBe(failure)
    expect(view.canvas.hidden).toBe(true)
    expect(device.destroy).toHaveBeenCalledTimes(1)
    expect(tick()).toBe(false)
  })
}

it('destroys a late device without fetching the shader module',async()=>{
  const {up,gpu,adapter,device,load}=setup()
  adapter.requestDevice.mockImplementationOnce(()=>new Promise(resolve=>setTimeout(()=>resolve(device),9000)))
  const init=up.start(null,gpu,load)
  await vi.advanceTimersByTimeAsync(10000)
  await init
  expect(up.reason).toBe('TIME')
  expect(device.destroy).toHaveBeenCalledOnce()
  expect(load).not.toHaveBeenCalled()
})

for (const reason of ['LOST','ERR','SLOW']) {
  it('returns to WebGL on '+reason+' without resetting the ride or retrying on reload',async()=>{
    const {up,gpu,load,view,device,active,lost,tick,bike,requestAdapter,store}=setup()
    await active()
    if (reason==='LOST') {lost(); await Promise.resolve()}
    if (reason==='ERR') {
      const error=new Event('uncapturederror',{cancelable:true})
      device.dispatchEvent(error)
      expect(error.defaultPrevented).toBe(true)
    }
    if (reason==='SLOW') {
      for (let i=0;i<240;i++) expect(tick(1/30)).toBe(true)
      for (let i=0;i<80;i++) expect(tick(1/20)).toBe(true)
      for (let i=0;i<40;i++) tick(1/20)
    }
    expect(up.reason).toBe(reason)
    expect(tick()).toBe(false)
    expect(bike).toEqual({speed:38,z:321})
    expect(view.dispose).toHaveBeenCalledOnce()
    expect(Number([...store.values()][0])).toBe(Date.now()+retryDelay)
    const next=new Upgrade()
    await next.start(null,gpu,load)
    expect(next.reason).toBe('WAIT')
    expect(requestAdapter).toHaveBeenCalledOnce()
    await new Upgrade().start('webgpu',gpu,load)
    expect(requestAdapter).toHaveBeenCalledTimes(2)
    vi.setSystemTime(Date.now()+retryDelay+1)
    await new Upgrade().start(null,gpu,load)
    expect(requestAdapter).toHaveBeenCalledTimes(3)
  })
}

it('works with blocked storage and falls back synchronously on a draw exception',async()=>{
  const {up,active,tick,view}=setup()
  vi.stubGlobal('localStorage',undefined)
  await active()
  view.draw.mockImplementationOnce(()=>{throw Error()})
  expect(tick()).toBe(false)
  expect(up.name).toBe('WebGL2')
  expect(up.reason).toBe('FRAME')
})
