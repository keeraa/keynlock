// @ts-check
import * as THREE from 'three';
import { createForegroundMask } from './foreground-mask.js';
import { createDepthBlur, DEPTH_BLUR_GLSL } from '../../../../core/rendering/depth-blur.js';

// The Lair's ink outline, ported from the Key Archive's full-screen contour
// (key-archive/dist/js/scene-outline.js, itself from Key Forge). One pass over
// the frame's depth draws silhouettes and folds of every visible opaque
// object (room, Atelier, lab, frames, easels) with no hulls, no per-object
// draw calls and nothing to fall behind when furniture moves or resizes.
//
// Like the Archive, normals come from a second pass that draws the opaque
// scene with MeshNormalMaterial: true per-face normals make straight folds
// (frame sides, easel legs) straight lines. It roughly doubles the draw
// calls of a frame; normals rebuilt from depth were cheaper but jagged.

const INK = Object.freeze({ color: '#2b241d', radius: 1.35, opacity: .82, normalThreshold: .42, depthThreshold: .018, planeThreshold: .0035 });
const daylightMist = new THREE.Color('#ecd9b8');
const moonlightMist = new THREE.Color('#8ca4c0');

const vertexShader = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const fragmentShader = /* glsl */`
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tNormal;
  uniform vec2 uResolution;
  uniform mat4 uProjectionInverse;
  uniform vec3 uViewUp;
  uniform float uNear, uFar, uWidth, uInk, uNormalThreshold, uDepthThreshold, uPlaneThreshold, uFadeNear, uFadeFar, uUseNormals;
  uniform vec3 uInkColor;
  uniform vec3 uMistTint;
  uniform float uMist, uMistNight;
  uniform sampler2D tBlur, tForegroundMask;
  uniform float uHasForegroundMask;
  uniform float uBlur, uBlurFocus, uBlurNear, uBlurFar;
  varying vec2 vUv;
  ${DEPTH_BLUR_GLSL}

  float rawDepth(vec2 uv) { return texture2D(tDepth, uv).r; }
  vec3 viewPosition(vec2 uv, float depth) {
    vec4 view = uProjectionInverse * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    return view.xyz / view.w;
  }
  float occupied(float depth) { return 1.0 - step(0.99995, depth); }
  float viewDistance(float depth) { return (uNear * uFar) / max(.0001, uFar - depth * (uFar - uNear)); }
  // View-space normal from the normal pass (MeshNormalMaterial packs it 0..1).
  // Without the normal pass (low quality) every face reads as facing the
  // camera: folds then come only from depth steps.
  vec3 normalAt(vec2 uv) {
    return uUseNormals > .5 ? normalize(texture2D(tNormal, uv).rgb * 2.0 - 1.0) : vec3(0.0, 0.0, 1.0);
  }

  float closestInkDepth;
  float edgeAt(vec2 direction, float depth, float distance, vec3 normal, float here) {
    vec2 uv = clamp(vUv + direction * uWidth / uResolution, vec2(.001), vec2(.999));
    float neighborDepth = rawDepth(uv);
    closestInkDepth = min(closestInkDepth, neighborDepth);
    float there = occupied(neighborDepth);
    float silhouette = abs(here - there);
    float neighborDistance = viewDistance(neighborDepth);
    // A step in distance, relative to how far away it is.
    float jump = abs(distance - neighborDistance) / max(.05, min(distance, neighborDistance));
    float crease = 0.0;
    vec3 neighborNormal = normal;
    if (here > .5 && there > .5) {
      neighborNormal = normalAt(uv);
      // A small step off this face's plane: a frame's 4 cm off the wall. Measured
      // against the plane (real normals), so a wall seen at a slant is no step.
      float planeGap = uUseNormals > .5
        ? abs(dot(viewPosition(uv, neighborDepth) - viewPosition(vUv, depth), normal)) / max(.05, distance)
        : 0.0;
      crease = max(max(
        smoothstep(uNormalThreshold, uNormalThreshold + .15, length(normal - neighborNormal)),
        smoothstep(uDepthThreshold, uDepthThreshold * 1.8, jump)),
        smoothstep(uPlaneThreshold, uPlaneThreshold * 1.8, planeGap));
      // Floor boards, table tops and papers: two upward faces with only a small
      // step between them (plank seams, ruled lines) get no ink. A real drop,
      // like a table top over the floor, keeps it.
      float upward = uUseNormals * smoothstep(.82, .94, dot(normal, uViewUp)) * smoothstep(.82, .94, dot(neighborNormal, uViewUp));
      crease *= 1.0 - upward * (1.0 - smoothstep(.06, .14, jump));
    }
    // Ink goes on the farther surface, outside the nearer silhouette. Along a
    // fold (no real depth step) it goes on the face turned further from the
    // camera (smaller view-space normal z): one side, the same along the edge.
    float relative = (distance - neighborDistance) / max(.05, distance);
    float farther = smoothstep(-uDepthThreshold * .12, uDepthThreshold * .12, relative);
    float decisive = smoothstep(uDepthThreshold * .6, uDepthThreshold * 1.6, jump);
    float oblique = smoothstep(-.02, .02, neighborNormal.z - normal.z);
    float outside = mix(farther, mix(oblique, farther, decisive), here * there);
    return max(silhouette, crease) * outside;
  }

  float inkEdge() {
    float depth = rawDepth(vUv);
    float here = occupied(depth);
    closestInkDepth = depth;
    float distance = viewDistance(depth);
    vec3 normal = here > .5 ? normalAt(vUv) : vec3(0.0, 0.0, 1.0);
    vec4 cardinal = vec4(
      edgeAt(vec2( 1.0,  0.0), depth, distance, normal, here), edgeAt(vec2(-1.0,  0.0), depth, distance, normal, here),
      edgeAt(vec2( 0.0,  1.0), depth, distance, normal, here), edgeAt(vec2( 0.0, -1.0), depth, distance, normal, here));
    vec4 diagonal = vec4(
      edgeAt(vec2( .7,  .7), depth, distance, normal, here), edgeAt(vec2(-.7,  .7), depth, distance, normal, here),
      edgeAt(vec2( .7, -.7), depth, distance, normal, here), edgeAt(vec2(-.7, -.7), depth, distance, normal, here));
    vec4 peaks = max(cardinal, diagonal);
    float peak = max(max(peaks.x, peaks.y), max(peaks.z, peaks.w));
    // Agreement across directions makes the solid stroke; one tap a soft fringe.
    float support = dot(cardinal, vec4(1.0)) + dot(diagonal, vec4(.8));
    float outline = mix(peak, smoothstep(0.0, 2.6, support), .72);
    return outline * mix(1.0, .45, smoothstep(uFadeNear, uFadeFar, viewDistance(closestInkDepth)));
  }

  float glassBoundary(vec2 offset, float glassId) {
    return step(.5 / 255.0, abs(texture2D(tForegroundMask, vUv + offset).r - glassId));
  }

  float glassEdge(vec4 mask) {
    if (mask.r < .5 / 255.0) return 0.0;
    // Draw on the inside of the depth-tested glass silhouette. Different
    // vessel IDs also preserve the edge of a front vessel over a back one.
    vec2 d = max(1.0, uWidth * .8) / uResolution;
    float edge = glassBoundary(vec2(d.x, 0.0), mask.r) + glassBoundary(vec2(-d.x, 0.0), mask.r)
      + glassBoundary(vec2(0.0, d.y), mask.r) + glassBoundary(vec2(0.0, -d.y), mask.r);
    return .86 * uInk * smoothstep(0.0, 1.35, edge) * (1.0 - mask.g);
  }

  void main() {
    vec4 color = texture2D(tColor, vUv);
    vec4 mask = uHasForegroundMask > .5 ? texture2D(tForegroundMask, vUv) : vec4(0.0);
    float foreground = mask.a;
    float ink = uInk > 0.0 && foreground < 1.0 ? inkEdge() * uInk * (1.0 - foreground) : 0.0;
    // The background blur (the open lab): the room behind softens, and so do its lines.
    if (uBlur > 0.0) {
      float background = uBlur * (1.0 - foreground) *
        keynlockBackgroundMask(viewDistance(rawDepth(vUv)), uBlurFocus, uBlurNear, uBlurFar);
      color.rgb = keynlockDepthBlur(color.rgb, tBlur, vUv, background);
      ink *= 1.0 - .6 * background;
    }
    // Window haze lightens the paint underneath the ink. Keep the existing
    // highlights and use the same frame composite as the outlines.
    if (uMist > 0.0) {
      float luminance = dot(color.rgb, vec3(.2126, .7152, .0722));
      float haze = uMist * mix(1.0, .48, uMistNight) * (1.0 - smoothstep(.28, 1.10, luminance));
      color.rgb = mix(color.rgb, uMistTint, haze);
    }
    ink = max(ink, glassEdge(mask));
    gl_FragColor = vec4(mix(color.rgb, uInkColor, clamp(ink, 0.0, 1.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Renders the scene through the outline: render() replaces renderer.render(scene, camera). */
export function createSceneOutline({ renderer, scene, camera }) {
  let enabled = true, widthScale = 1, samples = 4, normals = true;
  let target = null, normalTarget = null;
  const transparentInk = new Set();
  const foregroundMask = createForegroundMask(renderer);
  const size = new THREE.Vector2();
  const normalMaterial = new THREE.MeshNormalMaterial();
  const clearColor = new THREE.Color();
  // See-through things (glass, glows, flames, dust) stay out of the normal
  // pass: the depth buffer does not hold them either. Found again each second.
  let hidden = [], hiddenFoundAt = -Infinity;
  const seeThrough = object => object.isPoints || object.isLine || object.isSprite ||
    (object.isMesh && ([object.material].flat().some(material => material?.transparent || material?.depthWrite === false) ||
      object.userData.atmosphere));
  const uniforms = {
    tColor: { value: null }, tDepth: { value: null }, tNormal: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uProjectionInverse: { value: new THREE.Matrix4() },
    uViewUp: { value: new THREE.Vector3(0, 1, 0) },
    uNear: { value: camera.near }, uFar: { value: camera.far },
    uWidth: { value: /** @type {number} */ (INK.radius) }, uInk: { value: /** @type {number} */ (INK.opacity) },
    uInkColor: { value: new THREE.Color(INK.color) },
    uNormalThreshold: { value: INK.normalThreshold }, uDepthThreshold: { value: INK.depthThreshold },
    uPlaneThreshold: { value: INK.planeThreshold },
    // The room is large: ink fades a little with distance, not to nothing.
    uFadeNear: { value: 9 }, uFadeFar: { value: 40 },
    uMist: { value: 0 }, uMistTint: { value: daylightMist.clone() }, uMistNight: { value: 0 },
    uUseNormals: { value: 1 },
    tForegroundMask: { value: null }, uHasForegroundMask: { value: 0 },
    tBlur: { value: null }, uBlur: { value: 0 }, uBlurFocus: { value: 0 }, uBlurNear: { value: 1 }, uBlurFar: { value: 3 },
  };
  /** @type {ReturnType<typeof createDepthBlur> | null} */
  let depthBlur = null;
  /** @type {null | (() => { amount: number, focus: number, radius: number, near: number, far: number })} */
  let blurPass = null;
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const screen = new THREE.Scene();
  screen.add(quad);
  const screenCamera = new THREE.Camera();

  function ensureTarget() {
    renderer.getDrawingBufferSize(size);
    if (target && target.width === size.x && target.height === size.y && target.samples === samples) return target;
    target?.depthTexture?.dispose();
    target?.dispose();
    // 32-bit float depth for steady distance steps.
    const depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.FloatType);
    target = new THREE.WebGLRenderTarget(size.x, size.y, {
      samples, type: THREE.HalfFloatType, depthTexture,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    uniforms.tColor.value = target.texture;
    uniforms.tDepth.value = depthTexture;
    uniforms.uResolution.value.set(size.x, size.y);
    return target;
  }

  function releaseNormalTarget() {
    normalTarget?.dispose();
    normalTarget = null;
    uniforms.tNormal.value = null;
  }

  function ensureNormalTarget() {
    if (normalTarget?.width === size.x && normalTarget.height === size.y) return normalTarget;
    releaseNormalTarget();
    normalTarget = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType });
    uniforms.tNormal.value = normalTarget.texture;
    return normalTarget;
  }

  function renderNormals() {
    const buffer = ensureNormalTarget();
    const now = performance.now();
    if (now - hiddenFoundAt > 1000) {
      hidden = [];
      // Include transparent meshes that become visible as the camera moves.
      scene.traverse(object => {
        if (!seeThrough(object)) return;
        hidden.push(object);
      });
      hiddenFoundAt = now;
    }
    const shown = hidden.filter(object => object.visible);
    const { background, overrideMaterial } = scene;
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.getClearColor(clearColor);
    const clearAlpha = renderer.getClearAlpha();
    try {
      for (const object of shown) object.visible = false;
      scene.background = null;
      scene.overrideMaterial = normalMaterial;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false; // The colour pass has drawn the shadows.
      renderer.setRenderTarget(buffer);
      renderer.setClearColor(0x8080ff, 1);
      renderer.clear();
      renderer.render(scene, camera);
    } finally {
      for (const object of shown) object.visible = true;
      scene.background = background;
      scene.overrideMaterial = overrideMaterial;
      renderer.shadowMap.autoUpdate = shadows;
      renderer.setClearColor(clearColor, clearAlpha);
    }
  }

  function sceneTarget() {
    return enabled || uniforms.uMist.value !== 0 ? ensureTarget() : null;
  }

  function compileScene() {
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(sceneTarget());
      return renderer.compileAsync(scene, camera);
    } finally {
      renderer.setRenderTarget(previous);
    }
  }

  function inkStyle() {
    return { enabled, width: widthScale, color: uniforms.uInkColor.value };
  }

  function applyInkStyle() {
    const style = inkStyle();
    for (const ink of transparentInk) ink.setStyle(style);
  }

  function registerTransparentInk(ink) {
    transparentInk.add(ink);
    ink.setStyle(inkStyle());
    return () => { transparentInk.delete(ink); };
  }

  function render() {
    const frame = sceneTarget();
    if (!frame) { renderer.render(scene, camera); return; }
    uniforms.uNear.value = camera.near;
    uniforms.uFar.value = camera.far;
    uniforms.uProjectionInverse.value.copy(camera.projectionMatrixInverse);
    camera.updateMatrixWorld();
    if (enabled) for (const ink of transparentInk) ink.updateCamera(camera);
    uniforms.uViewUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
    uniforms.uWidth.value = INK.radius * widthScale * Math.max(1, renderer.getPixelRatio());
    uniforms.uInk.value = enabled ? INK.opacity : 0;
    const useNormals = enabled && normals;
    uniforms.uUseNormals.value = useNormals ? 1 : 0;
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(frame);
      renderer.render(scene, camera);
      if (useNormals) renderNormals();
      const mask = enabled ? foregroundMask.render(frame.depthTexture, size, camera) : null;
      uniforms.tForegroundMask.value = mask;
      uniforms.uHasForegroundMask.value = mask ? 1 : 0;
      const blur = enabled ? blurPass?.() : null;
      uniforms.uBlur.value = blur?.amount ?? 0;
      if (blur && blur.amount > 0) {
        depthBlur ??= createDepthBlur({ THREE, renderer });
        depthBlur.setSize(size.x, size.y);
        depthBlur.render({ color: frame.texture, depth: frame.depthTexture, camera, sharpMask: mask, ...blur });
        uniforms.tBlur.value = depthBlur.texture;
        uniforms.uBlurFocus.value = blur.focus;
        uniforms.uBlurNear.value = blur.near;
        uniforms.uBlurFar.value = blur.far;
      }
    } finally {
      renderer.setRenderTarget(previous);
    }
    renderer.render(screen, screenCamera);
  }

  return {
    render, compileScene, registerTransparentInk, registerPostEffectMask: foregroundMask.register,
    setEnabled(value) {
      if (enabled === Boolean(value)) return;
      enabled = Boolean(value);
      if (!enabled) releaseNormalTarget();
      applyInkStyle();
    },
    /** The visual panel's 20–140 % stroke width. */
    setWidth(percent) {
      const scale = THREE.MathUtils.clamp((Number(percent) || 0) / 65, .3, 2.2);
      if (scale === widthScale) return;
      widthScale = scale;
      applyInkStyle();
    },
    /** A subtle screen-wide lift, controlled independently of window light and ink. */
    setMist(percent) { uniforms.uMist.value = THREE.MathUtils.clamp(percent / 100, 0, 1) * .26; },
    setMistNight(night) {
      uniforms.uMistNight.value = night;
      uniforms.uMistTint.value.lerpColors(daylightMist, moonlightMist, night);
    },
    isEnabled: () => enabled,
    /** Background blur by depth, read each frame from `pass` (null: none). */
    setBackgroundBlur(pass) { blurPass = typeof pass === 'function' ? pass : null; },
    isBackgroundBlurred: () => enabled && uniforms.uBlur.value > 0,
    /** Quality level (rendering/quality.js): MSAA samples and the normal pass. */
    setQuality(options) {
      samples = options.samples;
      normals = Boolean(options.normals);
      if (!normals) releaseNormalTarget();
    },
    dispose() {
      target?.depthTexture?.dispose(); target?.dispose(); releaseNormalTarget();
      foregroundMask.dispose(); depthBlur?.dispose(); material.dispose(); normalMaterial.dispose(); quad.geometry.dispose();
    },
  };
}
