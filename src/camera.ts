import { Bike } from './ride'
import { clamp, ease, mix } from './world'

export class Camera {
  readonly data = new Float32Array(40)
  yaw = 0
  private rise = 0
  private zoom = 0
  private intro = 1
  private landing = 0
  private offset = 0
  reduced = false

  reset(b: Bike, started=false) {
    this.intro = started ? 0 : 1
    this.yaw = b.yaw
    this.rise = b.pitch
    this.landing = this.zoom = this.offset = 0
  }

  private clearance(b:Bike, angle:number, distance:number) {
    const dx=-Math.sin(angle)*distance, dz=-Math.cos(angle)*distance
    let height=-distance*.68
    for (let i=1;i<=9;i++) {
      const f=i/9
      const floor=b.world.height(b.x+dx*f,b.z+dz*f)-b.y
      height=Math.max(height,1.18+(floor+.68-1.18)/f)
    }
    return height
  }

  update(b: Bike, aspect: number, started: boolean, dt: number, time: number, hour: number, far: number) {
    const a = this.data
    const intro = this.intro = Math.max(0, this.intro - (started ? dt * .92 : 0))
    const hero = ease(0, 1, intro)
    const speed = this.zoom = mix(this.zoom, clamp(b.speed / 52), 1 - Math.exp(-dt * 3.3))
    this.yaw = mix(this.yaw, b.yaw - b.slide * .19, 1 - Math.exp(-dt * 6.6))
    this.rise = mix(this.rise, clamp(b.pitch, -.58, 1), 1 - Math.exp(-dt * 4.6))
    this.landing = mix(this.landing, b.impact, 1 - Math.exp(-dt * 16))
    const motion=this.reduced ? .16 : 1
    const compact=ease(.54,.84,aspect)
    const flight=ease(0,7,b.clearance)
    const high=ease(6,42,b.clearance)
    const climb=ease(.32,.99,this.rise)*(1-flight)
    const distance=mix(5.38+speed*1.04+compact*.26+flight*.75-climb*.86,4+compact*.3,hero)
    const lens=mix(.632+.236*speed*(.35+.65*motion),.665,hero)
    const chase=this.yaw+hero*(.34+.045*Math.sin(time*.24)*motion)
    const slope=this.rise*(1-hero)*(b.air?clamp(1-b.air*2.8):1)
    let height=mix(3.43+.52*speed,1.55,hero)-slope*distance*.47
    height+=flight*.72+high*2.6-climb*3.65
    height-=motion*(this.landing*.29-b.suspension*.27)
    // Look for a shoulder to follow when a wall would force an overhead view.
    this.offset*=Math.exp(-dt*2.8)
    let need=this.clearance(b,chase+this.offset,distance)
    if (need>height+1.6) {
      const dir=this.offset!==0?Math.sign(this.offset):
        this.clearance(b,chase+.78,distance)<this.clearance(b,chase-.78,distance)?1:-1
      for (let i=1;i<=5;i++) {
        const angle=dir*i*.38
        const h=this.clearance(b,chase+angle,distance)
        if (h<need) { this.offset=angle; need=h }
        if (need<height+.8) break
      }
    }
    const angleBehind=chase+this.offset
    const eyeX=-Math.sin(angleBehind)*distance, eyeZ=-Math.cos(angleBehind)*distance
    const eyeY=b.y+Math.max(height,need)
    const yaw=angleBehind-hero*.058
    const target=mix(1.96+.48*speed-.17*compact,1.11,hero)-.62*flight-.43*high+.23*climb
    const pitch=Math.atan2(b.y+target-eyeY,distance)
    const roll=b.lean*.056*motion
    const s = Math.sin(yaw), c = Math.cos(yaw), t = Math.sin(pitch), f = Math.cos(pitch)
    const cr = Math.cos(roll), sr = Math.sin(roll)
    a[0] = c*cr + s*t*sr; a[1] = -f*sr; a[2] = -s*cr + c*t*sr; a[3] = lens * aspect
    a[4] = c*sr - s*t*cr; a[5] = f*cr; a[6] = -s*sr - c*t*cr; a[7] = lens
    a[8] = s*f; a[9] = t; a[10] = c*f; a[11] = far
    // All geometry is relative to the same 64 m origin, shifted before float conversion.
    const ox = Math.floor(b.x / 64) * 64, oz = Math.floor(b.z / 64) * 64
    a[12] = b.x - ox + eyeX; a[13] = eyeY; a[14] = b.z - oz + eyeZ; a[15] = time
    a[16] = ox; a[17] = oz; a[18] = b.x - ox; a[19] = b.z - oz
    const angle = (hour - 6) * Math.PI / 12
    const elevation = Math.sin(angle) * .87
    const day = ease(-.22, .16, elevation), sunset = 1 - ease(.12, .68, Math.abs(elevation))
    a[20] = -.45 * Math.cos(angle)
    a[21] = elevation
    a[22] = Math.sqrt(1 - elevation*elevation - a[20]*a[20])
    a[23] = day
    a[24] = mix(.16, .92 + sunset * .08, day)
    a[25] = mix(.21, .86 - sunset * .19, day)
    a[26] = mix(.33, .73 - sunset * .27, day)
    a[27] = sunset
    a[28] = mix(.035, .11 + sunset * .018, day)
    a[29] = mix(.06, .49 - sunset * .19, day)
    a[30] = mix(.145, .73 - sunset * .32, day)
    a[31] = speed*motion
    a[32] = -1240 + 1950 * Math.sin(time * .012) - ox
    a[33] = 1830 + 810 * Math.sin(time * .018) - oz
    a[34] = 1 - ease(210, 1110, Math.hypot(a[18] - a[32], a[19] - a[33]))
    a[35] = b.air
    a[36] = b.y; a[37] = Math.sin(b.yaw); a[38] = Math.cos(b.yaw); a[39] = b.slide
  }
}
