import { expect, it } from 'vitest'
import { ANCHOR_LIMIT, Grid, indices, RADIUS, SIDE, STRIDE } from '../src/grid'
import { World, roadX, riverZ } from '../src/world'
import { landVert } from '../src/shaders'

const world = new World('dawn')

it('reproduces the seed and keeps different seeds distinct',()=>{
  const copy=new World('dawn'), other=new World('dusk')
  const samples=(w:World)=>Array.from({length:90},(_,i)=>w.height(i*241.18-8200,i*137.6-4500))
  expect(samples(world)).toEqual(samples(copy))
  expect(samples(world)).not.toEqual(samples(other))
})

it('places salt, dunes, alluvium and broken highway under the correct wheels',()=>{
  expect(world.ground(1510,1400)).toBe('salt')
  expect(world.ground(-880,0)).toBe('sand')
  expect(world.ground(-420,riverZ(-420))).toBe('gravel')
  expect(world.ground(roadX(435),435)).toBe('asphalt')
  expect(world.ground(0,0)).toBe('dirt')
})

it('reuses identical boundary vertices when tiles move in both directions',()=>{
  const left=new Grid(1), right=new Grid(1)
  for (const x of [-8100,-64,0,62,8064]) {
    left.update(world,x-32,910)
    right.update(world,x+32,910)
    for (let j=0;j<SIDE;j++) {
      expect(left.data[(j*SIDE+SIDE-1)*STRIDE]).toBe(right.data[j*SIDE*STRIDE])
      expect(world.height(x-1e-7,910+j/2)).toBeCloseTo(world.height(x+1e-7,910+j/2),4)
    }
  }
  for (const x of [65,69,71,59,-9,8000]) {
    left.update(world,x,-x)
    const ref=new Grid(1)
    ref.update(world,x,-x)
    expect(left.data.every((h,k)=>h===ref.data[k])).toBe(true)
  }
})

it('matches physics with barycentric interpolation of the actual GPU vertex/index buffers',()=>{
  const grid=new Grid(1), ib=indices()
  expect(landVert).toContain('mix(terrain.x,slope.z,morph)')
  for (let k=0;k<9;k++) {
    grid.update(world,2073.22*k-8250,1643.878*k-7911)
    let samples=0
    for (let q=0;q<ib.length;q+=3) {
      const a=ib[q], b=ib[q+1], c=ib[q+2]
      const ax=a%SIDE-RADIUS, az=Math.floor(a/SIDE)-RADIUS
      if (Math.abs(ax)>12 || Math.abs(az)>12) continue
      const bx=b%SIDE-RADIUS, bz=Math.floor(b/SIDE)-RADIUS
      const cx=c%SIDE-RADIUS, cz=Math.floor(c/SIDE)-RADIUS
      const wa=.177+(q%13)*.013, wb=.327, wc=1-wa-wb
      const x=wa*ax+wb*bx+wc*cx, z=wa*az+wb*bz+wc*cz
      const gpu=wa*grid.data[a*STRIDE]+wb*grid.data[b*STRIDE]+wc*grid.data[c*STRIDE]
      expect(gpu).toBeCloseTo(world.height(grid.x+x,grid.z+z),6)
      samples++
    }
    expect(samples).toBe(1250)
  }
})

it('stitches all four offsets of adjacent LOD rings without gaps or overlapping faces',()=>{
  for (const [x,z] of [[0,0],[2,0],[0,2],[-2,-2]]) {
    const inner=new Grid(1), outer=new Grid(2)
    inner.update(world,x,z)
    outer.update(world,x,z)
    const dx=(inner.x-outer.x)/2, dz=(inner.z-outer.z)/2
    const ib=indices(dx,dz)
    let twiceArea=0
    for (let i=0;i<ib.length;i+=3) {
      const a=ib[i], b=ib[i+1], c=ib[i+2]
      const area=(b%SIDE-a%SIDE)*(Math.floor(c/SIDE)-Math.floor(a/SIDE))
        -(c%SIDE-a%SIDE)*(Math.floor(b/SIDE)-Math.floor(a/SIDE))
      expect(area).toBeGreaterThanOrEqual(0)
      twiceArea+=area
    }
    expect(twiceArea).toBe(6*RADIUS**2)
    for (const v of new Set(indices())) {
      const i=v%SIDE-RADIUS, j=Math.floor(v/SIDE)-RADIUS
      if (Math.max(Math.abs(i),Math.abs(j))!==RADIUS) continue
      expect((i|j)&1).toBe(0)
      const q=(RADIUS+j/2+dz)*SIDE+RADIUS+i/2+dx
      expect(outer.data[q*STRIDE]).toBe(inner.data[v*STRIDE])
      expect(inner.data[v*STRIDE+10]).toBe(inner.data[v*STRIDE])
    }
  }
})

it('morphs onto exactly the same coarse triangles before a grid boundary moves',()=>{
  for (const step of [1,2,16,64]) {
    const fine=new Grid(step), coarse=new Grid(step*2)
    for (const x of [-609.7,1352.82]) {
      const z=x*.56
      fine.update(world,x,z)
      coarse.update(world,x,z)
      for (let j=-24;j<24;j++) {
        const px=x+(ANCHOR_LIMIT+.18)*step, pz=z+(j+.27)*step
        expect(fine.anchor(px,pz,x,z)).toBeCloseTo(coarse.anchor(px,pz,x,z),4)
      }
    }
  }
})
