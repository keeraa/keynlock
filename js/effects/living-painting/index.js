import { BRUSH_COLUMNS, createBrushTexture } from './brush-texture.js';
import { createRendererGuard } from '../watercolor-smoke/render-utils.js';
export const VERSION = '1.0.0';
// Original implementation of image-coloured strokes moving through an orientation field.
// Concept: Paint WebGL by Jérémie Piellard. No upstream source or painting assets copied.
export function createLivingPainting({
  THREE: T,
  renderer,
  width,
  height,
  count = 16000,
  seed = 71,
}) {
  if (!T || !renderer?.isWebGLRenderer) throw new TypeError('Pass host THREE and renderer');
  const preserve = createRendererGuard(T, renderer);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let disposed = false,
    pixels = null,
    texture = null,
    strokes = null,
    time = 0;
  const options = { count, size: 10, motion: 12, speed: 0.5, original: 0, opacity: 1 };
  const brushes = createBrushTexture(T);
  const uniforms = {
    brushes: { value: brushes },
    screen: { value: new T.Vector2(width, height) },
    time: { value: 0 },
    size: { value: 10 },
    motion: { value: 12 },
    progress: { value: 1 },
    opacity: { value: 1 },
    pointer: { value: new T.Vector4(-10, -10, 0, 0) },
    original: { value: 0 },
  };
  const backdropUniforms = {
    image: { value: null },
    hasImage: { value: false },
    sourceAmount: { value: 0 },
  };
  const backdropGeometry = new T.PlaneGeometry(2, 2);
  const backdropMaterial = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: backdropUniforms,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D image;
      uniform bool hasImage;
      uniform float sourceAmount;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.54);
      }
      void main() {
        vec3 paper = vec3(.94, .92, .87) * (1. - hash(floor(gl_FragCoord.xy)) * .013);
        vec3 color = paper;
        if (hasImage && sourceAmount > 0.) {
          vec4 source = texture2D(image, vUv);
          color = mix(paper, source.rgb, sourceAmount * source.a);
        }
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const backdrop = new T.Mesh(backdropGeometry, backdropMaterial);
  backdrop.renderOrder = 0;
  scene.add(backdrop);
  const strokeMaterial = new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: `
      attribute vec2 center;
      attribute vec3 ink;
      attribute float turn, randomness, rank;
      uniform vec2 screen;
      uniform float time, size, motion, progress, original, opacity;
      uniform vec4 pointer;
      varying vec2 brushUv;
      varying vec3 color;
      varying float alpha;
      void main() {
        float angle = turn + sin(time * .4 + randomness * 20.) * .12;
        float phase = time + randomness * 6.28318;
        vec2 flow = vec2(cos(angle) * sin(phase), sin(angle) * sin(phase * .73));
        vec2 p = center + flow * motion / screen;
        vec2 d = (center - pointer.xy) * vec2(screen.x / screen.y, 1.);
        p += pointer.zw * exp(-dot(d, d) * 60.);

        float c = cos(angle), s = sin(angle);
        vec2 q = position.xy * size * vec2(.8 + randomness * .8, .29 + randomness * .30);
        q = mat2(c, -s, s, c) * q;
        gl_Position = vec4((p + q / screen) * 2. - 1., 0., 1.);

        const float columns = ${BRUSH_COLUMNS.toFixed(1)};
        float tile = min(columns * columns - 1., floor(randomness * columns * columns));
        vec2 cell = vec2(mod(tile, columns), floor(tile / columns));
        brushUv = (cell + position.xy * .5 + .5) / columns;
        color = ink;
        alpha = smoothstep(rank, rank + .045, progress) * (1. - original) * opacity;
      }
    `,
    fragmentShader: `
      uniform sampler2D brushes;
      varying vec2 brushUv;
      varying vec3 color;
      varying float alpha;
      void main() {
        vec2 wash = texture2D(brushes, brushUv).rg;
        vec3 pigment = color * (1. - wash.g * .16);
        gl_FragColor = vec4(pigment, alpha * wash.r);
        #include <colorspace_fragment>
      }
    `,
  });
  function alive() {
    if (disposed) throw new Error('Living painting disposed');
  }
  function build() {
    if (!pixels) return;
    let r = seed >>> 0;
    const random = () => {
      r = (Math.imul(1664525, r) + 1013904223) >>> 0;
      return r / 4294967296;
    };
    const n = options.count,
      centers = new Float32Array(n * 2),
      colors = new Float32Array(n * 3),
      turns = new Float32Array(n),
      seeds = new Float32Array(n),
      ranks = new Float32Array(n);
    const { data, width: w, height: h } = pixels;
    const lum = (x, y) => {
      const i = (Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))) * 4;
      return data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
    };
    const linear = Uint8Array.from({ length: 256 }, (_, i) => i);
    const lut = Array.from(linear, (v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    for (let i = 0; i < n; i++) {
      const x = random(),
        y = random(),
        px = Math.floor(x * (w - 1)),
        py = Math.floor(y * (h - 1)),
        at = (py * w + px) * 4;
      centers.set([x, 1 - y], i * 2);
      const alpha = data[at + 3] / 255;
      colors.set(
        [
          lut[data[at]] * alpha + 0.94 * (1 - alpha),
          lut[data[at + 1]] * alpha + 0.92 * (1 - alpha),
          lut[data[at + 2]] * alpha + 0.87 * (1 - alpha),
        ],
        i * 3,
      );
      const dx = lum(px + 2, py) - lum(px - 2, py),
        dy = lum(px, py + 2) - lum(px, py - 2);
      turns[i] =
        Math.hypot(dx, dy) > 5 ? Math.atan2(-dy, dx) + Math.PI / 2 : Math.sin(x * 8 + y * 5) * 1.4;
      seeds[i] = random();
      ranks[i] = Math.min(0.95, Math.hypot(x - 0.5, y - 0.5) * 0.8 + random() * 0.4);
    }
    const geometry = new T.InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, array, size] of [
      ['center', centers, 2],
      ['ink', colors, 3],
      ['turn', turns, 1],
      ['randomness', seeds, 1],
      ['rank', ranks, 1],
    ])
      geometry.setAttribute(name, new T.InstancedBufferAttribute(array, size));
    geometry.instanceCount = n;
    if (strokes) {
      scene.remove(strokes);
      strokes.geometry.dispose();
    }
    strokes = new T.Mesh(geometry, strokeMaterial);
    strokes.frustumCulled = false;
    strokes.renderOrder = 1;
    scene.add(strokes);
  }
  function setOptions(next) {
    alive();
    const merged = { ...options, ...next };
    for (const key of ['size', 'motion', 'speed', 'original', 'opacity'])
      if (!Number.isFinite(merged[key])) throw new RangeError('Invalid ' + key);
    if (
      !Number.isInteger(merged.count) ||
      merged.count < 1000 ||
      merged.count > 45000 ||
      merged.size < 1 ||
      merged.size > 40 ||
      merged.motion < 0 ||
      merged.motion > 80 ||
      merged.speed < 0 ||
      merged.speed > 3 ||
      merged.original < 0 ||
      merged.original > 1 ||
      merged.opacity < 0 ||
      merged.opacity > 1
    )
      throw new RangeError('Invalid painting options');
    const rebuild = merged.count !== options.count;
    Object.assign(options, merged);
    uniforms.size.value = options.size;
    uniforms.motion.value = options.motion;
    uniforms.original.value = options.original;
    uniforms.opacity.value = options.opacity;
    backdropUniforms.sourceAmount.value = options.opacity < 1 ? 1 : options.original;
    if (rebuild) build();
  }
  setOptions({});
  return {
    version: VERSION,
    setImage(image) {
      alive();
      if (
        !Number.isInteger(image.width) ||
        !Number.isInteger(image.height) ||
        image.width < 1 ||
        image.height < 1 ||
        image.data?.length !== image.width * image.height * 4
      )
        throw new TypeError('Expected RGBA image pixels');
      pixels = { width: image.width, height: image.height, data: new Uint8Array(image.data) };
      texture?.dispose();
      texture = new T.DataTexture(pixels.data, pixels.width, pixels.height, T.RGBAFormat);
      texture.colorSpace = T.SRGBColorSpace;
      texture.flipY = true;
      texture.needsUpdate = true;
      backdropUniforms.image.value = texture;
      backdropUniforms.hasImage.value = true;
      build();
    },
    setOptions,
    setProgress(value) {
      alive();
      if (!Number.isFinite(value) || value < 0 || value > 1)
        throw new RangeError('Progress from 0 to 1');
      uniforms.progress.value = value;
    },
    pointer({ x, y, dx = 0, dy = 0 }) {
      alive();
      if (![x, y, dx, dy].every(Number.isFinite)) throw new RangeError('Invalid pointer');
      uniforms.pointer.value.set(x, 1 - y, dx, -dy);
    },
    step(dt) {
      alive();
      if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Invalid dt');
      time += Math.min(dt, 0.1) * options.speed;
      uniforms.time.value = time;
      const p = uniforms.pointer.value;
      p.z *= Math.exp(-dt * 4);
      p.w *= Math.exp(-dt * 4);
    },
    resize(w, h) {
      alive();
      if (![w, h].every((v) => Number.isFinite(v) && v > 0)) throw new RangeError('Invalid size');
      width = w;
      height = h;
      uniforms.screen.value.set(w, h);
    },
    render(target = null) {
      alive();
      preserve(() => {
        renderer.setRenderTarget(target);
        renderer.setViewport(0, 0, target?.width ?? width, target?.height ?? height);
        renderer.render(scene, camera);
      });
    },
    inspect() {
      alive();
      return {
        loaded: !!pixels,
        count: options.count,
        progress: uniforms.progress.value,
        time,
        textures: renderer.info.memory.textures,
        geometries: renderer.info.memory.geometries,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      texture?.dispose();
      strokes?.geometry.dispose();
      strokeMaterial.dispose();
      brushes.dispose();
      backdropMaterial.dispose();
      backdropGeometry.dispose();
      pixels = null;
    },
  };
}
