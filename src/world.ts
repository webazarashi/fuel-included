export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function ease(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export function hash(x: number, z: number, seed: number) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(z, 3812015801) ^ seed
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function noise(x: number, z: number, seed: number) {
  const i = Math.floor(x), j = Math.floor(z)
  const u = ease(0, 1, x - i), v = ease(0, 1, z - j)
  return mix(mix(hash(i, j, seed), hash(i + 1, j, seed), u),
    mix(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), u), v)
}

export function seedOf(key: string) {
  let n = 2166136261
  for (let i = 0; i < key.length; i++) n = Math.imul(n ^ key.charCodeAt(i), 16777619)
  return n >>> 0
}

export function roadX(z:number) {
  const bend=260*Math.sin(z/520)-112*Math.sin(z/230)+13*Math.sin(z/51)-4*Math.sin(z/16)
  return mix(2.3*Math.sin(z/54),bend,ease(1040,1850,Math.abs(z)))
}
export const riverZ = (x: number) => 760 + 112 * Math.sin(x / 375) + 32 * Math.sin(x / 83)
export const trailZ = (x: number) => 294 + 82 * Math.sin(x / 160) + 240 * Math.sin(x / 700)
export const asphalt = (z: number) => ease(0, 12, Math.sin((z - 230) / 180) * 65 + Math.sin(z * .077) * 7)

export const sites = [
  { name: '紅の石門', x: roadX(180), z: 180, kind: 'arch' },
  { name: '風車の丘', x: 268, z: 395, kind: 'wind' },
  { name: '砂の灯台', x: -1030, z: 415, kind: 'tower' },
  { name: '白鏡湖', x: 1510, z: 1400, kind: 'spire' },
  { name: '枯れ谷の鉄塔', x: -420, z: riverZ(-420), kind: 'tower' },
  { name: '双子岩', x: -780, z: -1200, kind: 'spire' },
  { name: '西の風車群', x: -3410, z: 2790, kind: 'wind' },
  { name: '空の門', x: roadX(4660), z: 4660, kind: 'arch' },
  { name: '赤錆観測所', x: 3900, z: -2650, kind: 'tower' },
  { name: '夕凪峠', x: roadX(-5430), z: -5430, kind: 'wind' },
] as const

export const materials = {
  dirt:    { grip: 4.6, drag: 1, dust: .78, rumble: .52 },
  sand:    { grip: 2.7, drag: 1.38, dust: 1, rumble: .24 },
  stone:   { grip: 6, drag: 1.17, dust: .43, rumble: .9 },
  salt:    { grip: 2.1, drag: .77, dust: .42, rumble: .36 },
  gravel:  { grip: 3.5, drag: 1.15, dust: .84, rumble: 1 },
  asphalt: { grip: 9.5, drag: .64, dust: .09, rumble: .12 },
}
export type Ground = keyof typeof materials
export class Surface {
  road = 0
  trail = 0
  sand = 0
  salt = 0
  stone = 0
  gravel = 0
  get ground(): Ground {
    if (Math.abs(this.road) < 4.3 || Math.abs(this.trail) < 3) return 'dirt'
    if (this.salt > .5) return 'salt'
    if (this.gravel > .5) return 'gravel'
    if (this.stone > .45) return 'stone'
    return this.sand > .48 ? 'sand' : 'dirt'
  }
}

// Unit cells use the diagonal from (1,0) to (0,1), just like the index buffer.
export function triangle(a: number, b: number, c: number, d: number, u: number, v: number) {
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v
    : d + (c - d) * (1 - u) + (b - d) * (1 - v)
}

function butte(x: number, z: number, w: number, h: number, erosion: number) {
  const d = Math.sqrt(x * x + z * z * 1.35) / w + erosion
  return h * (.26 * (1 - ease(.56, 1.4, d)) + .63 * (1 - ease(.48, .72, d)) + .11 * (1 - ease(.32, .51, d)))
}

