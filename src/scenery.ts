import { Mesh, type Vec } from './mesh'
import { hash, roadX, sites, Surface, World } from './world'

const rust = 0xab4828, white = 0xffedd0, iron = 0x4a3630

function arch() {
  const m = new Mesh()
  for (const sign of [-1,1]) {
    const slices = [
      [-6, 25, 14], [4, 24, 13], [8, 23, 10], [18, 22, 8], [22, 19, 8],
      [26, 17, 9], [29, 15, 9], [34, 15, 8], [37, 17, 5],
    ]
    const layers = [0x9b4935,0xbc633b,0xad4830,0x843027,0xca693a,0x9d422f,0xb25831,0xe48448]
    for (let j=0;j<slices.length-1;j++) {
      const [a,x,r] = slices[j], [b,y,t] = slices[j+1]
      m.tube([x*sign,a,0],[y*sign,b,0],r,layers[j],t,8)
    }
    m.tube([sign*34,-5,-3],[sign*31,19,-1],8,0x9e452f,3.5,7)
    m.tube([sign*25,2,-9],[sign*23,16,-6],5,0x853729,2.7,6)
    m.tube([sign*12,29,0],[0,30,0],6.8,rust,4.94,7)
    m.tube([sign*14,33,0],[0,33,0],4,0xd47644,2.91,6)
  }
  return m
}

function turbine() {
  const m = new Mesh()
  m.tube([0,-5,0],[0,66,0],2.9,white,1.35,9)
  m.tube([0,4,0],[0,10,0],2.8,rust,2.66)
  m.box([0,66,0],[4,4,9],white)
  m.tube([0,66,-4],[0,66,-8],2.33,rust,.8)
  m.part = 6
  for (let i=0;i<3;i++) {
    const a = i*Math.PI*2/3
    const p = (x:number,y:number): Vec => [x*Math.cos(a)+y*Math.sin(a),66+y*Math.cos(a)-x*Math.sin(a),-5.6]
    m.quad(p(-.8,1),p(1,1),p(2.3,9),p(-1.1,9),white)
    m.quad(p(-1.1,9),p(2.3,9),p(-.55,29),p(-1.77,29),white)
    m.quad(p(-1.77,29),p(-.55,29),p(-1.79,33),p(-2.35,33),rust)
  }
  return m
}

function tower() {
  const m = new Mesh()
  for (let j=0;j<9;j++) {
    const r = 8-j*.76, t = r-.76, h = j*13
    const color = j%2?white:rust
    for (let i=0;i<4;i++) {
      const p = (a:number,r:number,y:number): Vec => [r*Math.sin(a*1.571),y,r*Math.cos(a*1.571)]
      m.tube(p(i,r,h-1),p(i,t,h+13),.52,color,.47,4)
      m.tube(p(i,r,h),p(i+1,t,h+13),.29,color,.28,4)
      m.tube(p(i,t,h+13),p(i+1,r,h),.29,color,.28,4)
    }
    m.tube([0,h,0],[0,h+.47,0],r+.93,color,r+.93,4)
  }
  m.tube([0,113,0],[0,145,0],.92,iron,.42)
  m.oval([0,146,0],[1.3,1.3,1.3],0xff1808,6,3)
  return m
}

function wires() {
  const m = new Mesh()
  m.part = 7
  for (const x of [-1.5,1.5]) {
    const p = (t:number):Vec => [x,7.54-4*t*(1-t),37*t]
    for (let i=0;i<8;i++) m.tube(p(i/8),p((i+1)/8),.026,iron,.026,3)
  }
  return m
}

function pole() {
  const m = new Mesh()
  m.tube([0,-1,0],[0,7.7,0],.146,iron,.09,6)
  m.box([0,7.22,0],[3.4,.16,.17],iron)
  for (const s of [-1,1]) {
    m.tube([0,6.25,0],[s*1.19,7.22,0],.038,iron,.038,4)
    m.tube([s*1.5,7.2,0],[s*1.5,7.54,0],.088,0x252431,.082,5)
  }
  m.box([0,1.33,0],[.258,.39,.258],white)
  m.box([0,1.04,0],[.26,.25,.26],rust)
  return m
}

function cactus() {
  const m = new Mesh()
  m.tube([0,-.4,0],[0,2.97,0],.172,0x456145,.13,7)
  m.tube([0,2.97,0],[0,3.1,0],.13,0x547347,.046,7)
  for (const s of [-1,1]) {
    const y = 1.29+s*.38
    m.tube([0,y,0],[s*.48,y+.09,0],.129,0x395638,.118,6)
    m.tube([s*.48,y,0],[s*.48,y+.92,0],.12,0x46653e,.088,6)
  }
  return m
}

