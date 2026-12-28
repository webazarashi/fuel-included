import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { terrainLayout, wgsl } from '../src/gpu/device'
import { Grid, MORPH_END, MORPH_START, RADIUS, SIDE, STRIDE } from '../src/grid'
import { gridMeshes } from '../src/render'
import { landVert } from '../src/shaders'
import { World, ease, mix } from '../src/world'

it('uses the same index, height, diagonal and LOD transition in WebGL, WebGPU and physics',()=>{
  const world=new World('sunset')
  const grid=new Grid(1), [indices]=gridMeshes()
  expect(terrainLayout.arrayStride).toBe(STRIDE*4)
  const attributes=Array.from(terrainLayout.attributes)
  expect(attributes.map(a=>[a.shaderLocation,a.offset,a.format])).toEqual([
    [0,0,'float32x4'],[1,16,'float32x4'],[2,32,'float32x3'],
  ])
  expect(landVert).toContain('smoothstep('+MORPH_START+'.,'+MORPH_END+'.,max(rel.x,rel.y))')
  expect(wgsl).toContain('const SIDE='+SIDE+'u; const RADIUS='+RADIUS+'.;')
  expect(wgsl).toContain('const MORPH_START='+MORPH_START+'.; const MORPH_END='+MORPH_END+'.;')
  expect(wgsl).toContain('smoothstep(MORPH_START,MORPH_END,max(rel.x,rel.y))')
  for (const code of [landVert,wgsl]) expect(code).toContain('xz.x,mix(terrain.x,slope.z,morph),xz.y')
  for (const [x,z] of [[0,0],[-880,0],[1510,1400],[-151,230],[8100.43,-8107.12]]) {
    grid.update(world,x,z)
    const bytes=new DataView(grid.data.buffer)
    let count=0
    for (let i=0;i<indices.length;i+=3*13) {
      let gl=0,gpu=0,px=0,pz=0,dist=0
      for(let j=0;j<3;j++) {
        const id=indices[i+j], weight=[.37,.46,.17][j]
        const wx=grid.x+id%SIDE-RADIUS,wz=grid.z+Math.floor(id/SIDE)-RADIUS
        const d=Math.max(Math.abs(wx-x),Math.abs(wz-z))
        const t=ease(MORPH_START,MORPH_END,d)
        const offset=id*terrainLayout.arrayStride
        gpu+=weight*mix(bytes.getFloat32(offset+attributes[0].offset,true),
          bytes.getFloat32(offset+attributes[2].offset+8,true),t)
        gl+=weight*mix(grid.data[id*STRIDE],grid.data[id*STRIDE+10],t)
        px+=weight*wx;pz+=weight*wz;dist=Math.max(dist,d)
      }
      if (dist>29) continue
      expect(gpu).toBe(gl)
      expect(gpu).toBeCloseTo(grid.anchor(px,pz,x,z),6)
      if (dist<MORPH_START) {
        expect(gpu).toBeCloseTo(world.height(px,pz),6)
        count++
      }
    }
    expect(count).toBeGreaterThan(140)
  }
})

it('ships the actual shader source with provenance, license, and reachable material functions',()=>{
  const read=(file:string)=>readFileSync(file,'utf8')
  const dir='public/licenses/matsynth/'
  const material=read(dir+'material.wgsl')
  expect(material).toContain('SPDX-License-Identifier: MPL-2.0')
  expect(material).toContain('https://github.com/xirtus/Matsynth')
  expect(material).toContain('8b407c5f54c63415d3c180255ff3d35b8b10f9b9')
  expect(material).toContain('Modified')
  expect(wgsl).toContain(material)
  const external=wgsl.replace(material,'')
  for (const name of ['tm_keep','tm_eval_sand','tm_round_sparkle','earth_plates','solid_stone']) {
    expect(material).toContain('fn '+name+'(')
    expect(external).toContain(name+'(')
  }
  expect(read(dir+'LICENSE')).toContain('Mozilla Public License Version 2.0')
  expect(read('index.html')).toContain('./licenses/matsynth/index.html')
  const about=read(dir+'index.html')
  for(const file of ['material.wgsl','LICENSE','../material/LICENSE','../material/react-icons.txt']) {
    expect(about).toContain('href="'+file+'"')
    expect(read(dir+file).length).toBeGreaterThan(900)
  }
  expect(read('index.html')).not.toMatch(/<svg|<path/)
})