export class World {
  readonly seed: number
  private readonly surface = new Surface()

  constructor(readonly key: string) { this.seed = seedOf(key) }

  vertex(x: number, z: number, out?: Surface) {
    const s = this.seed
    const r2 = x * x + z * z
    const wild = ease(240 * 240, 720 * 720, r2)
    const big = noise(x / 634, z / 634, s) - .5
    const hills = noise(x / 127, z / 127, s + 1) - .5
    const grit = noise(x / 18, z / 18, s + 2) - .5
    const ridges = noise(x / 44, z / 44, s + 22) - .5
    const road = x - roadX(z), trail = z - trailZ(x)
    const off = ease(4, 16, Math.abs(road)) * ease(3, 12, Math.abs(trail))
    const river = Math.abs(z - riverZ(x) + grit * 5)
    const gravel = 1 - ease(15, 29, river)
    const lakeX = (x - 1510) / 840, lakeZ = (z - 1400) / 580
    const salt = 1 - ease(.72, 1.05, lakeX * lakeX + lakeZ * lakeZ + hills * .35)
    const sand = Math.max(1 - ease(390, 830, Math.abs(x + 880 + z * .12)),
      wild * ease(.52, .8, noise(x / 920, z / 920, s + 3)))
    const rock = noise(x / 402, z / 402, s + 4) + .13 * hills + .035 * ridges
    let plateau = (ease(.57, .78, rock) * 52 + ease(.695, .79, rock) * 108
      + ease(.82, .87, rock) * 32) * wild * (1 - sand)
    if (r2 < 1000 * 1000) {
      const erosion = ridges * .14 + grit * .08
      plateau += butte(x + 151, z - 242, 129, 91, erosion)
        + butte(x + 77, z - 200, 41, 60, erosion) + butte(x - 365, z - 219, 155, 68, erosion)
        + butte(x - 105, z - 560, 166, 124, erosion) + butte(x + 312, z + 176, 160, 117, erosion)
    }
    plateau *= ease(6, 116, Math.abs(road)) * ease(5, 85, Math.abs(trail))
    const stone = ease(3, 26, plateau)
    const wave = z * .086 + x * .038 + hills * 4 + ridges * .5
    const dune = (Math.sin(wave) * 5.6 - Math.sin(wave * 2) * 1.3 + ridges * 2.7) * sand
    const bumps = ridges * 2.6 + grit * .58 + (noise(x / 7, z / 7, s + 5) - .5) * .09
    let h = wild * (big * 88 + hills * 26) + off * hills * 9 * ease(15, 120, Math.abs(x))
    h += plateau
    h += (dune + bumps) * (.11 + .89 * off)
    h += (2.4 * Math.sin(z / 31) - 1.2 * Math.sin(z / 14)) * (1 - wild)
    // A broad natural takeoff on the first straight.
    h += 3.35 * ease(48, 68, z) * (1 - ease(68, 79, z)) * (1 - ease(12, 54, Math.abs(x)))
    h += 4.4 * ease(392,422,z) * (1-ease(422,442,z)) * (1-ease(8,42,Math.abs(road)))
    h = mix(h, -13 + bumps * .4 + big * 9, 1 - ease(12, 75, river))
    h = mix(h, -9 + grit * .06, salt)
    if (out) {
      out.road = road
      out.trail = trail
      out.sand = sand
      out.salt = salt
      out.stone = stone
      out.gravel = gravel
    }
    return Math.fround(h)
  }

  height(x: number, z: number) {
    const i = Math.floor(x), j = Math.floor(z)
    return triangle(this.vertex(i, j), this.vertex(i + 1, j),
      this.vertex(i, j + 1), this.vertex(i + 1, j + 1), x - i, z - j)
  }

  ground(x: number, z: number): Ground {
    this.vertex(x, z, this.surface)
    if (Math.abs(this.surface.road) < 4.3 && asphalt(z) > .5) return 'asphalt'
    return this.surface.ground
  }
}
