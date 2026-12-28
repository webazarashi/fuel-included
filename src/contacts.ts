import { type Bike, STEP } from './ride'
import { type Kind, populate } from './scenery'
import { clamp } from './world'

class Obstacle {
  kind:Kind='rock'
  x=0; z=0; radius=0; top=0; small=false
}

export class Contacts {
  hits=0
  kicks=0
  last:Kind|null=null
  private cx=Infinity
  private cz=Infinity
  private objects:Obstacle[]=[]
  private count=0
  private cooldown=0
  private next=0
  private thrown=Array.from({length:16},()=>({x:0,z:0,age:2}))

  reset() {
    this.hits=this.kicks=this.cooldown=0
    this.last=null
    this.cx=Infinity
    for (const o of this.thrown) o.age=2
  }

  private add=(kind:Kind,x:number,y:number,z:number,size:number)=>{
    if (kind==='arch' || kind==='spire') {
      const offset=25
      const r=kind==='arch'?13:21
      this.circle(kind,x-offset,z,r,y+35,false)
      this.circle(kind,x+offset,z,r,y+35,false)
    } else if (kind==='wind' || kind==='tower') this.circle(kind,x,z,kind==='wind'?2.7*size:5,y+70,false)
    else if (kind==='pole') this.circle(kind,x,z,.17,y+7.7,false)
    else if (kind==='cactus') this.circle(kind,x,z,.24*size,y+3.1*size,false)
    else this.circle(kind,x,z,.72*size,y+.68*size,kind==='yucca'||size<1.08)
  }

  private circle(kind:Kind,x:number,z:number,r:number,top:number,small:boolean) {
    if ((x-this.cx)**2+(z-this.cz)**2>(10+r)**2) return
    const o=this.objects[this.count]??=new Obstacle()
    this.count++
    o.kind=kind; o.x=x; o.z=z; o.radius=r; o.top=top; o.small=small
  }

  lift(x:number,z:number) {
    for (let i=0;i<this.thrown.length;i++) {
      const m=this.thrown[i]
      if (m.age<.55 && m.x===x && m.z===z) return m.age*(.55-m.age)*8
    }
    return 0
  }

  move(b:Bike) {
    b.kicked=false
    if (Math.abs(this.cx-b.x)>5 || Math.abs(this.cz-b.z)>5) {
      this.cx=b.x; this.cz=b.z
      this.count=0
      populate(b.world,b.x,b.z,this.add,true)
    }
    this.cooldown-=STEP
    for (let i=0;i<this.thrown.length;i++) this.thrown[i].age+=STEP
    const s=Math.sin(b.yaw), c=Math.cos(b.yaw)
    for (let i=0;i<this.count;i++) {
      const o=this.objects[i]
      const dx=b.x-o.x,dz=b.z-o.z, radius=o.radius+.34
      if (dx*dx+dz*dz>(radius+.6)**2 || b.y>o.top+.18) continue
      const along=clamp(-(dx*s+dz*c),-.52,.52)
      const x=dx+s*along,z=dz+c*along
      const d=Math.hypot(x,z)
      if (d>=radius) continue
      if (o.small) {
        if (b.speed<2 || this.lift(o.x,o.z)>0) continue
        const m=this.thrown[this.next]
        this.next=(this.next+1)%this.thrown.length
        m.x=o.x; m.z=o.z; m.age=STEP
        this.kicks++
        b.kicked=true
        continue
      }
      const nx=d>.001?x/d:-s,nz=d>.001?z/d:-c
      b.x+=nx*(radius-d+.01)
      b.z+=nz*(radius-d+.01)
      const inward=-(nx*b.vx+nz*b.vz)
      if (inward<=0) continue
      b.vx+=nx*inward*1.08
      b.vz+=nz*inward*1.08
      if (this.cooldown>0) continue
      this.hits++
      this.last=o.kind
      this.cooldown=.25
      const side=nx*c-nz*s>=0?1:-1
      const push=Math.min(13,2+inward*.56)
      b.vx-=nz*side*push
      b.vz+=nx*side*push
      const loss=Math.min(1,Math.max(3,b.speed*.93)/Math.max(.01,Math.hypot(b.vx,b.vz)))
      b.vx*=loss
      b.vz*=loss
      b.yaw+=side*(.29+.52*clamp(inward/18))
      b.impact=clamp(.26+inward*.018)
    }
  }
}
