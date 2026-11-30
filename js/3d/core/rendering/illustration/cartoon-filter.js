import { drawingVertexShader, createDrawingFragmentShader } from './drawing-shader.js';
import { createGeometryNormalCache } from './normal-cache.js';

/** Optional post-processing. The normal buffer exists only while contours are enabled. */
export function createCartoonFilter({ THREE, renderer, scene, camera, cacheNormals = false, profile = 'city', outlineMask = '' }) {
  const city = profile === 'city' || profile === 'city-map';
  const locks = profile === 'locks';
  const geometryCache = profile === 'workbench' ? createGeometryNormalCache(THREE, scene, camera) : null;
  const drawingFragmentShader = createDrawingFragmentShader(profile, outlineMask);
  const options = {
    toon: false, toonStrength: .8, bands: 4,
    outline: false, outlineStrength: .7, outlineWidth: 1, outlineDepthScale: .012,
  };
  let width = 1, height = 1, resources = null;
  let normalTarget = null, normalMaterial = null;
  const normalView = cacheNormals ? new THREE.Matrix4() : null;
  const normalProjection = cacheNormals ? new THREE.Matrix4() : null;
  let normalsValid = false, normalLayers;
  function invalidateNormals() { normalsValid = false; }

  function enabled() {
    return (options.toon && options.toonStrength > 0) ||
      (options.outline && options.outlineStrength > 0);
  }

  function ensureResources() {
    if (resources) return resources;
    const target = new THREE.WebGLRenderTarget(width, height, {
      depthBuffer: true, stencilBuffer: false,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    const depth = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
    depth.minFilter = THREE.NearestFilter;
    depth.magFilter = THREE.NearestFilter;
    target.depthTexture = depth;
    const uniforms = {
      tColor: { value: target.texture },
      tDepth: { value: depth },
      tNormal: { value: target.texture },
      uTexel: { value: new THREE.Vector2(1 / width, 1 / height) },
      uNear: { value: camera.near },
      uFar: { value: camera.far },
      uOrtho: { value: camera.isOrthographicCamera ? 1 : 0 },
      uToon: { value: 0 },
      uBands: { value: options.bands },
      uOutline: { value: 0 },
      uOutlineWidth: { value: options.outlineWidth },
      uOutlineDepthScale: { value: options.outlineDepthScale },
      uNormalEdges: { value: 1 },
    };
    if (outlineMask) uniforms.uClipToWorld = { value: new THREE.Matrix4() };
    const material = new THREE.ShaderMaterial({
      uniforms, vertexShader: drawingVertexShader,
      fragmentShader: drawingFragmentShader, depthTest: false, depthWrite: false,
      transparent: true,
    });
    const quadGeometry = new THREE.PlaneGeometry(2, 2);
    const quad = new THREE.Mesh(quadGeometry, material);
    quad.frustumCulled = false;
    const screen = new THREE.Scene();
    screen.add(quad);
    resources = { target, uniforms, material, quadGeometry, screen, screenCamera: new THREE.Camera() };
    updateUniforms();
    return resources;
  }

  function releaseNormalTarget() {
    if (normalTarget) normalTarget.dispose();
    if (normalMaterial) normalMaterial.dispose();
    normalTarget = null;
    normalMaterial = null;
    invalidateNormals();
    geometryCache?.invalidate();
    // Keep a complete texture bound even if the outline branch is disabled.
    if (resources) resources.uniforms.tNormal.value = resources.target.texture;
  }

  function ensureNormalTarget() {
    if (!normalTarget) {
      normalTarget = new THREE.WebGLRenderTarget(width, height, {
        depthBuffer: true, stencilBuffer: false,
        minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      });
      normalMaterial = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    }
    resources.uniforms.tNormal.value = normalTarget.texture;
  }

  function updateUniforms() {
    if (!resources) return;
    const u = resources.uniforms;
    u.uToon.value = options.toon ? options.toonStrength : 0;
    u.uBands.value = options.bands;
    u.uOutline.value = options.outline ? options.outlineStrength : 0;
    u.uOutlineWidth.value = options.outlineWidth;
    u.uOutlineDepthScale.value = options.outlineDepthScale;
  }

  function renderNormalBuffer() {
    ensureNormalTarget();
    const previousMaterial = scene.overrideMaterial;
    const shadowMap = renderer.shadowMap, shadowsEnabled = shadowMap?.enabled;
    const scan = geometryCache?.scan();
    if (scan && !scan.dirty) return {calls:0,triangles:0};
    const hidden = scan ? scan.hidden : [];
    // Transparent casings should not cover the internal pins in the normal buffer.
    if (!scan) scene.traverse(object => {
      // Glow sprites are screen-facing transparent quads. The override normal
      // material would turn their entire rectangles opaque and outline them.
      // Keep their soft light only in the color pass.
      if ((city ? (object.userData.atmosphere || object.userData.waterSurface ||
        object.userData.noOutline || object.isSprite) : object.isPoints && object.userData.atmosphere) && object.visible) {
        object.visible = false;
        hidden.push(object);
        return;
      }
      if (!object.isMesh || !object.visible) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      if (materials.some(material => material?.transparent && material.opacity < 1)) {
        object.visible = false;
        hidden.push(object);
      }
    });
    try {
      for (const object of hidden) object.visible = false;
      scene.overrideMaterial = normalMaterial;
      if (locks && shadowMap) shadowMap.enabled = false;
      renderer.setRenderTarget(normalTarget);
      renderer.render(scene, camera);
      geometryCache?.validate();
      if (cacheNormals) {
        normalView.copy(camera.matrixWorldInverse);
        normalProjection.copy(camera.projectionMatrix);
        normalLayers = camera.layers.mask;
        normalsValid = true;
      }
      return { ...renderer.info.render };
    } catch (error) {
      geometryCache?.invalidate();
      throw error;
    } finally {
      if (locks && shadowMap) shadowMap.enabled = shadowsEnabled;
      scene.overrideMaterial = previousMaterial;
      for (const object of hidden) object.visible = true;
    }
  }

  function render({normalEdges=1}={}) {
    if (!enabled()) {
      renderer.render(scene, camera);
      return { ...renderer.info.render };
    }
    if (!city) normalEdges = 1;
    const { target, screen, screenCamera, uniforms } = ensureResources();
    uniforms.uNear.value = camera.near;
    uniforms.uFar.value = camera.far;
    uniforms.uOrtho.value = camera.isOrthographicCamera ? 1 : 0;
    uniforms.uNormalEdges.value = normalEdges;
    if (outlineMask) uniforms.uClipToWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    const previousTarget = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      const frame = { ...renderer.info.render };
      // Static editors can keep the last normal buffer while their camera
      // and drawable geometry stay still. Colour and depth are still fresh.
      const needsNormals = normalEdges > 0 && options.outline && options.outlineStrength > 0 &&
        (!normalsValid || !normalView.equals(camera.matrixWorldInverse) ||
          !normalProjection.equals(camera.projectionMatrix) || normalLayers !== camera.layers.mask);
      const normalFrame = needsNormals ?
        renderNormalBuffer() : { calls: 0, triangles: 0 };
      renderer.setRenderTarget(previousTarget);
      renderer.render(screen, screenCamera);
      return {
        ...frame,
        sceneTriangles: frame.triangles,
        calls: (frame.calls || 0) + (normalFrame.calls || 0) + 1,
        triangles: (frame.triangles || 0) + (normalFrame.triangles || 0) + 2,
      };
    } finally {
      renderer.setRenderTarget(previousTarget);
    }
  }

  function resize(cssWidth, cssHeight, pixelRatio = renderer.getPixelRatio()) {
    const nextWidth = Math.max(1, Math.round(cssWidth * pixelRatio));
    const nextHeight = Math.max(1, Math.round(cssHeight * pixelRatio));
    if (nextWidth === width && nextHeight === height) return;
    width = nextWidth;
    height = nextHeight;
    invalidateNormals();
    geometryCache?.invalidate();
    if (resources) {
      resources.target.setSize(width, height);
      resources.uniforms.uTexel.value.set(1 / width, 1 / height);
    }
    if (normalTarget) normalTarget.setSize(width, height);
  }

  function setOptions(next) {
    for (const key of Object.keys(options)) {
      if (Object.hasOwn(next, key)) options[key] = next[key];
    }
    if (!enabled()) {
      dispose();
    } else {
      ensureResources();
      if (!options.outline || options.outlineStrength <= 0) releaseNormalTarget();
      updateUniforms();
    }
  }

  function dispose() {
    releaseNormalTarget();
    if (!resources) return;
    resources.target.dispose();
    resources.target.depthTexture.dispose();
    resources.material.dispose();
    resources.quadGeometry.dispose();
    resources = null;
  }

  const setEnabled = value => setOptions({toon: !!value, outline: !!value});
  const setOutline = value => setOptions({outlineStrength: Math.max(0, Math.min(1,value))});
  return { render, resize, setOptions, invalidateNormals, setEnabled, setOutline, dispose };
}
