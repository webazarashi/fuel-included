import { it, expect } from 'vitest'
import { Bike, STEP } from '../src/ride'
import { World } from '../src/world'

for (const amplitude of [0,.18,-.18]) {
  it('38 s full throttle, steering amplitude '+amplitude,()=>{
    const b=new Bike(new World('sunset'))
    let airborne=0, hops=0, jumps=0, longest=0, slow=0, distance=0, peak=0, airtime=0
    for (let n=0;n<38/STEP;n++) {
      b.step({gas:1,steer:amplitude*Math.sin(n*STEP*.85),brake:0})
      if (b.air) { airborne++; airtime++ }
      else if (airtime) {
        if (airtime*STEP<.18) hops++
        else jumps++
        airtime=0
      }
      if (n>3/STEP && b.speed<3) slow++
      longest=Math.max(longest,b.landed)
      peak=Math.max(peak,b.speed)
      distance+=b.speed*STEP
    }
    const ratio=1-airborne*STEP/38
    console.log({amplitude,airSeconds:airborne*STEP,ratio,hops,jumps,longest,slow:slow*STEP,distance,peak})
    expect(b.contactRatio).toBeCloseTo(ratio,8)
    expect(ratio).toBeGreaterThan(.8)
    expect(longest).toBeGreaterThan(10)
    expect(hops).toBeLessThan(5)
    expect(slow*STEP).toBeLessThan(1)
    expect(distance).toBeGreaterThan(1100)
  })
}
