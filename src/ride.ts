import { Stunts } from './stunts'
import { clamp, materials, mix, World, type Ground } from './world'
import { Contacts } from './contacts'

export const STEP = 1 / 120
export const wheelBase = 1.54
export type Controls = { steer: number, gas: number, brake: number, jump?: number, tap?:boolean, flip?: number, roll?:number }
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
  readonly stunts=new Stunts()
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
  clearance=0
  gliding=false
  wheel = 0
  speed = 0
  suspension = 0
  air = 0
  distance = 0
  landed = 0
  impact = 0
  ground: Ground = 'dirt'
  private settled=3
  private spring = 0
  private slopeAngle = 0
  private safeX = 0
  private safeZ = 0
  private safeYaw = 0

  constructor(readonly world: World) { this.place(0, 0, 0) }

  place(x: number, z: number, yaw = 0) {
    this.contacts.reset()
    this.stunts.reset()
    this.elapsedTicks=this.airTicks=this.clearance=0
    this.gliding=false
    this.settled=3
    this.kicked=false
    this.x = this.safeX = x
    this.z = this.safeZ = z
    this.yaw = this.safeYaw = yaw
    this.vx = this.vy = this.vz = this.speed = 0
    this.air = this.distance = this.landed = this.impact = 0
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

  private contact() {
    const dx = Math.sin(this.yaw) * wheelBase / 2, dz = Math.cos(this.yaw) * wheelBase / 2
    const a = this.world.height(this.x - dx, this.z - dz)
    const b = this.world.height(this.x + dx, this.z + dz)
    this.slopeAngle = clamp(Math.atan2(b - a, wheelBase), -1, 1)
    return (a + b) * .5
  }

  step(input: Controls) {
    const dt = STEP
    const stunt=this.stunts
    const takeoff=stunt.prepare(this,input,dt)
    const gas=stunt.crash?0:input.gas, brake=input.brake
    if (takeoff) this.spring+=2.5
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
      const uphill=Math.max(0,slope)
      const thrust=gas*(14.7-4*clamp(forward/46))
      // Strong low gear on rock faces. Only the component along the throttle is assisted.
      const grade=22*slope-gas*uphill*(17-12*clamp(forward/40))
      const rolling = Math.min(Math.abs(forward) / dt, 1.15 * mat.drag + Math.abs(forward) * .026
        + forward * forward * .0031 * mat.drag)
      forward += (thrust - Math.sign(forward) * rolling - grade) * dt
      if (!gas && !brake && Math.abs(forward)<.3 && Math.abs(slope)<.25) forward=0
      if (brake) forward = Math.max(gas ? 0 : -6, forward - brake * (forward > 0 ? 21 : 6.5) * dt)
      forward = clamp(forward, -12, 69)
      lateral *= Math.exp(-dt * mat.grip * (1 - .78 * drift))
      this.vx = s * forward + c * lateral
      this.vz = c * forward - s * lateral
      this.slide = mix(this.slide, clamp(-lateral / 13, -1, 1), 13 * dt)
    } else {
      this.pitch=mix(this.pitch,clamp(this.vy*.022,-.42,.42),dt*4)
    }
    this.speed = Math.hypot(this.vx, this.vz)
    const lean = clamp(turning * this.speed * .039, -.79, .79)
    this.lean = mix(this.lean, lean, (grounded ? 8 : 3) * dt)
    this.wheel += forward * dt / .36
    this.x += this.vx * dt
    this.z += this.vz * dt
    this.kicked=this.contacts.move(this)
    const last = this.y
    const floor = this.contact()
    const rise = (floor - last) / dt
    const gravity=this.gliding?14:stunt.manual?25:27
    // Release the suspension only if a ballistic arc clears the next stretch of road.
    let lift=takeoff
    if (!lift && grounded && this.speed>9 && this.vy>rise) {
      const t=.145
      const next=this.world.height(this.x+this.vx*t,this.z+this.vz*t)
      const gap=floor+this.vy*t-.5*gravity*t*t-next
      const edge=floor-next>Math.max(3,this.speed*t*1.05)
      const crest=gap>(this.ground==='sand'?1.3:.54) && (this.vy>3.25 || gap>1.08) && this.vy>-2
      if (edge || (crest && this.settled>2.8 && this.slopeAngle<.43)) {
        const ahead=this.world.height(this.x+this.vx*.45,this.z+this.vz*.45)
        lift=edge || floor-ahead>2
        if (lift) this.gliding=floor-ahead>12
      }
      if (lift && edge) this.vy=Math.max(this.vy,8)
    }
    if (grounded && lift) {
      stunt.begin()
      if (takeoff) this.gliding=last-this.world.height(this.x+this.vx*.4,this.z+this.vz*.4)>10
    }
    if (!grounded || lift) {
      stunt.rotate(this,input,dt,last-floor,gravity)
      if (last-floor>12) this.gliding=true
      this.vy=Math.max(-24,this.vy-gravity*dt)
      this.y+=this.vy*dt
    }
    if ((grounded && !lift) || this.y<=floor) {
      this.settled+=dt
      if (!grounded || lift) {
        this.settled=0
        stunt.land(this)
        this.impact = clamp(-this.vy / 15 + this.air * .54)
        if (this.air > .17) this.landed = this.distance
        this.spring -= this.impact * 8.4
      } else {
        this.spring -= clamp(rise - this.vy, 0, 2.5) * .22
      }
      this.vy = grounded ? mix(this.vy,clamp(rise,-25,13),.29) : 0
      this.gliding=false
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
    this.clearance=this.y-floor
    this.elapsedTicks++
    if (grounded && stunt.charge) this.spring-=stunt.charge*37*dt
    this.spring -= (this.suspension * 306 + this.spring * 15) * dt
    this.suspension = clamp(this.suspension + this.spring * dt, -.19, .085)
    if (!Number.isFinite(this.x + this.y + this.z + this.yaw)) this.recover()
  }
}
