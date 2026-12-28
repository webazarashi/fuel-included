export type Vec = [number, number, number]
const tau = 2 * Math.PI
export const add = (a: Vec,b: Vec): Vec => [a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const sub = (a: Vec,b: Vec): Vec => [a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const scale = (a: Vec,f: number): Vec => [a[0]*f,a[1]*f,a[2]*f]
const unit = (a: Vec) => scale(a,1/(Math.hypot(...a)||1))
const cross = (a: Vec,b: Vec): Vec =>
  [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]

export class Mesh {
  readonly vertices: number[] = []
  part = 0

  tri(a: Vec,b: Vec,c: Vec,color: number) {
    const n = unit(cross(sub(b,a),sub(c,a)))
    const r = (color >> 16)/255, g = ((color >> 8)&255)/255, blue = (color&255)/255
    for (const p of [a,b,c]) this.vertices.push(...p,...n,r,g,blue,this.part)
  }

  quad(a: Vec,b: Vec,c: Vec,d: Vec,color: number) {
    this.tri(a,b,c,color)
    this.tri(a,c,d,color)
  }

  tube(a: Vec,b: Vec,r: number,color: number,r2=r,sides=8) {
    const axis = unit(sub(b,a))
    const u = unit(cross(axis,Math.abs(axis[1]) < .9 ? [0,1,0] : [1,0,0]))
    const v = cross(axis,u)
    const radial = (t: number) => add(scale(u,Math.cos(t)),scale(v,Math.sin(t)))
    for (let i=0;i<sides;i++) {
      const p = radial(i*tau/sides), q = radial((i+1)*tau/sides)
      const a0 = add(a,scale(p,r)), a1 = add(a,scale(q,r))
      const b0 = add(b,scale(p,r2)), b1 = add(b,scale(q,r2))
      this.quad(a0,a1,b1,b0,color)
      this.tri(a,a1,a0,color)
      if (r2) this.tri(b,b0,b1,color)
    }
  }

  box(center: Vec,size: Vec,color: number,angle=0) {
    const s = Math.sin(angle), c = Math.cos(angle)
    const p = (i: number) => {
      const x = i&1 ? .5 : -.5, y = (i&2 ? .5 : -.5)*size[1], z = (i&4 ? .5 : -.5)*size[2]
      return add(center,[x*size[0],y*c+z*s,z*c-y*s])
    }
    for (const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3]])
      this.quad(p(a),p(b),p(c),p(d),color)
  }

  oval(o: Vec, size: Vec,color: number,sides=9,rings=6) {
    const at = (i: number,j: number) => {
      const t = tau*i/sides, f = (j/rings-.5)*Math.PI
      return add(o,[Math.cos(f)*Math.cos(t)*size[0],Math.sin(f)*size[1],Math.cos(f)*Math.sin(t)*size[2]])
    }
    for (let j=0;j<rings;j++) for (let i=0;i<sides;i++)
      this.quad(at(i,j),at(i,j+1),at(i+1,j+1),at(i+1,j),color)
  }
}
