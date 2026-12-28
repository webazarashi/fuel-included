import type { Renderer } from './render'
import type { Bike } from './ride'

export interface GpuView {
  readonly canvas:HTMLCanvasElement
  draw(scene:Renderer, bike:Bike, width:number, height:number):number
  dispose():void
}

type Loader=()=>Promise<{createView(device:GPUDevice,format:GPUTextureFormat):Promise<GpuView>}>
const retryKey='kouya.webgpu.retry.v5'
export const retryDelay=24*60*60*1000
type Reason=''|'API'|'WAIT'|'ADP'|'DEV'|'LOAD'|'PIPE'|'FRAME'|'TIME'|'LOST'|'ERR'|'SLOW'
type Phase='idle'|'loading'|'trial'|'checking'|'ready'|'active'|'failed'

export class Upgrade {
  phase:Phase='idle'
  reason:Reason=''
  private device?:GPUDevice
  private view?:GpuView
  private timer?:ReturnType<typeof setTimeout>
  private elapsed=0
  private frames=0
  private slow=0

  constructor(private requestStill?:()=>void) {}

  get active() {return this.phase==='active'}
  get name() {return this.active?'WebGPU':'WebGL2'}

  async start(mode:string|null, gpu:GPU|undefined, load:Loader=()=>import('./gpu/device')) {
    if (mode==='webgl' || this.phase!=='idle') return
    if (!gpu) { this.reason='API'; return }
    try {
      if (mode!=='webgpu' && Number(localStorage.getItem(retryKey))>Date.now()) {
        this.reason='WAIT'
        return
      }
    } catch { /* A WebView may block storage. */ }

    this.phase='loading'
    this.timer=setTimeout(()=>this.fail('TIME'),8000)
    let stage:Reason='ADP'
    try {
      const adapter=await gpu.requestAdapter()
      if (!adapter) return this.fail('ADP')
      if (this.stopped()) return
      stage='DEV'
      const device=await adapter.requestDevice()
      if (this.stopped()) { device.destroy(); return }
      this.device=device
      void device.lost.then(()=>this.fail('LOST'))
      device.addEventListener('uncapturederror',event=>{
        event.preventDefault()
        this.fail('ERR')
      })
      stage='LOAD'
      const module=await load()
      if (this.stopped()) return
      stage='PIPE'
      this.scope(device)
      let view:GpuView
      try {
        view=await module.createView(device,gpu.getPreferredCanvasFormat())
      } catch (error) {
        await this.errors(device)
        throw error
      }
      if (this.stopped()) {view.dispose();return}
      this.view=view
      if (await this.errors(device)) return this.fail('PIPE')
      if (!this.stopped()) {
        // A hidden or landscape page won't request a frame until it resumes.
        clearTimeout(this.timer)
        this.phase='trial'
        this.requestStill?.()
      }
    } catch { this.fail(stage) }
  }

  private scope(device:GPUDevice) {
    device.pushErrorScope('internal')
    device.pushErrorScope('out-of-memory')
    device.pushErrorScope('validation')
  }

  private async errors(device:GPUDevice) {
    const issues=await Promise.all([device.popErrorScope(),device.popErrorScope(),device.popErrorScope()])
    return issues.some(Boolean)
  }

  private stopped() {return this.phase==='failed'}

  private fail(reason:Reason) {
    if (this.stopped()) return
    this.phase='failed'
    this.reason=reason
    clearTimeout(this.timer)
    this.view?.dispose()
    this.view=undefined
    this.device?.destroy()
    this.device=undefined
    try { localStorage.setItem(retryKey,String(Date.now()+retryDelay)) } catch { /* Session only. */ }
  }

  private async check(device:GPUDevice) {
    try {
      const [errors]=await Promise.all([this.errors(device),device.queue.onSubmittedWorkDone()])
      if (errors) return this.fail('FRAME')
      if (!this.stopped()) {
        clearTimeout(this.timer)
        this.phase='ready'
        this.requestStill?.()
      }
    } catch { this.fail('FRAME') }
  }

  private overloaded(dt:number) {
    this.elapsed+=dt
    this.frames++
    if (this.elapsed>=1) {
      this.slow=this.frames/this.elapsed<24 ? this.slow+1 : 0
      this.elapsed=this.frames=0
    }
    return this.slow>=5
  }

  draw(scene:Renderer,bike:Bike,width:number,height:number,dt:number) {
    const view=this.view
    if (!view || this.phase==='checking' || this.phase==='loading') return false
    try {
      if (this.phase==='trial') {
        const device=this.device!
        this.timer=setTimeout(()=>this.fail('TIME'),8000)
        this.scope(device)
        try {
          view.draw(scene,bike,width,height)
        } catch {
          void this.errors(device).catch(()=>{})
          this.fail('FRAME')
          return false
        }
        this.phase='checking'
        void this.check(device)
        return false
      }
      if (this.overloaded(dt)) { this.fail('SLOW'); return false }
      scene.calls=view.draw(scene,bike,width,height)
      if (this.phase==='ready') {
        view.canvas.hidden=false
        this.phase='active'
        try { localStorage.removeItem(retryKey) } catch { /* Storage disabled. */ }
      }
      return true
    } catch {
      this.fail('FRAME')
      return false
    }
  }
}
