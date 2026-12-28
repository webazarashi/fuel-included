import { afterEach, expect, it, vi } from 'vitest'
import { bindReleaseEvents, Input } from '../src/input'
import { Bike, neutral, STEP } from '../src/ride'
import { World } from '../src/world'
import { Camera } from '../src/camera'
import { Quality } from '../src/render'
import { Records } from '../src/records'
import { ControlGuide } from '../src/hud'

afterEach(()=>vi.unstubAllGlobals())

it('keeps launch hints for a late first touch without restarting on subsequent input',()=>{
  for (const wait of [3.8,6]) {
    const guide=new ControlGuide()
    expect(guide.advance(wait)).toBe(wait<4)
    guide.firstControl()
    expect(guide.advance(2)).toBe(true)
    guide.firstControl()
    expect(guide.advance(.3)).toBe(false)
  }
  const early=new ControlGuide()
  early.firstControl()
  expect(early.advance(3.9)).toBe(true)
  expect(early.advance(.2)).toBe(false)
})

it('handles cancellation, lost capture, focus loss and both orientation events',()=>{
  const target=new EventTarget() as Window
  const orientation=new EventTarget() as ScreenOrientation
  const controls=new Input()
  bindReleaseEvents(target,orientation,controls,()=>controls.reset())
  for (const type of ['pointercancel','lostpointercapture']) {
    controls.start()
    controls.down(2,'gas',216)
    controls.down(3,'steer',116)
    controls.move(3,67,45)
    target.dispatchEvent(Object.assign(new Event(type),{pointerId:2}))
    expect(controls.read(STEP)).toEqual({gas:0,steer:-1,brake:0})
    target.dispatchEvent(Object.assign(new Event('pointerup'),{pointerId:3}))
    expect(controls.read(STEP)).toEqual(neutral())
  }
  for (const type of ['orientationchange','blur','change']) {
    controls.start()
    controls.pressed.add('KeyD')
    controls.down(6,'brake',88)
    ;(type==='change'?orientation:target).dispatchEvent(new Event(type))
    expect(controls.read(STEP)).toEqual(neutral())
  }
  controls.pressed.add('KeyW')
  target.dispatchEvent(Object.assign(new Event('keyup'),{code:'KeyW'}))
  expect(controls.read(STEP)).toEqual(neutral())
})

it('fades detail down at low frame rates, and restores it only after sustained headroom',()=>{
  const quality=new Quality()
  function run(fps:number,sec:number) {
    for (let i=0;i<fps*sec;i++) quality.update(1/fps)
  }
  run(20,4)
  expect(quality.level).toBe(0)
  expect(quality.far).toBeLessThan(1540)
  expect(quality.amount).toBeLessThan(.5)
  run(60,2)
  expect(quality.level).toBe(0)
  run(60,16)
  expect(quality.level).toBe(3)
  expect(quality.far).toBeGreaterThan(3600)
  expect(quality.amount).toBe(1)
})

it('retains relative projection across origin shifts and at the far end of the desert',()=>{
  const world=new World('far'), b=new Bike(world), camera=new Camera()
  for (const x of [-8176.48,-64.001,-63.999,-.001,.001,63.999,64.001,9123.4]) {
    b.place(x,0)
    camera.reset(b,true)
    camera.update(b,390/844,true,0,0,17,3020)
    const a=camera.data
    expect(a.every(Number.isFinite)).toBe(true)
    expect(a[18]+a[16]).toBeCloseTo(x,5)
    expect(a[18]-a[12]).toBeCloseTo(0,5)
    expect(a[19]-a[14]).toBeCloseTo(5.38,5)
  }
})

it('stores bests and discoveries separately per world and survives a full store',()=>{
  const storage=new Map<string,string>()
  vi.stubGlobal('localStorage',{getItem:(k:string)=>storage.get(k),setItem:(k:string,v:string)=>storage.set(k,v)})
  const b=new Bike(new World('a')), best=new Records('a')
  b.place(0,180)
  b.speed=30
  b.landed=15
  best.update(b,()=>{})
  best.save()
  const copy=new Records('a')
  expect(copy.speed).toBe(108)
  expect(copy.jump).toBe(15)
  expect(copy.found).toBe(1)
  expect(new Records('b').found).toBe(0)
  vi.stubGlobal('localStorage',{getItem(){ throw Error('blocked') },setItem(){ throw Error('quota') }})
  const fallback=new Records('a')
  fallback.update(b,()=>{})
  expect(()=>fallback.save()).not.toThrow()
  expect(fallback.jump).toBe(15)
})

it('treats a stable 30 Hz as healthy and bounds DPR 3 even on tall screens',()=>{
  const q=new Quality()
  for(let i=0;i<900;i++) q.update(1/30,3)
  expect(q.level).toBe(2)
  for(let i=0;i<240;i++) q.update(1/30,18)
  expect(q.level).toBe(0)
  for (const [w,h] of [[360,640],[390,760],[430,932]]) {
    q.level=3
    const ratio=q.ratio(w,h,3)
    expect(Math.round(ratio*w)*Math.round(ratio*h)).toBeLessThan(1040000)
  }
})
