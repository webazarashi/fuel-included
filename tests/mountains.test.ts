import { expect, it } from 'vitest'
import { Camera } from '../src/camera'
import { Bike, STEP } from '../src/ride'
import { World } from '../src/world'

const world=new World('sunset')
const gas={gas:1,brake:0,steer:0}
const routes:[string,number,number,number,number,number][]=[
  // x, approach z, minimum summit altitude, minimum airtime, minimum turns
  ['western butte',-151,80,94,5,6],
  ['rock outcrop',-77,140,25,1.8,2],
  ['eastern butte',365,32,74,3.5,5],
  ['northern mesa',105,370,110,5,6],
  ['southern mesa',-312,-350,117,6,7],
  ['dunes',-880,0,-2,1,1],
  ['high plateau',1200,4130,165,7,9],
  ['rolling plateau',3000,1000,123,5,7],
]
for(const [name,x,z,top,seconds,turns] of routes) {
  it('climbs, clears and lands on '+name+' from rest with throttle alone',()=>{
    for (const tricks of [false,true]) {
      const b=new Bike(world), cam=new Camera()
      b.place(x,z); cam.reset(b,true)
      let highest=b.y, duration=0, clearance=Infinity, descending=0, visible=0
      for(let i=0;i<36/STEP;i++) {
        b.step(tricks && b.air>.1?{...gas,flip:1}:gas)
        if (!b.air) highest=Math.max(highest,b.y)
        if (b.x!==x || b.yaw!==0 || b.vz<=0) throw Error('unexpected steering or rollback')
        if (i%4===0) {
          cam.update(b,360/640,true,4*STEP,i*STEP,17,3200)
          const a=cam.data
          clearance=Math.min(clearance,a[13]-world.height(a[12]+a[16],a[14]+a[17]))
          if (b.air && b.vy<0) {
            const z=b.z+b.vz*Math.max(.25,b.clearance/24)
            const dy=world.height(x,z)-a[13], dz=z-a[17]-a[14]
            const v=.5-.5*(a[5]*dy+a[6]*dz)/(a[9]*dy+a[10]*dz)/a[7]
            descending++
            if (v>.05 && v<.92) visible++
          }
          if (!a.every(Number.isFinite)) throw Error('camera is not finite')
        }
        if (highest>=top) duration=Math.max(duration,b.air)
        if (duration>seconds && b.landed) break
      }
      expect(highest).toBeGreaterThan(top)
      expect(clearance).toBeGreaterThan(.6)
      expect(duration).toBeGreaterThan(seconds)
      expect(visible/descending).toBeGreaterThan(.85)
      expect(b.landed).toBeGreaterThan(25)
      expect(b.stunts.crash).toBe(0)
      if (tricks) {
        expect(b.stunts.turns).toBeGreaterThanOrEqual(turns)
        expect(b.stunts.result).toBe('成功')
      }
    }
  })
}

it('starts on a near-vertical face and never steers itself toward lower ground',()=>{
  class Cliff extends World {
    override height(x:number,z:number) { return x*.5+Math.max(0,Math.min(12,z))*8 }
  }
  const b=new Bike(new Cliff('wall')),cam=new Camera()
  b.place(0,1); cam.reset(b,true)
  for(let i=0;i<3/STEP;i++) {
    b.step(gas)
    cam.update(b,.46,true,STEP,i*STEP,16,2000)
    const a=cam.data
    expect(a[13]-b.world.height(a[12]+a[16],a[14]+a[17])).toBeGreaterThan(.6)
    expect(b.yaw).toBe(0)
  }
  expect(b.z).toBeGreaterThan(12)
  expect(b.y).toBeGreaterThanOrEqual(96)
})
