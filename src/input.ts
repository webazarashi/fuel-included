import { neutral } from './ride'
import { clamp } from './world'

type Action = 'steer' | 'gas' | 'brake' | 'jump'
type Finger = { action: Action, start: number, turn: number, top:number, pull:boolean, x:number, y:number, trick:number }
export const keys = ['ArrowUp','KeyW','ArrowDown','KeyS','Space','ArrowLeft','KeyA','ArrowRight','KeyD',
  'KeyJ','KeyI','KeyK','KeyU','KeyO']

export function bindReleaseEvents(target:Window, orientation:ScreenOrientation|undefined,
  input:Input, release:()=>void) {
  target.addEventListener('pointerup',e=>input.up(e.pointerId))
  target.addEventListener('pointercancel',e=>input.cancel(e.pointerId))
  target.addEventListener('lostpointercapture',e=>input.cancel(e.pointerId))
  target.addEventListener('keyup',e=>input.keyUp(e.code))
  target.addEventListener('blur',release)
  target.addEventListener('orientationchange',release)
  orientation?.addEventListener('change',release)
}

export class Input {
  readonly fingers = new Map<number, Finger>()
  readonly pressed = new Set<string>()
  readonly value = neutral()
  private launch = 0
  private left?: number
  private air=false
  private tap=false
  private pending=false
  private trick=0
  steering=false
  throttle=false
  constructor(private cancelCharge?:()=>void) {}

  start() { this.launch = 1.7 }

  keyDown(code:string) {
    if (code==='KeyJ') this.pending=true
    this.pressed.add(code)
  }

  keyUp(code:string) {
    if (this.pressed.delete(code) && code==='KeyJ' && this.pending) this.tap=true
  }

  down(id: number, action: Action, x: number, y=0) {
    this.fingers.set(id, { action, start:x, turn:0, top:y, pull:false, x,y,trick:0 })
    if (action==='jump') this.pending=true
    if (action==='brake') this.launch=0
  }

  airborne(air:boolean) {
    if (air===this.air) return
    this.air=air
    this.trick=0
    for (const f of this.fingers.values()) {
      f.start=f.x; f.top=f.y; f.turn=f.trick=0; f.pull=false
    }
  }

  move(id: number, x: number, range: number, y=0, width=Infinity, height=Infinity) {
    const finger = this.fingers.get(id)
    if (!finger) return
    if (x<0 || y<0 || x>=width || y>=height) { this.cancel(id); return }
    finger.x=x; finger.y=y
    const dx=x-finger.start, dy=finger.top-y
    if (this.air) {
      const previous=finger.trick
      finger.trick=Math.max(Math.abs(dx),Math.abs(dy))<(previous?16:32)?0:
        Math.abs(dy)>Math.abs(dx)?Math.sign(dy):2*Math.sign(dx)
      if (finger.trick && !previous) this.trick=finger.trick
      return
    }
    if (finger.action==='jump') return
    const fraction=clamp((Math.abs(dx)-1.5)/(range-1.5))
    finger.turn=Math.sign(dx)*fraction*(1+.34*(1-fraction))
    if (finger.action==='gas') finger.pull=-dy>(finger.pull?28:48)
    if (Math.abs(dx)>range) finger.start=x-Math.sign(dx)*range
  }

  up(id:number) {
    if (this.fingers.get(id)?.action==='jump' && this.pending) this.tap=true
    this.fingers.delete(id)
  }

  cancel(id:number) {
    const f=this.fingers.get(id)
    if (!f) return
    this.fingers.delete(id)
    this.launch=0
    if (f.trick) this.trick=0
    if (f.action==='jump') {
      this.tap=this.pending=false
      this.cancelCharge?.()
    }
  }

  reset() {
    this.fingers.clear()
    this.pressed.clear()
    this.launch=this.trick=0
    this.tap=this.pending=false
    this.cancelCharge?.()
    this.read(0)
  }

  private collect = (f:Finger) => {
    if (f.action==='jump') this.value.jump=1
    if (f.action==='brake' || f.pull) this.value.brake=1
    if (f.action==='gas' && !f.pull) this.value.gas=1
    if (f.action==='steer') this.left=f.turn
    else if (Math.abs(f.turn)>Math.abs(this.value.steer)) this.value.steer=f.turn
    if (f.trick) this.trick=f.trick
  }

  read(dt:number) {
    const k=this.pressed,v=this.value
    v.steer=Number(k.has('KeyD') || k.has('ArrowRight'))-Number(k.has('KeyA') || k.has('ArrowLeft'))
    v.gas=Number(k.has('KeyW') || k.has('ArrowUp'))
    v.brake=Number(k.has('KeyS') || k.has('ArrowDown') || k.has('Space'))
    v.jump=k.has('KeyJ')?1:undefined
    this.left=undefined
    this.fingers.forEach(this.collect)
    v.steer=this.left??v.steer
    this.steering=this.left!==undefined || !!v.steer
    v.tap=this.tap && !v.jump || undefined
    this.tap=this.pending=false
    v.flip=(Math.abs(this.trick)===1?this.trick:Number(k.has('KeyI'))-Number(k.has('KeyK'))) || undefined
    v.roll=(Math.abs(this.trick)===2?this.trick/2:Number(k.has('KeyO'))-Number(k.has('KeyU'))) || undefined
    this.trick=0
    this.throttle=!!v.gas
    if (v.brake) this.launch=0
    if (this.launch>0) {
      v.gas=1
      this.launch-=dt
    }
    return v
  }
}
