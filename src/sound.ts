import { type Bike } from './ride'
import { clamp, materials } from './world'

class Engine {
  readonly ctx = new AudioContext()
  private breaks=0
  private crack=0
  private readonly motor = this.ctx.createOscillator()
  private readonly throttle = this.ctx.createGain()
  private readonly wind = this.ctx.createGain()
  private readonly tires = this.ctx.createGain()
  private readonly tone = this.ctx.createBiquadFilter()
  private readonly gravel = this.ctx.createBiquadFilter()
  private readonly air = this.ctx.createBiquadFilter()

  constructor() {
    const c=this.ctx, output=c.createDynamicsCompressor()
    output.connect(c.destination)
    const real=new Float32Array(14), imag=new Float32Array([0,.7,.98,.38,.35,.23,.42,.16,.15,.08,.11,.08,.04,.05])
    this.motor.setPeriodicWave(c.createPeriodicWave(real,imag))
    this.tone.type='lowpass'
    this.motor.connect(this.tone).connect(this.throttle).connect(output)
    this.throttle.gain.value=0
    this.motor.start()
    const buf=c.createBuffer(1,c.sampleRate*2,c.sampleRate)
    const data=buf.getChannelData(0)
    for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1
    const hiss=c.createBufferSource()
    hiss.buffer=buf
    hiss.loop=true
    this.air.type='lowpass'
    this.gravel.type='bandpass'
    this.gravel.Q.value=.85
    this.wind.gain.value=this.tires.gain.value=0
    hiss.connect(this.air).connect(this.wind).connect(output)
    hiss.connect(this.gravel).connect(this.tires).connect(output)
    hiss.start()
  }

  update(b:Bike,gas:number) {
    const t=this.ctx.currentTime, speed=clamp(b.speed/58), mat=materials[b.ground]
    if (this.breaks<b.contacts.breaks) this.crack=t+.105
    this.breaks=b.contacts.breaks
    const cut=Math.max(0,this.crack-t)
    const lift=b.stunts.manual?clamp(1-b.air*5):0
    const spin=b.stunts.tuck*(.7+.3*Math.cos(b.stunts.angle*2))
    const gear=Math.min(4,Math.floor(b.speed/11))
    const rpm=24+speed*62+gas*14+(b.speed-gear*11)*3.25+(b.air>0?gas*25:0)
    this.motor.frequency.setTargetAtTime(rpm+44*lift+26*b.stunts.boost+1.1*Math.sin(t*25),t,.072)
    this.tone.frequency.setTargetAtTime(285+speed*490+gas*330,t,.08)
    this.throttle.gain.setTargetAtTime(.113+gas*.072+speed*.042,t,.065)
    this.air.frequency.setTargetAtTime(430+speed*1320+spin*1980+lift*1510,t,.19)
    this.wind.gain.setTargetAtTime(speed*speed*.44+spin*.32+lift*.36,t,.055)
    this.gravel.frequency.setTargetAtTime(140+cut*17000+mat.rumble*690+Math.abs(b.slide)*810,t,.06)
    this.tires.gain.setTargetAtTime(b.air ? 0 : speed*mat.rumble*.29+Math.abs(b.slide)*.15+b.impact*.55+cut*3+b.stunts.boost*.27,t,.032)
  }
}

export class Sound {
  muted=false
  private engine?: Engine
  resume(gesture=false) {
    if (this.muted || document.hidden) return
    try {
      if (gesture) this.engine ??= new Engine()
      const ctx=this.engine?.ctx
      if (ctx && ctx.state!=='running') void ctx.resume().catch(()=>{})
    } catch { this.muted=true }
  }
  pause() {
    const ctx=this.engine?.ctx
    if (ctx) void ctx.suspend().catch(()=>{})
  }
  update(b:Bike,gas:number) {
    if (!this.muted && this.engine?.ctx.state==='running') this.engine.update(b,gas)
  }
}
