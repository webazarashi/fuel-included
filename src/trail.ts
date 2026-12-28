import { Bike, STEP, wheelBase } from './ride'
import { clamp, hash, materials, type Ground } from './world'

const dustColors:Record<Ground,number[]> = {
  dirt:[0xffda9c,0xc57336], sand:[0xffebac,0xdb903f], gravel:[0xeec9a3,0xb67a59],
  salt:[0xfffefa,0xdce7ed], stone:[0xf8ac76,0xb95432], asphalt:[0xaaa19f,0x797370],
}

export class Mark {
  x=0; y=0; z=0; age=100
  dx=0; dy=0; dz=0
  width=0; alpha=0; tint=0
  carryX=0; carryZ=0
  life=0
  aspect=1; angle=0; spin=0; variation=0
  leftY=0; rightY=0
  start=false
}

const capacity = (n:number)=>Array.from({length:n},()=>new Mark())
export type GroundHeight = (x:number,z:number)=>number

export class Trail {
  readonly dust=capacity(324)
  readonly pebbles=capacity(64)
  readonly tracks=capacity(360)
  readonly tip=new Mark()
  head=0
  rear=0
  section=false
  dustCount=0
  private chip=0
  private stride=0
  private scatter=0
  private sequence=0
  private airborne=false

  readonly particle=new Float32Array(5)
  readonly quad=new Float32Array(16)
  dustInView=0

  sample(d:Mark,stone:boolean,a:Float32Array) {
    const t=d.age
    if (t>=d.life) return false
    const drift=.137*(1-Math.exp(-t/.137))
    const x=d.x-a[16]+d.dx*t+d.carryX*drift
    const z=d.z-a[17]+d.dz*t+d.carryZ*drift
    const y=d.y+d.dy*(stone?t:t/(1+t))-(stone?9*t*t:0)
    const depth=(x-a[12])*a[8]+(y-a[13])*a[9]+(z-a[14])*a[10]
    if (depth<.65) return false
    const r=stone ? -d.width : Math.min(d.width+Math.min(1.98,t*1.44+drift*2.5),depth*a[3]*.62)
    const alpha=d.alpha*(1-t/d.life)*clamp((depth-.65)/1.75)
    if (alpha<.012) return false
    const horizontal=(x-a[12])*a[0]+(y-a[13])*a[1]+(z-a[14])*a[2]
    const vertical=(x-a[12])*a[4]+(y-a[13])*a[5]+(z-a[14])*a[6]
    if (Math.abs(horizontal)>depth*a[3]+Math.abs(r) || Math.abs(vertical)>depth*a[7]+Math.abs(r)) return false
    const p=this.particle
    p[0]=x; p[1]=y; p[2]=z; p[3]=r; p[4]=alpha
    return true
  }

  // Rotate before sampling the terrain so each corner fades at its own contact height.
  dustQuad(d:Mark,a:Float32Array,heightAt:GroundHeight) {
    const p=this.particle, q=this.quad, r=p[3]
    const theta=d.angle+d.spin*d.age
    const c=Math.cos(theta)*r, s=Math.sin(theta)*r
    let above=false
    for (let i=0;i<4;i++) {
      const u=i&1?1:-1, v=(i&2?1:-1)*d.aspect
      const h=c*u-s*v, k=s*u+c*v
      const x=p[0]+a[0]*h+a[4]*k
      const y=p[1]+a[1]*h+a[5]*k
      const z=p[2]+a[2]*h+a[6]*k
      const gap=y-heightAt(a[16]+x,a[17]+z)
      q[4*i]=x; q[4*i+1]=y; q[4*i+2]=z
      q[4*i+3]=(gap-.018)/(.045+r*.38)
      if (gap>.018) above=true
    }
    return above
  }

  clear() {
    for (const m of this.dust) m.age=100
    for (const m of this.tracks) m.age=100
    for (const m of this.pebbles) m.age=100
    this.section=this.airborne=false
    this.stride=this.scatter=this.dustCount=this.dustInView=this.sequence=0
  }

