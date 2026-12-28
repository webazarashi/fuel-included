import { neutral } from './ride'
import { clamp } from './world'

type Action = 'steer' | 'gas' | 'brake'
type Finger = { action: Action, start: number, turn: number, top:number, pull:boolean }
export const keys = ['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'Space', 'ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD']

export function bindReleaseEvents(target:Window, orientation:ScreenOrientation|undefined,
  input:Input, release:()=>void) {
  target.addEventListener('pointerup',e=>input.up(e.pointerId))
  target.addEventListener('pointercancel',e=>input.cancel(e.pointerId))
  target.addEventListener('lostpointercapture',e=>input.cancel(e.pointerId))
  target.addEventListener('keyup',e=>input.pressed.delete(e.code))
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

  start() { this.launch = 1.7 }

  down(id: number, action: Action, x: number, y=0) {
    this.fingers.set(id, { action, start: x, turn: 0, top:y, pull:false })
    if (action === 'brake') this.launch = 0
  }

  move(id: number, x: number, range: number, y=0) {
    const finger = this.fingers.get(id)
    if (!finger) return
    const t = (x - finger.start) / range
    const fraction=clamp((Math.abs(x-finger.start)-1.5)/(range-1.5))
    finger.turn=Math.sign(t)*fraction*(1+.34*(1-fraction))
    if (finger.action==='gas') finger.pull=y-finger.top>(finger.pull?28:48)
    if (Math.abs(t) > 1) finger.start = x - Math.sign(t) * range
  }

  up(id: number) { this.fingers.delete(id) }
  cancel(id: number) {
    if (this.fingers.delete(id)) this.launch = 0
  }

  reset() {
    this.fingers.clear()
    this.pressed.clear()
    this.launch = 0
    this.read(0)
  }

  private collect = (finger: Finger) => {
    if (finger.action === 'brake' || finger.pull) this.value.brake = 1
    if (finger.action === 'gas' && !finger.pull) this.value.gas = 1
    if (finger.action === 'steer') this.left = finger.turn
    else if (Math.abs(finger.turn) > Math.abs(this.value.steer))
      this.value.steer = finger.turn
  }

  read(dt: number) {
    const k = this.pressed, v = this.value
    v.steer = Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft'))
    v.gas = Number(k.has('KeyW') || k.has('ArrowUp'))
    v.brake = Number(k.has('KeyS') || k.has('ArrowDown') || k.has('Space'))
    this.left = undefined
    this.fingers.forEach(this.collect)
    v.steer = this.left ?? v.steer
    if (v.brake) this.launch = 0
    if (this.launch > 0) {
      v.gas = 1
      this.launch -= dt
    }
    return v
  }
}
