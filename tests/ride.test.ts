import { expect, it, vi } from 'vitest'
import { Bike, FixedClock, neutral, STEP } from '../src/ride'
import { World } from '../src/world'
import { Input } from '../src/input'
import { Records } from '../src/records'
import { Camera } from '../src/camera'

const world=new World('sunset')
const gas={steer:0,gas:1,brake:0}

it('runs the same trajectory at 24, 30, 60 and 144 fps',()=>{
  function run(fps:number) {
    const b=new Bike(world), clock=new FixedClock()
    let n=0
    const tick=()=> {
      b.step({gas:1,steer:.46*Math.sin(n*.016),brake:Number(n>1270)})
      n++
    }
    for (let frame=0;frame<12*fps;frame++) clock.advance(1/fps,tick)
    expect(n).toBe(1440)
    return [b.x,b.y,b.z,b.vx,b.vy,b.vz,b.pitch,b.yaw,b.suspension]
  }
  for (const hz of [24,30,144]) expect(run(hz)).toEqual(run(60))
})

it('takes off on the opening straight, compresses the suspension and slides in a turn',()=>{
  const b=new Bike(world)
  let jump=0, compression=0
  for (let i=0;i<6/STEP;i++) {
    b.step(gas)
    jump=Math.max(jump,b.landed)
    compression=Math.min(compression,b.suspension)
  }
  expect(b.speed).toBeGreaterThan(29)
  expect(jump).toBeGreaterThan(5)
  expect(compression).toBeLessThan(-.07)
  for (let i=0;i<70;i++) b.step({steer:1,brake:1,gas:0})
  expect(b.slide).toBeGreaterThan(.3)
  expect(b.lean).toBeGreaterThan(.2)
})

it('lands from high speed on steep terrain without tunnelling or diverging',()=>{
  const b=new Bike(world), camera=new Camera()
  const c=neutral()
  let contacts=0
  for (let j=0;j<28;j++) {
    b.place(-154+j*4,135+j*3.5,j*.57)
    b.y+=33
    b.air=.5; b.vy=-42; b.vz=67; b.speed=67
    for (let i=0;i<720;i++) {
      c.gas=Number(i%130<96)
      c.brake=Number(i%233>198)
      c.steer=Math.sin(i*.026)
      b.step(c)
      if (b.landed) contacts++
      if (i%20===0) {
        camera.update(b,.46,true,1/60,i*STEP,17,2100)
        expect(camera.data.every(Number.isFinite)).toBe(true)
      }
      if (!Number.isFinite(b.x+b.y+b.z+b.pitch+b.vy+b.speed+b.lean+b.suspension) ||
          b.speed>72 || Math.abs(b.pitch)>1.01 || Math.abs(b.suspension)>.191)
        throw Error('unstable at '+j+'/'+i)
      const dx=.77*Math.sin(b.yaw), dz=.77*Math.cos(b.yaw)
      const ground=(world.height(b.x-dx,b.z-dz)+world.height(b.x+dx,b.z+dz))*.5
      if (b.y < ground-1e-6) throw Error('under terrain')
    }
  }
  expect(contacts).toBeGreaterThanOrEqual(28)
})

it('releases each finger independently and clears keys, launch and touches on interruption',()=>{
  const input=new Input()
  input.start()
  input.down(8,'gas',214)
  input.move(8,168,46)
  expect(input.read(STEP)).toEqual({gas:1,steer:-1,brake:0})
  input.down(9,'steer',65)
  input.move(9,155,50)
  expect(input.read(STEP).steer).toBe(1)
  input.up(9)
  input.up(9)
  expect(input.read(STEP).steer).toBe(-1)
  input.pressed.add('KeyW')
  input.down(18,'brake',135)
  expect(input.read(STEP).brake).toBe(1)
  input.reset()
  input.move(8,295,50)
  expect(input.read(STEP)).toEqual(neutral())
  input.down(9,'gas',50)
  input.up(9)
  expect(input.read(STEP)).toEqual(neutral())
})

it('keeps personal bests and discovers landmarks with no localStorage',()=>{
  vi.stubGlobal('localStorage',undefined)
  const b=new Bike(world), records=new Records('test')
  const news:string[]=[]
  const notify=(msg:string)=>news.push(msg)
  for (let i=0;i<7/STEP;i++) { b.step(gas); records.update(b,notify) }
  records.save()
  vi.unstubAllGlobals()
  expect(news.some(n=>n.includes('紅の石門'))).toBe(true)
  expect(records.speed).toBeGreaterThan(100)
  expect(records.jump).toBeGreaterThan(5)
})