  private puff(b:Bike,side:number,amount:number,stone:boolean) {
    const m=stone ? this.pebbles[this.chip] : this.dust[this.head]
    if (stone) this.chip=(this.chip+1)%this.pebbles.length
    else {
      this.head=(this.head+1)%this.dust.length
      if (m.age>=m.life) this.dustCount++
    }
    const tire=this.tip
    const c=Math.cos(b.yaw), s=Math.sin(b.yaw)
    const slip=Math.abs(b.slide), speed=clamp(b.speed/45)
    const random=hash(++this.sequence,13,b.world.seed)
    const lateral=side*(1.3+random*2.6+speed*2.2+b.impact*2)+b.slide*5
    const spread=side*(stone ? .13 : .135+speed*.069)
    m.age=0
    m.x=tire.x+c*spread
    m.z=tire.z-s*spread
    m.y=tire.y+.09+random*.095
    m.dx=c*lateral-s*1.7+.56
    m.dz=-s*lateral-c*1.7
    m.dy=(stone?2.7:1.14)+random*1.8+speed+slip+b.impact*2
    m.carryX=b.vx*.63
    m.carryZ=b.vz*.63
    m.width=stone ? .019+random*.031 : .26+speed*.13+random*.13+.11*slip
    m.alpha=stone ? .92 : amount*(.53+hash(this.sequence,23,b.world.seed)*.21)
    m.life=stone ? .34+random*.2 : 1.55+.52*speed+.36*random
    m.tint=stone?0x692e19:dustColors[b.ground][random>.36?0:1]
    if (!stone) {
      const salt=b.ground==='salt'
      m.variation=hash(this.sequence,29,b.world.seed)
      m.aspect=(salt ? .53 : .67)+.14*random
      m.angle=(m.variation-.5)*(salt ? .36 : 1.34)
      m.spin=(hash(this.sequence,31,b.world.seed)-.5)*(salt ? .32 : 1.16)
      m.width*=.84+.3*hash(this.sequence,37,b.world.seed)
      if (salt) {
        m.dy*=.48
        m.width*=1.06
        m.alpha*=1.26
      } else if (b.ground==='sand') {
        m.y+=.035
        m.width*=1.11
        m.alpha=Math.min(.86,m.alpha*1.28)
      }
    }
  }

  step(b:Bike,quality:number) {
    for (let i=0;i<this.tracks.length;i++) this.tracks[i].age+=STEP
    for (let i=0;i<this.pebbles.length;i++) this.pebbles[i].age+=STEP
    for (let i=0;i<this.dust.length;i++) {
      const m=this.dust[i]
      if (m.age>=m.life) continue
      m.age+=STEP
      if (m.age>=m.life) this.dustCount--
    }
    const landing=this.airborne && !b.air
    this.airborne=b.air>0
    if (this.airborne || (b.speed<.65 && !landing)) {
      this.section=false
      return
    }
    const m=this.tip, s=Math.sin(b.yaw), c=Math.cos(b.yaw)
    const slip=Math.abs(b.slide), speed=clamp(b.speed/43)
    const offset=wheelBase*.5*Math.cos(b.pitch)
    m.x=b.x-s*offset; m.z=b.z-c*offset
    m.width=.11+.154*slip+.05*b.impact
    m.dx=c*m.width; m.dz=-s*m.width
    m.y=b.world.height(m.x,m.z)
    m.leftY=b.world.height(m.x-m.dx,m.z-m.dz)+.021
    m.rightY=b.world.height(m.x+m.dx,m.z+m.dz)+.021
    m.age=0
    m.alpha=(b.ground==='asphalt' ? .2 : .48)+.39*slip
    const n=this.tracks.length, prev=this.tracks[(this.rear+n-1)%n]
    const gap=(prev.x-m.x)**2+(prev.z-m.z)**2
    if (gap>4) this.section=false
    if (!this.section || gap>.0784) {
      const stamp=this.tracks[this.rear]
      Object.assign(stamp,m)
      stamp.start=!this.section
      this.rear=(this.rear+1)%n
    }
    const density=materials[b.ground].dust
    const amount=clamp((.49+.53*density)*(.5+speed*.43+slip*.39+b.impact*.37)*(1.22-.11*quality))
    // Emit by wheel travel. Part of the velocity is inherited briefly by the plume.
    this.stride+=STEP*b.speed*(1.8+slip*.8)*(.45+quality*.55)*Math.sqrt(density)*(b.ground==='sand'?1.14:1)
    if (!this.section || this.stride>=1 || landing || b.kicked) {
      this.stride%=1
      const pairs=landing?1+Math.ceil(b.impact*(b.stunts.boost?7:4)*quality):b.kicked?3:1
      for (let i=0;i<pairs;i++) {
        this.puff(b,-1,amount,false)
        this.puff(b,1,amount,false)
      }
    }
    this.scatter+=STEP*(b.speed*.39+b.impact*22)*density*quality
    if (this.scatter>=1 || b.kicked) {
      this.scatter%=1
      for (let i=0;i<(b.kicked?6:1);i++) this.puff(b,this.chip%2?-1:1,1,true)
    }
    this.section=true
  }
}