function yucca() {
  const m = new Mesh()
  for (let j=0;j<15;j++) {
    const a = j*2.4, x = Math.sin(a), z = Math.cos(a)
    const r = .23 + j*.036
    m.tri([-z*.109,-.14,x*.109],[x*r,.978-r*.9,z*r],[z*.109,-.144,-x*.109],j%2?0xb89241:0x786931)
  }
  return m
}

function rock() {
  const m = new Mesh()
  m.oval([0,.12,0],[.73,.52,.61],0x995331,6,3)
  m.oval([.55,.04,-.21],[.36,.33,.28],0x88472f,5,3)
  return m
}

function spire() {
  const m = new Mesh()
  for (const s of [-1,1]) {
    const h = 99+s*21
    m.tube([25*s,-4,0],[23*s,h,6],24,0x923f2d,9,7)
    m.tube([23*s,h-12,6],[22*s,h-3,6],13,0xd47847,14,7)
    m.tube([22*s,h-3,6],[22*s,h+3,6],13,rust,10,7)
  }
  return m
}

export function models() {
  return { rock: rock(), yucca: yucca(), cactus: cactus(), pole: pole(), wires: wires(),
    arch: arch(), wind: turbine(), tower: tower(), spire: spire() }
}

export type Kind = keyof ReturnType<typeof models>
export type Place = (kind:Kind, x:number, y:number, z:number, size:number, yaw:number, range:number) => void

const steps=[16,5,2.4], ranges=[341,126,58], rockScales=[2.49,.62,.19]
// The three placement grids move by only a few cells on most updates.
class PropCache {
  readonly sample=new Surface()
  readonly x=new Int32Array(3*4096)
  readonly z=new Int32Array(3*4096)
  readonly height=new Float32Array(3*4096)
  readonly kind=new Array<Kind|null|undefined>(3*4096)
}
const caches=new WeakMap<World,PropCache>()

// World positions stay in doubles until the instance batch chooses its local origin.
export function populate(world: World, cx: number, cz: number, place: Place, nearby=false) {
  let cache=caches.get(world)
  if (!cache) { cache=new PropCache(); caches.set(world,cache) }
  const s=cache.sample
  for (const site of sites) {
    if (Math.hypot(site.x-cx,site.z-cz)>(nearby?220:5200)) continue
    if (site.kind === 'wind') {
      for (let j=-2;j<=2;j++) {
        const x = site.x + j*77, z = site.z + 40*Math.abs(j)
        place('wind',x,world.height(x,z),z,1-j*.046,.41+j*.29,5200)
      }
    } else place(site.kind,site.x,world.height(site.x,site.z),site.z,1,0,5200)
  }
  const count=nearby?1:15
  for (let i=-count;i<=count;i++) {
    const z = (Math.floor(cz/37)+i)*37+11, x = roadX(z)-7.3
    if (Math.abs(x-cx)<(nearby?16:560)) {
      const y = world.height(x,z), x1 = roadX(z+37)-7.3
      place('pole',x,y,z,1,0,480)
      if (!nearby) place('wires',x,y,z,world.height(x1,z+37)-y,x1-x,480)
    }
  }
  for (let pass=0;pass<3;pass++) {
    const step = steps[pass], range = ranges[pass]
    const radius=nearby?15:range+32
    const end = Math.ceil((cx+radius)/step), top = Math.ceil((cz+radius)/step)
    for (let i=Math.floor((cx-radius)/step);i<=end;i++) {
      for (let j=Math.floor((cz-radius)/step);j<=top;j++) {
        const n = world.seed + 51*pass
        const v = hash(i,j,n)
        if (v < .33) continue
        const x = (i+hash(i,j,n+17))*step, z = (j+hash(i,j,n+19))*step
        if ((x-cx)**2+(z-cz)**2 > radius**2) continue
        const k=pass*4096+(i&63)*64+(j&63)
        if (cache.kind[k]===undefined || cache.x[k]!==i || cache.z[k]!==j) {
          cache.x[k]=i; cache.z[k]=j
          cache.height[k]=world.vertex(x,z,s)
          const empty=s.salt>.64 || Math.abs(s.road)<5 || Math.abs(s.trail)<3.3
          cache.kind[k]=empty ? null : pass===0 && v<=.71 && s.stone<=.4 ? 'cactus'
            : pass===1 && v>.62 ? 'yucca' : 'rock'
        }
        const kind=cache.kind[k]
        if (!kind) continue
        const scale = (.52+hash(i,j,n+1)*.88)*(kind==='rock'?rockScales[pass]:1)
        place(kind,x,cache.height[k],z,scale,v*13,range)
      }
    }
  }
}
