import { expect, it } from 'vitest'
import { Bike } from '../src/ride'
import { World, roadX } from '../src/world'
import { populate, type Kind } from '../src/scenery'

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

it('passes every prop and structure with exactly the same trajectory as empty terrain',()=>{
  const samples=new Map<string,number[]>([['pole',[roadX(11)-7.3,11]],['arch',[24,180]],
    ['wind',[268,395]],['spire',[1535,1400]],['tower',[-1030,407]]])
  populate(world,54,15,(kind,x,_y,z,size)=>{
    if (!['yucca','rock','cactus'].includes(kind) || Math.hypot(x-54,z-15)>55) return
    const key=kind==='rock' && size<1.08?'stone':kind
    if (!samples.has(key)) samples.set(key,[x,z])
  })
  expect(samples.size).toBe(9)
  for (const [name,[x,z]] of samples) {
    for(const speed of [12,65]) {
      const ride=new Bike(world), control=new Bike(world)
      control.contacts.move=()=>false
      for(const b of [ride,control]) {
        b.place(x,z-3)
        b.vz=b.speed=speed
      }
      for(let i=0;i<130;i++) {
        ride.step(gas); control.step(gas)
        if (ride.speed!==control.speed || ride.yaw!==control.yaw || ride.x!==control.x ||
          ride.z!==control.z || ride.impact!==control.impact || ride.stunts.crash)
          throw Error(name+' interfered with the bike at tick '+i)
      }
      expect(ride.z).toBeGreaterThan(z)
      if (name==='rock' || name==='cactus') expect(ride.contacts.breaks).toBeGreaterThan(0)
      if (name==='stone' || name==='yucca') expect(ride.contacts.kicks).toBeGreaterThan(0)
    }
  }
})

it('leaves props alone when flying above them',()=>{
  const bike=new Bike(world)
  bike.place(54,15)
  bike.y+=80; bike.air=.1; bike.speed=bike.vz=50
  for(let i=0;i<100;i++) bike.step(gas)
  expect(bike.contacts.kicks).toBe(0)
})

it('reuses overlapping placements and regenerates identical scenery after cache eviction',()=>{
  class Counting extends World {
    calls=0
    override vertex(...args:Parameters<World['vertex']>){ this.calls++; return super.vertex(...args) }
  }
  const counted=new Counting('sunset')
  function visit(x:number,z:number) {
    const result:string[]=[]
    populate(counted,x,z,(...args)=>result.push(args.join('/')))
    return result
  }
  const start=visit(0,0)
  const first=counted.calls
  visit(0,21)
  expect(counted.calls-first).toBeLessThan(first*.4)
  visit(8200,-7900)
  expect(visit(0,0)).toEqual(start)
})
