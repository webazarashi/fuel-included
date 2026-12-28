import { expect, it } from 'vitest'
import { Bike, STEP } from '../src/ride'
import { World, roadX } from '../src/world'
import { populate, type Kind } from '../src/scenery'
import { Camera } from '../src/camera'

const world=new World('sunset')
const gas={gas:1,steer:0,brake:0}

it('uses the same local placements as the render batches',()=>{
  const all=new Set<string>(), local=new Set<string>()
  for (const [x,z] of [[10,6],[120,220],[-8050,8099]]) {
    const collect=(target:Set<string>)=>(kind:Kind,px:number,_y:number,pz:number,size:number)=>{
      if (kind!=='wires' && Math.hypot(px-x,pz-z)<14) target.add([kind,px,pz,size].join('/'))
    }
    populate(world,x,z,collect(all))
    populate(world,x,z,collect(local),true)
  }
  expect(local.size).toBeGreaterThan(40)
  expect(local).toEqual(all)
})

it('deflects off an actual pole, then accelerates away, and can jump over it',()=>{
  const b=new Bike(world), x=roadX(11)-7.3
  b.place(x,7)
  b.vz=b.speed=36
  for(let i=0;i<18;i++) b.step(gas)
  expect(b.contacts.last).toBe('pole')
  expect(b.contacts.hits).toBe(1)
  expect(Math.abs(b.yaw)).toBeGreaterThan(.25)
  for (let i=0;i<160;i++) b.step(gas)
  expect(Math.hypot(b.x-x,b.z-11)).toBeGreaterThan(6)
  b.place(x,7)
  b.y+=12; b.air=.3; b.vz=b.speed=43
  for (let i=0;i<20;i++) b.step(gas)
  expect(b.contacts.hits).toBe(0)
})

it('responds to rocks, cacti and loose debris at their generated positions',()=>{
  const tested=new Set<string>()
  populate(world,54,15,(kind,x,_y,z,size)=>{
    if (kind!=='cactus' && kind!=='rock' && kind!=='yucca') return
    const small=kind==='yucca'||size<1.08
    const key=small?'loose '+kind:kind
    if (tested.has(key) || Math.abs(x-54)>95 || Math.abs(z-15)>55) return
    const b=new Bike(world)
    b.place(x,z-.8)
    b.vz=b.speed=18
    b.contacts.move(b)
    if (small && b.kicked && b.contacts.lift(x,z)>0) tested.add(key)
    if (!small && b.contacts.last===kind && b.contacts.hits>0) tested.add(key)
  })
  expect([...tested].sort()).toEqual(['cactus','loose rock','loose yucca','rock'])
})

it('turns away from a head-on cliff and keeps the chase camera clear',()=>{
  class Cliff extends World {
    override height(_x:number,z:number) { return Math.max(0,z-28)*2.5 }
  }
  const b=new Bike(new Cliff('cliff')), cam=new Camera()
  cam.reset(b,true)
  let maxPitch=0, clearance=Infinity
  for (let i=0;i<5/STEP;i++) {
    b.step(gas)
    cam.update(b,.46,true,STEP,i*STEP,16,2000)
    const a=cam.data
    clearance=Math.min(clearance,a[13]-b.world.height(a[12]+a[16],a[14]+a[17]))
    maxPitch=Math.max(maxPitch,Math.abs(a[9]))
  }
  expect(clearance).toBeGreaterThan(.6)
  expect(maxPitch).toBeLessThan(.81)
  expect(Math.abs(b.yaw)).toBeGreaterThan(.8)
  expect(b.speed).toBeGreaterThan(6)
})
