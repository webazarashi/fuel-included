import { STEP, type Bike } from './ride'
import { populate, type Kind } from './scenery'

class Prop {
  x=0; y=0; z=0; radius=0; top=0; breakable=false
}

// Visual reactions only. No contact feeds back into the bike's motion.
export class Contacts {
  kicks=0
  breaks=0
  private cx=Infinity
  private cz=Infinity
  private objects:Prop[]=[]
  private count=0
  private next=0
  private thrown=Array.from({length:24},()=>({x:0,z:0,age:2,broken:false}))

  reset() {
    this.kicks=this.breaks=0
    this.cx=Infinity
    for (const o of this.thrown) o.age=2
  }

  private add=(kind:Kind,x:number,y:number,z:number,size:number)=>{
    if (kind!=='yucca' && kind!=='cactus' && kind!=='rock') return
    const o=this.objects[this.count]??=new Prop()
    this.count++
    o.x=x; o.z=z; o.y=y
    o.radius=(kind==='cactus'?.22:.64)*size+.25
    o.top=y+(kind==='cactus'?3.1:.64)*size
    o.breakable=kind==='cactus'||size>=1.08 && kind==='rock'
  }

  lift(x:number,z:number) {
    for (let i=0;i<this.thrown.length;i++) {
      const m=this.thrown[i]
      if (m.x!==x || m.z!==z) continue
      if (m.broken && m.age<1.6) return -Math.min(1,m.age*15,(1.6-m.age)*3)
      if (m.age<.55) return m.age*(.55-m.age)*8
    }
    return 0
  }

  move(b:Readonly<Bike>) {
    for (let i=0;i<this.thrown.length;i++) this.thrown[i].age+=STEP
    if (b.speed<1) return false
    if (Math.abs(this.cx-b.x)>5 || Math.abs(this.cz-b.z)>5) {
      this.cx=b.x; this.cz=b.z
      this.count=0
      populate(b.world,b.x,b.z,this.add,true)
    }
    const x=b.x+Math.sin(b.yaw)*.68,z=b.z+Math.cos(b.yaw)*.68
    let kicked=false
    for (let i=0;i<this.count;i++) {
      const o=this.objects[i]
      if (b.y>o.top || b.y+1.8<o.y || (x-o.x)**2+(z-o.z)**2>o.radius**2 || this.lift(o.x,o.z)) continue
      const m=this.thrown[this.next++%this.thrown.length]
      m.x=o.x; m.z=o.z; m.age=STEP; m.broken=o.breakable
      this.kicks++
      if (m.broken) this.breaks++
      kicked=true
    }
    return kicked
  }
}
