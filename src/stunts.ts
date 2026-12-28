import { clamp } from './world'
import type { Bike, Controls } from './ride'

const tau=2*Math.PI
const names=['後転','前転','左ひねり','右ひねり']
type Result = ''|'成功'|'ふらつき'|'転倒'

export class Stunts {
  readonly rotation=new Float32Array([0,0,0,1])
  charge=0
  manual=false
  turns=0
  chain=0
  angle=0
  axis=0
  tuck=0
  result:Result=''
  label=''
  show=0
  crash=0
  wobble=0
  boost=0
  private held=false
  private fired=false
  private buffered=0
  private power=0
  private rate=0
  private previous=0
  private queued=0
  private grace=0

  cancel() {
    this.held=this.fired=false
    this.charge=this.buffered=this.queued=0
  }

  private upright() {
    this.angle=this.axis=this.rate=0
    this.rotation[0]=this.rotation[2]=0
    this.rotation[3]=1
  }

  reset() {
    this.cancel()
    this.upright()
    this.manual=false
    this.turns=this.chain=this.tuck=this.show=this.crash=this.wobble=this.boost=this.grace=0
    this.label=this.result=''
    this.previous=0
  }

  prepare(b:Bike, input:Controls, dt:number) {
    this.show=Math.max(0,this.show-dt)
    this.crash=Math.max(0,this.crash-dt)
    this.wobble=Math.max(0,this.wobble-dt)
    this.boost=Math.max(0,this.boost-dt)
    if (!b.air) this.grace=Math.max(0,this.grace-dt)
    if (!this.grace && !this.show) this.chain=0
    this.buffered=Math.max(0,this.buffered-dt)
    const down=!!input.jump
    if (down && this.held && !this.fired) this.charge=Math.min(1,this.charge+dt/.55)
    if ((!down && this.held && !this.fired) || input.tap || (this.charge===1 && this.held)) {
      this.fired=true
      this.power=this.charge
      this.buffered=.16
      this.charge=0
    }
    // A fully charged thumb can stay down and immediately swipe a trick.
    this.held=down
    if (!down) this.fired=false
    if (this.buffered && !this.crash && (!b.air || (!this.manual && b.air<.13))) {
      this.buffered=0
      this.manual=true
      const ramp=clamp(Math.max(b.vy,b.speed*Math.sin(b.pitch)),0,10)
      b.vy=10.6+8.6*this.power+ramp*.74
      return true
    }
    return false
  }

  begin() {
    this.turns=this.show=this.previous=this.queued=0
    this.label=this.result=''
  }

  rotate(b:Bike, input:Controls, dt:number, clearance:number, gravity:number) {
    const f=input.flip||0, r=input.roll||0
    const command=Math.abs(f)>Math.abs(r)?Math.sign(f):2*Math.sign(r)
    if (command && command!==this.previous) this.queued=command
    this.previous=command
    const near=b.vy<0 && clearance<.16*(-b.vy+2)
    if (!this.axis && command && !this.queued && !near && clearance>2.5) {
      const t=.64
      const floor=b.world.height(b.x+b.vx*t,b.z+b.vz*t)
      if (b.y+b.vy*t-.5*gravity*t*t>floor+.8) this.queued=command
    }
    if (!this.axis && this.queued) {
      this.axis=this.queued
      this.queued=0
      this.rate=6
      this.label=names[(Math.abs(this.axis)-1)*2+Number(this.axis>0)]
      this.show=1.1
    }
    if (this.axis) {
      const assist=near && this.angle>4.55
      this.rate+=((assist?15:10.9)-this.rate)*dt*21
      this.angle+=this.rate*dt
      if (this.angle>=tau) {
        this.turns++
        this.upright()
      } else {
        // Unit quaternion about the chosen local axis. Each completed turn returns to identity.
        const half=this.angle*.5
        const flip=Math.abs(this.axis)===1
        this.rotation[flip?0:2]=Math.sin(half)*Math.sign(this.axis)*(flip?1:-1)
        this.rotation[3]=Math.cos(half)
      }
    }
    this.tuck+=(Number(!!this.axis)-this.tuck)*dt*14
  }

  land(b:Bike) {
    this.manual=false
    const error=Math.min(this.angle,tau-this.angle)
    if (this.angle>tau-.68) this.turns++
    if (this.label) {
      this.show=1.55
      if (error>1.88) {
        this.result='転倒'
        this.crash=.49
        b.vx*=.32; b.vz*=.32
      } else if (error>.68 || !this.turns) {
        this.result='ふらつき'
        this.wobble=.63
        b.vx*=.91; b.vz*=.91
      } else {
        this.result='成功'
        this.boost=.68
        this.chain=(this.grace?this.chain:0)+this.turns
        this.grace=3.6
        const gain=Math.min(6,Math.max(0,68-b.speed))
        b.vx+=Math.sin(b.yaw)*gain; b.vz+=Math.cos(b.yaw)*gain
      }
      if (this.result!=='成功') this.chain=this.grace=this.boost=0
      b.speed=Math.hypot(b.vx,b.vz)
    }
    this.upright()
    this.tuck=0
  }
}
