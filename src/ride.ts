import { clamp, materials, mix, World, type Ground } from './world'
import { Contacts } from './contacts'

export const STEP = 1 / 120
export const wheelBase = 1.54
export type Controls = { steer: number, gas: number, brake: number }
export const neutral = (): Controls => ({ steer: 0, gas: 0, brake: 0 })

export class FixedClock {
  private remainder = 0
  reset() { this.remainder = 0 }
  advance(seconds: number, update: () => void) {
    this.remainder += clamp(seconds, 0, .25)
    while (this.remainder + 1e-10 >= STEP) {
      update()
      this.remainder -= STEP
    }
  }
}

export class Bike {
  readonly contacts = new Contacts()
  kicked=false
  elapsedTicks=0
  airTicks=0
  get contactRatio() { return this.elapsedTicks ? 1-this.airTicks/this.elapsedTicks : 1 }
  x = 0
  z = 0
  y = 0
  vx = 0
  vz = 0
  vy = 0
  yaw = 0
  pitch = 0
  lean = 0
  steer = 0
  slide = 0
  wheel = 0
  speed = 0
  suspension = 0
  air = 0
  distance = 0
  landed = 0
  impact = 0
  ground: Ground = 'dirt'
  private spring = 0
  private slopeAngle = 0
  private stuck = 0
  private deflect = 0
  private side = 1
  private safeX = 0
  private safeZ = 0
  private safeYaw = 0

  constructor(readonly world: World) { this.place(0, 0, 0) }

  place(x: number, z: number, yaw = 0) {
    this.contacts.reset()
    this.elapsedTicks=this.airTicks=this.deflect=0
    this.kicked=false
    this.x = this.safeX = x
    this.z = this.safeZ = z
    this.yaw = this.safeYaw = yaw
    this.vx = this.vy = this.vz = this.speed = 0
    this.air = this.distance = this.stuck = this.landed = this.impact = 0
    this.suspension = this.spring = this.steer = this.slide = this.lean = 0
    this.ground = this.world.ground(x, z)
    this.y = this.contact()
    this.pitch = this.slopeAngle
  }

  recover() {
    const ticks=this.elapsedTicks, air=this.airTicks
    this.place(this.safeX, this.safeZ, this.safeYaw)
    this.elapsedTicks=ticks; this.airTicks=air
  }

  private avoidCliff(s:number,c:number) {
    const reach=4+this.speed*.32
    const x=this.x+reach*s, z=this.z+reach*c
    const rise=(this.world.height(x,z)-this.y)/reach
    const dune=this.ground==='sand' && this.speed>16
    if (this.deflect<=0 && (rise>(dune ? .86 : .56) || this.pitch>(dune ? .76 : .53))) {
      const left=this.world.height(x-c*4,z+s*4)
      const right=this.world.height(x+c*4,z-s*4)
      this.side=Math.abs(this.steer)>.16?Math.sign(this.steer):right<left?1:-1
      this.deflect=.54
    }
    if (this.deflect<=0) return
    this.deflect-=STEP
    const turn=this.side*STEP*(rise>.3 || this.pitch>.28?3.12:1.17)
    this.yaw+=turn
    const speed=Math.max(this.speed*(1-STEP*.57),Math.min(8,this.speed+STEP*14))
    this.vx=Math.sin(this.yaw)*speed
    this.vz=Math.cos(this.yaw)*speed
  }

  private contact() {
    const dx = Math.sin(this.yaw) * wheelBase / 2, dz = Math.cos(this.yaw) * wheelBase / 2
    const a = this.world.height(this.x - dx, this.z - dz)
    const b = this.world.height(this.x + dx, this.z + dz)
    this.slopeAngle = clamp(Math.atan2(b - a, wheelBase), -1, 1)
    return (a + b) * .5
  }

