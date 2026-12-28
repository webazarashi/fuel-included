import { type Bike, type Controls } from './ride'
import { type Records } from './records'
import { sites } from './world'

export function el(selector: string) { return document.querySelector<HTMLElement>(selector)! }

export class ControlGuide {
  private remaining=4
  private touched=false

  firstControl() {
    if (this.touched) return
    this.touched=true
    this.remaining=Math.max(this.remaining,2.2)
  }

  advance(dt:number) {
    this.remaining=Math.max(0,this.remaining-dt)
    return this.remaining>0
  }
}

export class Hud {
  readonly guide=new ControlGuide()
  private pads=el('#pads')
  private speed=el('#kmh')
  private rev=el('#rev')
  private steer=el('#steer i')
  private gas=el('#gas')
  private brake=el('#brake')
  private bearing=el('#bearing')
  private arrow=el('#bearing svg')
  private point=el('#bearing span')
  private best=el('#best')
  private toast=el('#toast')
  private last=-1
  private timer=0

  notify=(msg:string)=>{
    this.toast.textContent=msg
    this.toast.style.opacity='1'
    this.timer=2.6
  }

  update(b:Bike,c:Controls,records:Records,dt:number) {
    this.pads.classList.toggle('visible',this.guide.advance(dt))
    const speed=Math.round(b.speed*3.6)
    if (speed!==this.last) {
      this.speed.textContent=String(speed)
      this.rev.style.transform='scaleX('+Math.min(1,speed/205)+')'
      this.last=speed
    }
    this.gas.classList.toggle('held',!!c.gas)
    this.brake.classList.toggle('held',!!c.brake)
    this.steer.style.transform='translateX('+Math.round(27*c.steer)+'px)'
    this.timer-=dt
    if (this.timer<=0) this.toast.style.opacity='0'
    let nearest=Infinity, index=-1
    for (let i=0;i<sites.length;i++) {
      if (records.found & (1<<i)) continue
      const d=Math.hypot(b.x-sites[i].x,b.z-sites[i].z)
      if (d<nearest) { nearest=d; index=i }
    }
    if (index!==-1) {
      const target=sites[index]
      const angle=Math.atan2(target.x-b.x,target.z-b.z)-b.yaw
      this.arrow.style.transform='rotate('+angle+'rad)'
      this.point.textContent=nearest<1000?Math.round(nearest)+' m':(nearest/1000).toFixed(1)+' km'
    } else this.bearing.style.display='none'
    this.best.textContent=speed<2?'最高速 '+Math.round(records.speed)+' km/h　最長ジャンプ '+records.jump.toFixed(1)+' m':''
  }
}
