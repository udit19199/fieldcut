export interface Lut {
  size: number;
  rgba: Float32Array;
}

export interface LutFilter {
  apply(image: ImageBitmap, lut: Lut): OffscreenCanvas;
}

export const parseCube = (text: string): Lut => {
  let size = 0;
  const values: number[] = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("LUT_3D_SIZE")) {
      size = Number(line.split(/\s+/)[1]);
    } else if (/^[-\d.]/.test(line)) {
      const [r, g, b] = line.trim().split(/\s+/).map(Number);
      values.push(r ?? 0, g ?? 0, b ?? 0, 1);
    }
  }
  if (size < 2 || values.length !== size ** 3 * 4) {
    throw new Error("FilmCraft wrote an unreadable colour table");
  }
  return { size, rgba: Float32Array.from(values) };
};

const VERTEX = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  uv = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler2D image;
uniform sampler3D table;
uniform float size;
in vec2 uv;
out vec4 color;
void main() {
  vec3 rgb = texture(image, uv).rgb;
  color = vec4(texture(table, (rgb * (size - 1.0) + 0.5) / size).rgb, 1.0);
}`;

const shader = (gl: WebGL2RenderingContext, type: number, source: string): WebGLShader => {
  const s = gl.createShader(type);
  if (s === null) {
    throw new Error("cannot create a shader");
  }
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(s) ?? "shader error");
  }
  return s;
};

const bindFilter = (canvas: OffscreenCanvas, gl: WebGL2RenderingContext): LutFilter => {
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  const activate = gl.useProgram.bind(gl);
  activate(program);
  gl.uniform1i(gl.getUniformLocation(program, "image"), 0);
  gl.uniform1i(gl.getUniformLocation(program, "table"), 1);
  const sizeUniform = gl.getUniformLocation(program, "size");
  gl.viewport(0, 0, canvas.width, canvas.height);
  const imageTexture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, imageTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const tables = new Map<Lut, WebGLTexture>();
  const tableOf = (lut: Lut): WebGLTexture => {
    const known = tables.get(lut);
    if (known !== undefined) {
      return known;
    }
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, lut.size, lut.size, lut.size, 0, gl.RGBA, gl.FLOAT, lut.rgba);
    tables.set(lut, t);
    return t;
  };
  return {
    apply(image, lut) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_3D, tableOf(lut));
      gl.uniform1f(sizeUniform, lut.size);
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return canvas;
    },
  };
};

export const createLutFilter = (width: number, height: number): LutFilter | null => {
  const canvas = new OffscreenCanvas(width, height);
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  return gl === null ? null : bindFilter(canvas, gl);
};
