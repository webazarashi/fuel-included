import { asphalt, ease, mix, Surface, triangle, World } from './world'

export const RADIUS = 32
export const SIDE = RADIUS * 2 + 1
export const STRIDE = 11
export const MORPH_START = 19
export const MORPH_END = 28
export const ANCHOR_LIMIT = MORPH_END + 1

// Both neighbouring squares snap to even coordinates in their own units.
// The hole in a coarse grid can shift by one cell along either axis.
export function indices(holeX = -1, holeZ = -1) {
  const result: number[] = []
  const edge = SIDE - 1
  function id(x: number, z: number) {
    if (x === 0 || x === edge) z &= ~1
    if (z === 0 || z === edge) x &= ~1
    return z * SIDE + x
  }
  const hx = RADIUS / 2 + holeX, hz = RADIUS / 2 + holeZ
  for (let z = 0; z < edge; z++) {
    for (let x = 0; x < edge; x++) {
      if (holeX >= 0 && x >= hx && x < hx + RADIUS && z >= hz && z < hz + RADIUS) continue
      const a = id(x,z), b = id(x+1,z), c = id(x,z+1), d = id(x+1,z+1)
      if (a !== b && a !== c && b !== c) result.push(a, b, c)
      if (b !== d && c !== d && b !== c) result.push(b, d, c)
    }
  }
  return new Uint16Array(result)
}

export class Grid {
  x = Infinity
  z = Infinity
  data = new Float32Array(SIDE * SIDE * STRIDE)
  private scratch = new Float32Array(this.data.length)
  private surface = new Surface()

  constructor(readonly step: number) {}

  private morphed(i:number, j:number, riderX:number, riderZ:number) {
    const k = (j*SIDE+i)*STRIDE
    const distance = Math.max(Math.abs(i-RADIUS-riderX),Math.abs(j-RADIUS-riderZ))
    return mix(this.data[k],this.data[k+10],ease(MORPH_START,MORPH_END,distance))
  }

  // Far prop bases follow the displayed mesh even where small ridges have faded away.
  anchor(x:number,z:number,bx:number,bz:number) {
    const u=(x-this.x)/this.step+RADIUS, v=(z-this.z)/this.step+RADIUS
    const i=Math.floor(u), j=Math.floor(v)
    const a=(bx-this.x)/this.step, b=(bz-this.z)/this.step
    if (Math.max(Math.abs(u-RADIUS-a),Math.abs(v-RADIUS-b))<=MORPH_START-1) {
      const data=this.data, k=(j*SIDE+i)*STRIDE, next=k+SIDE*STRIDE
      return triangle(data[k],data[k+STRIDE],data[next],data[next+STRIDE],u-i,v-j)
    }
    return triangle(this.morphed(i,j,a,b),this.morphed(i+1,j,a,b),
      this.morphed(i,j+1,a,b),this.morphed(i+1,j+1,a,b),u-i,v-j)
  }

  update(world: World, x: number, z: number) {
    const d = this.step
    const cx = Math.floor(x / (2*d)) * 2*d, cz = Math.floor(z / (2*d)) * 2*d
    if (cx === this.x && cz === this.z) return false
    const dx = (cx - this.x) / d, dz = (cz - this.z) / d
    const data = this.scratch, old = this.data
    const s = this.surface
    for (let j = 0; j < SIDE; j++) {
      const wz = cz + (j - RADIUS) * d
      const pavement = asphalt(wz)
      for (let i = 0; i < SIDE; i++) {
        const p = (j * SIDE + i) * STRIDE
        if (i+dx >= 0 && i+dx < SIDE && j+dz >= 0 && j+dz < SIDE) {
          const q = p + (dz * SIDE + dx) * STRIDE
          for (let k = 0; k < 8; k++) data[p+k] = old[q+k]
          continue
        }
        data[p] = world.vertex(cx + (i - RADIUS) * d, wz, s)
        data[p+1] = s.road
        data[p+2] = s.trail
        data[p+3] = pavement
        data[p+4] = s.sand
        data[p+5] = s.salt
        data[p+6] = s.stone
        data[p+7] = s.gravel
      }
    }
    const row = SIDE * STRIDE
    for (let j = 0; j < SIDE; j++) {
      for (let i = 0; i < SIDE; i++) {
        const p = j * row + i * STRIDE
        const l = i ? STRIDE : 0, r = i < SIDE-1 ? STRIDE : 0
        const b = j ? row : 0, t = j < SIDE-1 ? row : 0
        data[p+8] = (data[p-l] - data[p+r]) * STRIDE / ((l+r) * d)
        data[p+9] = (data[p-b] - data[p+t]) * row / ((b+t) * d)
        const delta = (i & 1) * STRIDE - (j & 1) * row
        data[p+10] = .5 * (data[p-delta] + data[p+delta])
      }
    }
    this.x = cx
    this.z = cz
    this.data = data
    this.scratch = old
    return true
  }
}