  step(input: Controls) {
    const dt = STEP
    const { gas, brake } = input
    this.landed = 0
    this.impact = Math.max(0, this.impact - dt * 2.7)
    this.steer = mix(this.steer, input.steer, 11 * dt)
    this.ground = this.world.ground(this.x, this.z)
    const mat = materials[this.ground]
    const grounded = this.air === 0
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw)
    let forward = s * this.vx + c * this.vz
    let lateral = c * this.vx - s * this.vz
    const drift = brake * clamp(this.speed / 9) * Math.abs(this.steer)
    const turning = this.steer * (1.92 / (1 + this.speed * .038)) *
      clamp((this.speed + gas * 2) / 5, .13, 1) * (forward < -1 ? -1 : 1)
    this.yaw += turning * (grounded ? 1 + drift * .58 : .29) * dt
    if (grounded) {
      const slope = Math.sin(this.pitch)
      const thrust = gas * (14.7 - 4 * clamp(forward / 46)) * (1 - .77 * Math.abs(slope))
      const rolling = Math.min(Math.abs(forward) / dt, 1.15 * mat.drag + Math.abs(forward) * .026
        + forward * forward * .0031 * mat.drag)
      forward += (thrust - Math.sign(forward) * rolling - 22 * slope) * dt
      if (!gas && !brake && Math.abs(forward)<.3 && Math.abs(slope)<.25) forward=0
      if (brake) forward = Math.max(gas ? 0 : -6, forward - brake * (forward > 0 ? 21 : 6.5) * dt)
      forward = clamp(forward, -12, 69)
      lateral *= Math.exp(-dt * mat.grip * (1 - .78 * drift))
      this.vx = s * forward + c * lateral
      this.vz = c * forward - s * lateral
      if (this.speed>1 || gas) this.avoidCliff(s,c)
      this.slide = mix(this.slide, clamp(-lateral / 13, -1, 1), 13 * dt)
    } else {
      this.pitch = clamp(this.pitch + (.24 * gas - .64 * brake - this.air * .58) * dt, -.98, .9)
    }
    this.speed = Math.hypot(this.vx, this.vz)
    const lean = clamp(turning * this.speed * .039, -.79, .79)
    this.lean = mix(this.lean, lean, (grounded ? 8 : 3) * dt)
    this.wheel += forward * dt / .36
    this.x += this.vx * dt
    this.z += this.vz * dt
    this.contacts.move(this)
    this.speed=Math.hypot(this.vx,this.vz)
    const last = this.y
    const floor = this.contact()
    const rise = (floor - last) / dt
    const gravity=25
    // Release the suspension only if a ballistic arc clears the next stretch of road.
    let lift=false
    if (grounded && this.speed>9 && this.vy>rise && this.vy>-2) {
      const t=.145
      const next=this.world.height(this.x+this.vx*t,this.z+this.vz*t)
      const gap=floor+this.vy*t-.5*gravity*t*t-next
      lift=gap>.48 && (this.vy>3.25 || gap>1.08) && this.deflect<=0
    }
    if (!grounded || lift) {
      this.vy-=gravity*dt
      this.y+=this.vy*dt
    }
    if ((grounded && !lift) || this.y<=floor) {
      if (!grounded) {
        this.impact = clamp(-this.vy / 15 + this.air * .54)
        if (this.air > .17) this.landed = this.distance
        this.spring -= this.impact * 8.4
      } else {
        this.spring -= clamp(rise - this.vy, 0, 2.5) * .22
      }
      this.vy = grounded ? mix(this.vy,clamp(rise,-25,13),.29) : 0
      this.y = floor
      this.pitch = this.slopeAngle
      this.air = this.distance = 0
      if (Math.abs(this.pitch) < .52 && Math.hypot(this.x - this.safeX, this.z - this.safeZ) > 12) {
        this.safeX = this.x
        this.safeZ = this.z
        this.safeYaw = this.yaw
      }
    } else {
      this.air += dt
      this.distance += this.speed * dt
      this.airTicks++
    }
    this.elapsedTicks++
    this.spring -= (this.suspension * 306 + this.spring * 15) * dt
    this.suspension = clamp(this.suspension + this.spring * dt, -.19, .085)
    this.stuck = grounded && Math.abs(this.pitch) > .9 && this.speed < 4 ? this.stuck + dt : 0
    if (this.stuck > .65 || !Number.isFinite(this.x + this.y + this.z + this.yaw)) this.recover()
  }
}
