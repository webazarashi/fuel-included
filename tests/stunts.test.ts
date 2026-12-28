import { afterEach, expect, it, vi } from 'vitest'
import { Bike, FixedClock, STEP } from '../src/ride'
import { World } from '../src/world'
import { Records } from '../src/records'
import { Camera } from '../src/camera'
import { Trail } from '../src/trail'
import { Input } from '../src/input'

class Plain extends World {
  override height(){return 0}
}
const flat=new Plain('flat')
const gas={gas:1,steer:0,brake:0}
function moving() {
  const b=new Bike(flat)
  b.speed=b.vz=20
  return b
}
afterEach(()=>vi.unstubAllGlobals())

it('taps, charges and fires once even when the thumb stays on the pad',()=>{
  function hop(ticks:number) {
    const b=moving()
    let peak=0, launches=0
    for(let i=0;i<480;i++) {
      const air=b.air
      b.step({...gas,jump:Number(i<ticks)})
      if (!air && b.air) launches++
      peak=Math.max(peak,b.clearance)
    }
    expect(launches).toBe(1)
    expect(b.stunts.charge).toBe(0)
    return peak
  }
  const tap=hop(1), half=hop(32), full=hop(460)
  expect(tap).toBeGreaterThan(2)
  expect(half).toBeGreaterThan(tap+1)
  expect(full).toBeGreaterThan(half+2)
})

it('accepts buffered input before landing, coyote time after a ledge and no double jump',()=>{
  const b=moving()
  b.air=.8; b.y=.4; b.vy=-6
  b.step({...gas,tap:true})
  expect(b.vy).toBeLessThan(0)
  for(let i=0;i<12;i++) b.step(gas)
  expect(b.vy).toBeGreaterThan(8)
  const v=b.vy
  b.step({...gas,tap:true})
  expect(b.vy).toBeLessThan(v)
  const ledge=moving()
  ledge.air=.1; ledge.y=1; ledge.vy=-2
  ledge.step({...gas,tap:true})
  expect(ledge.vy).toBeGreaterThan(10)
  const late=moving()
  late.air=.2; late.y=5; late.vy=-1
  late.step({...gas,tap:true})
  expect(late.vy).toBeLessThan(-1)
  const ramp=moving()
  ramp.vy=7
  ramp.step({...gas,tap:true})
  expect(ramp.vy).toBeGreaterThan(ledge.vy+4)
})

for (const [flip,roll,label] of [[1,0,'前転'],[-1,0,'後転'],[0,1,'右ひねり'],[0,-1,'左ひねり']] as const) {
  it('rotates the bike independently of the camera and boosts a clean '+label,()=>{
    const b=moving(), plain=moving(), cam=new Camera(), follow=new Camera()
    const trail=new Trail()
    let active=false
    for(let i=0;i<120;i++) {
      b.step({...gas,tap:i===0,flip:i===12?flip:0,roll:i===12?roll:0})
      plain.step({...gas,tap:i===0})
      const st=b.stunts
      trail.step(b,1)
      if (b.landed) break
      if (st.axis) {
        active=true
        expect(st.label).toBe(label)
        expect(st.axis).toBe(flip||roll*2)
        expect(Math.hypot(...st.rotation)).toBeCloseTo(1,6)
        cam.update(b,.52,true,STEP,i*STEP,16,2600)
        follow.update(plain,.52,true,STEP,i*STEP,16,2600)
        expect(cam.data).toEqual(follow.data)
      }
    }
    expect(active).toBe(true)
    expect(b.stunts.turns).toBe(1)
    expect(b.stunts.result).toBe('成功')
    expect(b.speed).toBeGreaterThan(plain.speed+4)
    expect(trail.dustCount).toBeGreaterThan(10)
    expect([...b.stunts.rotation]).toEqual([0,0,0,1])
  })
}

it('only crashes on a large angular error and recovers without steering or respawning',()=>{
  for(const delay of [43,60]) {
    const b=moving()
    for(let i=0;i<110;i++) b.step({...gas,tap:i===0,flip:Number(i===delay)})
    expect(b.stunts.result).toBe(delay===43?'ふらつき':'転倒')
    expect(b.stunts.crash>0).toBe(delay===60)
    const z=b.z
    for(let i=0;i<90;i++) b.step(gas)
    expect(b.z).toBeGreaterThan(z)
    expect(b.yaw).toBe(0)
    expect(b.stunts.crash+b.stunts.wobble).toBe(0)
  }
})

it('persists a mixed combo and simulates identical jumps at 24, 30, 60 and 120 Hz',()=>{
  const storage=new Map()
  vi.stubGlobal('localStorage',{setItem:(k:string,v:string)=>storage.set(k,v),getItem:(k:string)=>storage.get(k)})
  function run(hz:number) {
    const b=moving(), clock=new FixedClock(), scores=new Records('fps'+hz)
    let i=0
    const step=()=>{
      b.step({...gas,jump:Number(i<66),roll:Number(i===75),flip:Number(i===150)})
      scores.update(b,()=>{})
      i++
    }
    for(let n=0;n<3*hz;n++) clock.advance(1/hz,step)
    scores.save()
    expect(new Records('fps'+hz).combo).toBe(2)
    return [b.z,b.speed,b.stunts.turns,b.stunts.chain,b.stunts.label,b.stunts.result]
  }
  const ref=run(60)
  expect(ref.slice(2)).toEqual([2,2,'前転','成功'])
  for (const fps of [24,30,120]) expect(run(fps)).toEqual(ref)
})

it('turns a sub-frame tap into one launch and supports swipes on either thumb',()=>{
  const input=new Input()
  input.down(7,'jump',268,520)
  input.up(7)
  expect(input.read(STEP).tap).toBe(true)
  expect(input.read(STEP).tap).toBeFalsy()
  input.down(1,'gas',310,560)
  input.down(2,'steer',75,580)
  input.airborne(true)
  input.move(1,310,60,618)
  expect(input.read(STEP)).toMatchObject({flip:-1,gas:1,brake:0})
  input.up(1)
  input.move(2,25,60,580)
  expect(input.read(STEP)).toMatchObject({roll:-1,steer:0})
  input.airborne(false)
  expect(input.read(STEP).steer).toBe(0)
})
