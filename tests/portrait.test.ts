import { it, expect } from 'vitest'
import { World, type Ground } from '../src/world'
import { Bike, STEP } from '../src/ride'
import { Camera } from '../src/camera'
import { Input } from '../src/input'
import { Trail } from '../src/trail'

function project(a:Float32Array,x:number,y:number,z:number) {
  const dx=x-a[12],dy=y-a[13],dz=z-a[14]
  const depth=a[8]*dx+a[9]*dy+a[10]*dz
  return [ .5+.5*(a[0]*dx+a[1]*dy+a[2]*dz)/depth/a[3],
    .5-.5*(a[4]*dx+a[5]*dy+a[6]*dz)/depth/a[7] ]
}

const cases:[Ground,number,number,number][]=[
  ['sand',62,-880,0],['salt',105,1510,1400],['dirt',154,0,35]
]
for (const [ground,speed,x,z] of cases) {
  it('keeps a continuous plume in the lower view at '+speed+' km/h on '+ground,()=>{
    const b=new Bike(new World('sunset')), camera=new Camera(), trail=new Trail()
    b.place(x,z)
    b.ground=ground
    b.speed=b.vz=speed/3.6
    camera.reset(b,true)
    const a=camera.data
    let visibleFrames=0, frames=0
    for (let i=0;i<3/STEP;i++) {
      b.z+=STEP*b.speed
      b.y=b.world.height(x,b.z)
      trail.step(b,.79)
      camera.update(b,390/844,true,STEP,i*STEP,17,3000)
      if (i<240) continue
      frames++
      let left=0, right=0
      for (const m of trail.dust) {
        if (!trail.sample(m,false,a)) continue
        const p=trail.particle
        const [u,v]=project(a,p[0],p[1],p[2])
        if (p[4]<.11 || u<0 || u>1 || v<.55 || v>1) continue
        if (u<.46) left++
        if (u>.54) right++
      }
      if (left && right) visibleFrames++
    }
    expect(visibleFrames/frames).toBeGreaterThan(.84)
    expect(trail.dustCount).toBeGreaterThan(45)
    expect(trail.dust.some(m=>m.age>1.4 && m.age<m.life)).toBe(true)
    expect(trail.tip.z).toBeCloseTo(b.z-.77)
    expect(trail.dustCount).toBe(trail.dust.filter(m=>m.age<m.life).length)
    trail.clear()
    expect(trail.dustCount).toBe(0)
  })
}

it('widens a sliding track, breaks in the air and starts a new one with a landing burst',()=>{
  const b=new Bike(new World('drift')), trail=new Trail()
  b.speed=b.vz=21
  trail.step(b,1)
  const width=trail.tip.width, alpha=trail.tip.alpha
  b.z+=.17; b.slide=.89
  trail.step(b,1)
  expect(trail.tip.z).toBeCloseTo(-.6)
  expect(trail.tip.width).toBeGreaterThan(width)
  expect(trail.tip.alpha).toBeGreaterThan(alpha)
  b.air=.4
  const before=trail.rear
  trail.step(b,1)
  expect(trail.section).toBe(false)
  expect(trail.rear).toBe(before)
  b.air=0; b.impact=1; b.z+=9
  const dust=trail.dustCount
  trail.step(b,1)
  expect(trail.tracks[before].start).toBe(true)
  expect(trail.dustCount-dust).toBeGreaterThan(5)
})

it('shows the rider, takeoff and landing zones on tall and shortened portrait screens',()=>{
  const b=new Bike(new World('sunset'))
  for (const [w,h] of [[360,640],[390,844],[430,932],[390,521]]) {
    for (const speed of [0,24,48]) {
      const camera=new Camera()
      camera.reset(b,true)
      b.speed=speed
      for (let i=0;i<120;i++) camera.update(b,w/h,true,1/60,0,17,2500)
      const a=camera.data
      const head=project(a,0,b.y+1.96,0)[1]
      const tire=project(a,0,b.y,-.77)[1]
      expect(head).toBeGreaterThan(.43)
      expect(tire).toBeLessThan(.91)
      expect(tire-head).toBeGreaterThan(.14)
      expect(project(a,0,b.world.height(0,28),28)[1]).toBeLessThan(head)
    }
  }
})

it('responds to short thumb travel and switches between gas and brake with one finger',()=>{
  const input=new Input()
  input.down(1,'gas',280,620)
  let last=0
  for (const distance of [4,12,28,50]) {
    input.move(1,280+distance,62,632)
    const v=input.read(STEP)
    expect(v.steer).toBeGreaterThan(last)
    expect(v.steer).toBeLessThan(1)
    last=v.steer
  }
  input.move(1,280,62,680)
  expect(input.read(STEP)).toEqual({brake:1,gas:0,steer:0})
  input.move(1,280,62,632)
  expect(input.read(STEP)).toEqual({brake:0,gas:1,steer:0})
})

it('reduces roll, FOV expansion, wind and landing motion with reduced motion enabled',()=>{
  const b=new Bike(new World('sunset'))
  const normal=new Camera(), gentle=new Camera()
  normal.reset(b,true)
  gentle.reset(b,true)
  gentle.reduced=true
  b.speed=56; b.lean=.56
  for (let i=0;i<180;i++) {
    normal.update(b,.46,true,1/60,i/60,16,2600)
    gentle.update(b,.46,true,1/60,i/60,16,2600)
  }
  const a=normal.data, g=gentle.data
  expect(Math.abs(g[1])).toBeLessThan(Math.abs(a[1])*.3)
  expect(g[7]).toBeLessThan(a[7])
  expect(g[31]).toBeLessThan(.49)
  const base=a[13]
  b.impact=1
  normal.update(b,.46,true,1/60,3,16,2600)
  gentle.update(b,.46,true,1/60,3,16,2600)
  expect(base-g[13]).toBeLessThan((base-a[13])*.3)
})
