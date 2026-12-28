export type GL = WebGL2RenderingContext

export class Program {
  readonly handle: WebGLProgram
  private readonly uniforms = new Map<string, WebGLUniformLocation>()
  constructor(readonly gl: GL, vert: string, frag: string) {
    const program = gl.createProgram()!
    function attach(type: number, source: string) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, '#version 300 es\nprecision highp float;\nprecision highp int;\n' + source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      return shader
    }
    const vertex=attach(gl.VERTEX_SHADER, vert)
    const fragment=attach(gl.FRAGMENT_SHADER, frag)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error([gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)].join('\n'))
    }
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    this.handle = program
  }

  loc(name: string) {
    let location = this.uniforms.get(name)
    if (!location) {
      location = this.gl.getUniformLocation(this.handle, name)!
      if (location) this.uniforms.set(name, location)
    }
    return location
  }
}

export function layout(gl: GL, buffer: WebGLBuffer, sizes: number[]) {
  const vao = gl.createVertexArray()!
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  const stride = sizes.reduce((a,b) => a+b, 0) * 4
  let offset = 0
  sizes.forEach((size, location) => {
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset)
    offset += size * 4
  })
  return vao
}
