import { expect, it } from 'vitest'
import { Camera } from '../src/camera'
import { Bike, STEP } from '../src/ride'
import { Mark, Trail } from '../src/trail'
import { Quality } from '../src/render'
import { World, type Ground, ease } from '../src/world'
import { Grid } from '../src/grid'

const scenes:[Ground,number,number,number][]=[
  ['sand',62,-880,0],['salt',136,1510,1400],['dirt',198,0,30],
]

function measure(ground:Ground,kmh:number,x:number,z:number,level:number) {
  const quality=new Quality()
  quality.level=level
  const world=new World('sunset')
  const b=new Bike(world), cam=new Camera(), trail=new Trail()
  const grid=new Grid(1)
  const heightAt=(x:number,z:number)=>grid.anchor(x,z,b.x,b.z)
  b.place(x,z)
  b.ground=ground
  b.speed=b.vz=kmh/3.6
  cam.reset(b,true)
  const a=cam.data
  let area=0, frames=0, visible=0, density=0
  for (let i=0;i<360;i++) {
    b.z+=STEP*b.speed
    b.y=world.height(b.x,b.z)
    trail.step(b,quality.amount)
    cam.update(b,390/760,true,STEP,i*STEP,17,quality.far)
    if (i<240) continue
    grid.update(world,b.x,b.z)
    frames++
    let sides=0
    for (const d of trail.dust) {
      if (!trail.sample(d,false,a) || !trail.dustQuad(d,a,heightAt)) continue
      const p=trail.particle
      const dx=p[0]-a[12],dy=p[1]-a[13],dz=p[2]-a[14]
      const depth=a[8]*dx+a[9]*dy+a[10]*dz
      const u=(a[0]*dx+a[1]*dy+a[2]*dz)/depth/a[3]
      const v=(a[4]*dx+a[5]*dy+a[6]*dz)/depth/a[7]
      // Sum projected billboard area including overlaps and off-screen corners.
      const surface=d.aspect*p[3]**2/(depth*depth*a[3]*a[7])
      area+=surface
      const q=trail.quad
      const centerAlpha=p[4]*ease(0,1,(q[3]+q[15])*.5)
      if (Math.abs(u)>.95 || v<-.99 || v>-.1 || centerAlpha<.1) continue
      sides|=u<0 ? 1 : 2
      density+=surface*centerAlpha
    }
    if (sides===3) visible++
  }
  return {area:area/frames,both:visible/frames,density:density/frames,particles:trail.dustCount}
}

for (const scene of scenes) it('portrait fill budget on '+scene[0],()=>{
  const high=measure(...scene,3), low=measure(...scene,0)
  expect(high.area).toBeLessThan(1.25)
  expect(low.area).toBeLessThan(Math.min(.82,high.area))
  expect(low.particles).toBeLessThan(high.particles)
  for (const result of [high,low]) {
    expect(result.both).toBeGreaterThan(.9)
    expect(result.density).toBeGreaterThan(scene[0]==='sand' ? .16 : .075)
  }
})

it('fades a rotated billboard through a sloped surface and culls it below ground',()=>{
  const trail=new Trail(), d=new Mark(), a=new Float32Array(40)
  a[0]=a[5]=1
  a[16]=-8192; a[17]=8192
  d.aspect=.72; d.angle=.39; d.spin=.47
  trail.particle.set([10,3,5,.6,.5])
  const surface=(x:number,z:number)=>3+(x+8182)*.26-(z-8197)*.19
  expect(trail.dustQuad(d,a,surface)).toBe(true)
  const q=trail.quad
  const gaps=[]
  for (let i=0;i<16;i+=4) {
    const clearance=q[i+1]-surface(q[i]+a[16],q[i+2]+a[17])
    expect(q[i+3]).toBeCloseTo((clearance-.018)/(.045+.6*.38),4)
    gaps.push(q[i+3])
  }
  expect(Math.min(...gaps)).toBeLessThan(0)
  expect(Math.max(...gaps)).toBeGreaterThan(1)
  expect(trail.dustQuad(d,a,()=>4)).toBe(false)
})

it('keeps salt spray lower and lighter than the denser dune plume',()=>{
  const b=new Bike(new World('sunset'))
  b.speed=25
  function emit(surface:Ground) {
    b.ground=surface
    const trail=new Trail()
    trail.step(b,1)
    return trail.dust[0]
  }
  const sand=emit('sand'),salt=emit('salt')
  expect(salt.dy).toBeLessThan(sand.dy*.6)
  expect(salt.aspect).toBeLessThan(sand.aspect)
  expect(salt.tint&255).toBeGreaterThan(225)
  expect(salt.alpha).toBeLessThan(sand.alpha)
})
