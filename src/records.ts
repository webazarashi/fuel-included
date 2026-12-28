import { type Bike } from './ride'
import { sites } from './world'

export class Records {
  speed = 0
  jump = 0
  combo = 0
  found = 0
  private dirty = false
  private readonly key: string
  constructor(seed:string) {
    this.key='kouya.rider.v1.'+seed
    try {
      const data=JSON.parse(localStorage.getItem(this.key) || '{}')
      if (Number.isFinite(data.speed)) this.speed=data.speed
      if (Number.isFinite(data.jump)) this.jump=data.jump
      if (Number.isInteger(data.combo)) this.combo=data.combo
      if (Number.isInteger(data.found)) this.found=data.found
    } catch { /* Storage can be disabled in WebViews. */ }
  }

  update(b:Bike,notify:(msg:string)=>void) {
    if (b.stunts.chain>this.combo) {
      this.combo=b.stunts.chain
      this.dirty=true
    }
    if (b.speed*3.6 > this.speed) {
      this.speed=b.speed*3.6
      this.dirty=true
    }
    if (b.landed>this.jump && b.landed>=4) {
      this.jump=b.landed
      this.dirty=true
      notify('最長ジャンプ　'+this.jump.toFixed(1)+' m')
    }
    for (let i=0;i<sites.length;i++) {
      const s=sites[i]
      if (this.found & (1<<i) || (b.x-s.x)**2+(b.z-s.z)**2>78**2) continue
      this.found |= 1<<i
      this.dirty=true
      notify(s.name+' を発見')
    }
  }

  save() {
    if (!this.dirty) return
    this.dirty=false
    try {
      const {speed,jump,found,combo}=this
      localStorage.setItem(this.key,JSON.stringify({speed,jump,found,combo}))
    } catch { /* Continue with in-memory records. */ }
  }
}
