import { prepareShader } from "@vgpu/wgsl/prepare";
import { draw, frame, init, sampler, surface, uniforms } from "vgpu";

const COLUMNS = 200;
const ROWS = 113;
const PEEK = 24;

function smootherstep(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

const SHADER = `
struct Params {
  time: f32,
  globe: f32,
  resolution: vec2f,
  grid: vec2f,
  picture: vec4f,
  composer: vec4f,
  sphere: vec3f,
}

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var art: texture_2d<f32>;
@group(0) @binding(2) var artSampler: sampler;

fn hash11(value: f32) -> f32 {
  return fract(sin(value * 12.9898) * 43758.5453);
}

fn roundRectPoint(u: f32, centre: vec2f, size: vec2f, radius: f32) -> vec2f {
  let r = min(radius, min(size.x, size.y) * 0.5);
  let straightW = size.x - 2.0 * r;
  let straightH = size.y - 2.0 * r;
  let arc = 1.57079632679 * r;
  let total = 2.0 * straightW + 2.0 * straightH + 4.0 * arc;
  var d = fract(u) * total;
  let left = centre.x - size.x * 0.5;
  let top = centre.y - size.y * 0.5;
  if (d < straightW) { return vec2f(left + r + d, top); }
  d -= straightW;
  if (d < arc) { let a = -1.57079632679 + d / r; return vec2f(left + size.x - r + cos(a) * r, top + r + sin(a) * r); }
  d -= arc;
  if (d < straightH) { return vec2f(left + size.x, top + r + d); }
  d -= straightH;
  if (d < arc) { let a = d / r; return vec2f(left + size.x - r + cos(a) * r, top + size.y - r + sin(a) * r); }
  d -= arc;
  if (d < straightW) { return vec2f(left + size.x - r - d, top + size.y); }
  d -= straightW;
  if (d < arc) { let a = 1.57079632679 + d / r; return vec2f(left + r + cos(a) * r, top + size.y - r + sin(a) * r); }
  d -= arc;
  if (d < straightH) { return vec2f(left, top + size.y - r - d); }
  d -= straightH;
  let a = 3.14159265359 + d / r;
  return vec2f(left + r + cos(a) * r, top + r + sin(a) * r);
}

fn chromePoint(s: f32, centre: vec2f, size: vec2f, composer: vec4f) -> vec2f {
  let windowRadius = 16.0;
  let composerRadius = 10.0;
  let windowLength = 2.0 * (size.x + size.y) - 8.0 * windowRadius + 6.28318530718 * windowRadius;
  let barLength = size.x;
  let composerLength = 2.0 * (composer.z + composer.w) - 8.0 * composerRadius + 6.28318530718 * composerRadius;
  let total = windowLength + barLength + composerLength;
  let d = clamp(s, 0.0, 1.0) * total;
  if (d < windowLength) {
    return roundRectPoint(d / windowLength, centre, size, windowRadius);
  }
  if (d < windowLength + barLength) {
    return vec2f(centre.x - size.x * 0.5 + (d - windowLength), centre.y - size.y * 0.5 + 40.0);
  }
  return roundRectPoint((d - windowLength - barLength) / composerLength, composer.xy, composer.zw, composerRadius);
}

struct VertexOut {
  @builtin(position) position: vec4f,
  @location(0) colour: vec3f,
  @location(1) local: vec2f,
  @location(2) round: f32,
}

@vertex
fn vs_main(
  @builtin(vertex_index) vertexIndex: u32,
  @builtin(instance_index) instanceIndex: u32
) -> VertexOut {
  let corners = array<vec2f, 6>(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
    vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)
  );
  let id = f32(instanceIndex);
  let count = params.grid.x * params.grid.y;
  let column = f32(instanceIndex % u32(params.grid.x));
  let row = floor(id / params.grid.x);
  let imageUv = (vec2f(column, row) + vec2f(0.5)) / params.grid;

  let y = 1.0 - (id / (count - 1.0)) * 2.0;
  let ringRadius = sqrt(max(0.0, 1.0 - y * y));
  let angle = id * 2.39996323;
  let point = vec3f(cos(angle) * ringRadius, y, sin(angle) * ringRadius);
  let randomA = hash11(id + 7.0);
  let randomB = hash11(id + 41.0);
  let spin = params.time * (0.58 + (randomA - 0.5) * 0.24) + (randomB - 0.5) * 0.24;
  let spun = vec3f(
    point.x * cos(spin) + point.z * sin(spin),
    point.y,
    -point.x * sin(spin) + point.z * cos(spin)
  );
  let reference = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(spun.y) > 0.9);
  let tangent = normalize(cross(reference, spun));
  let bitangent = normalize(cross(spun, tangent));
  let turbulence =
    tangent * sin(params.time * (1.1 + randomA * 0.7) + randomB * 6.283185) * 0.08 +
    bitangent * cos(params.time * (0.8 + randomB * 0.6) + randomA * 6.283185) * 0.055;
  let turbulent = normalize(spun + turbulence);
  let tilt = -0.28;
  let rotated = vec3f(
    turbulent.x,
    turbulent.y * cos(tilt) - turbulent.z * sin(tilt),
    turbulent.y * sin(tilt) + turbulent.z * cos(tilt)
  );

  let ballCentre = params.sphere.xy + vec2f(rotated.x, -rotated.y) * params.sphere.z;
  let chrome = chromePoint(id / (count - 1.0), params.picture.xy, params.picture.zw, params.composer);
  let drift = sin(params.globe * 3.14159265) * vec2f(randomA - 0.5, randomB - 0.5) * params.sphere.z * 0.5;
  let centre = mix(chrome, ballCentre, params.globe) + drift;
  let halfCell = params.picture.zw / params.grid * 0.5;
  let pixel = centre + corners[vertexIndex] * mix(vec2f(0.7), halfCell, params.globe);
  let near = clamp(0.5 + rotated.z * 0.5, 0.0, 1.0);
  let sampled = textureSampleLevel(art, artSampler, imageUv, 0.0).rgb;
  let flatColour = vec3f(0.96, 0.95, 0.93) * (0.45 + 0.35 * hash11(id + 3.0));

  var out: VertexOut;
  out.position = vec4f(
    (pixel / params.resolution * 2.0 - 1.0) * vec2f(1.0, -1.0),
    mix(0.5, clamp(0.5 - rotated.z * 0.24, 0.02, 0.98), params.globe),
    1.0
  );
  out.colour = max(mix(flatColour, sampled, params.globe), vec3f(0.36 * params.globe)) * mix(1.0, mix(0.08, 1.35, near * near), params.globe);
  out.local = corners[vertexIndex];
  out.round = mix(1.5, 1.0, smoothstep(0.0, 0.35, params.globe));
  return out;
}

@fragment
fn fs_main(
  @location(0) colour: vec3f,
  @location(1) local: vec2f,
  @location(2) round: f32
) -> @location(0) vec4f {
  if (length(local) > round) {
    discard;
  }
  return vec4f(colour, 1.0);
}
`;

async function rasterise(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return await createImageBitmap(image);
}

export type ParticleScene = {
  canvas: HTMLCanvasElement;
  picture: HTMLElement;
  composer: HTMLElement;
  below: HTMLElement;
  art: string;
  progress: () => number;
  signal: AbortSignal;
  onFail: (error: unknown) => void;
};

export async function startParticles({
  canvas,
  picture,
  composer,
  below,
  art,
  progress,
  signal,
  onFail,
}: ParticleScene) {
  const bitmap = await rasterise(art);
  const gpu = await init();
  if (signal.aborted) {
    gpu.dispose();
    return;
  }
  signal.addEventListener("abort", () => gpu.dispose());
  gpu.onError(onFail);
  gpu.lost.then(onFail);
  const screen = surface(gpu, canvas, {
    dpr: [1, 2],
    depth: true,
    alphaMode: "premultiplied",
    clearColor: [0, 0, 0, 0],
  });
  const texture = gpu.device.createTexture({
    kind: "2d",
    size: [bitmap.width, bitmap.height],
    format: "rgba8unorm",
    usage: ["texture_binding", "copy_dst", "render_attachment"],
  });
  gpu.gpu.queue.copyExternalImageToTexture({ source: bitmap }, { texture: texture.gpu }, [
    bitmap.width,
    bitmap.height,
  ]);
  bitmap.close();
  const params = uniforms(gpu, {
    time: 0,
    globe: 1,
    resolution: [1, 1],
    grid: [COLUMNS, ROWS],
    picture: [0, 0, 1, 1],
    composer: [0, 0, 1, 1],
    sphere: [0, 0, 1],
  });
  const particles = draw(gpu, {
    shader: prepareShader(SHADER),
    instances: COLUMNS * ROWS,
    vertices: 6,
    depth: { write: true, compare: "less" },
    set: { params, art: texture, artSampler: sampler(gpu, { minFilter: "linear", magFilter: "linear" }) },
  });

  const render = (now: number) => {
    request = requestAnimationFrame(render);
    const scrolled = progress();
    if (scrolled === 1) {
      return;
    }
    const bounds = canvas.getBoundingClientRect();
    const target = picture.getBoundingClientRect();
    const input = composer.getBoundingClientRect();
    const top = below.offsetTop;
    const space = bounds.height - top - PEEK;
    params.set({
      time: now / 1000,
      globe: 1 - smootherstep((scrolled - 0.04) / 0.82),
      resolution: [bounds.width, bounds.height],
      picture: [
        target.left - bounds.left + target.width / 2,
        target.top - bounds.top + target.height / 2,
        target.width,
        target.height,
      ],
      composer: [
        input.left - bounds.left + input.width / 2,
        input.top - bounds.top + input.height / 2,
        input.width,
        input.height,
      ],
      sphere: [bounds.width / 2, top + space * 0.56, Math.min(space * 0.34, bounds.width * 0.32)],
    });
    frame(gpu, (current) => {
      current.pass({ target: screen, clear: [0, 0, 0, 0], clearDepth: 1 }, (pass) => pass.draw(particles));
    });
    canvas.dataset.ready ??= "";
  };
  let request = requestAnimationFrame(render);
  signal.addEventListener("abort", () => cancelAnimationFrame(request));
}
