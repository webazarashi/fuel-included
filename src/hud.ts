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
  private hint=el('#hint')
  private jump=el('#jump')
  private trick=el('#trick')
  private turnPad=el('#steer')
  private meters=-1
  private fill=-1
  private turning=NaN
  private lastResult=''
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

  update(b:Bike,c:Controls,records:Records,dt:number, steering=false,throttle=!!c.gas) {
    const st=b.stunts
    const hint=this.guide.advance(dt)
    const hide=!hint && !b.air && !st.charge
    if (this.hint.hidden!==hide) this.hint.hidden=hide
    const tip=b.air?'スライドで技':'長押しで高く'
    if (this.hint.textContent!==tip) this.hint.textContent=tip
    this.turnPad.classList.toggle('held',steering || !!c.steer)
    this.jump.classList.toggle('held',!!c.jump)
    const fill=Math.round(st.charge*100)
    if (fill!==this.fill) {
      this.fill=fill
      this.jump.style.setProperty('--fill',fill+'%')
    }
    const result=st.show && st.label?st.label+' ×'+Math.max(1,st.turns+Number(!!st.axis))+
      (st.result?'　'+st.result:'')+(st.result==='成功' && st.chain>1?'　'+st.chain+'連続':''):''
    if (result!==this.lastResult) {
      this.trick.textContent=this.lastResult=result
      this.trick.classList.toggle('clean',st.result==='成功')
    }
    const speed=Math.round(b.speed*3.6)
    if (speed!==this.last) {
      this.speed.textContent=String(speed)
      this.rev.style.transform='scaleX('+Math.min(1,speed/205)+')'
      this.last=speed
    }
    this.gas.classList.toggle('held',throttle)
    this.brake.classList.toggle('held',!!c.brake)
    const turn=Math.round(27*c.steer)
    if (turn!==this.turning) {
      this.turning=turn
      this.steer.style.transform='translateX('+turn+'px)'
    }
    if (this.timer>0 && (this.timer-=dt)<=0) this.toast.style.opacity='0'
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
      const meters=nearest<1000?Math.round(nearest):Math.round(nearest/100)*100
      if (meters!==this.meters) {
        this.meters=meters
        this.point.textContent=meters<1000?meters+' m':(meters/1000).toFixed(1)+' km'
      }
    } else this.bearing.style.display='none'
    const best=speed<2 && !b.air?'最高速 '+Math.round(records.speed)+' km/h　最長ジャンプ '+records.jump.toFixed(1)+' m'+
      (records.combo?'　最高 '+records.combo+'連続':''):''
    if (this.best.textContent!==best) this.best.textContent=best
  }
}
