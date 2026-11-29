import * as THREE from 'three';
import { createPostEffectCoverageMaterial } from '../../../../core/rendering/post-effect-coverage.js';

export function createForegroundMask(renderer) {
  const scene = new THREE.Scene();
  const entries = new Map();
  const glass = createPostEffectCoverageMaterial(THREE, { glass: true });
  const clearColor = new THREE.Color();
  const frustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  let target = null;
  let nextGlassId = 1;

  function register(source, material = glass) {
    const proxy = new THREE.Mesh(source.geometry, material);
    proxy.matrixAutoUpdate = false;
    proxy.renderOrder = material === glass ? 0 : 1;
    if (material === glass) {
      const id = nextGlassId++ / 255;
      proxy.onBeforeRender = () => {
        glass.uniforms.uGlassId.value = id;
        glass.uniformsNeedUpdate = true;
      };
    }
    scene.add(proxy);
    entries.set(source, proxy);
    return () => {
      scene.remove(proxy);
      entries.delete(source);
    };
  }

  function render(depth, size, camera) {
    if (entries.size === 0) return null;
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection);
    let visible = false;
    for (const [source, proxy] of entries) {
      proxy.matrix.copy(source.matrixWorld);
      proxy.matrixWorld.copy(source.matrixWorld);
      proxy.visible = camera.layers.test(source.layers) && frustum.intersectsObject(proxy);
      for (let parent = source; proxy.visible && parent; parent = parent.parent) proxy.visible = parent.visible;
      if (!proxy.visible) continue;
      proxy.material.uniforms.tOpaqueDepth.value = depth;
      proxy.material.uniforms.uMaskSize.value.copy(size);
      visible = true;
    }
    if (!visible) return null;
    target ??= new THREE.WebGLRenderTarget(size.x, size.y, { depthBuffer: false });
    target.setSize(size.x, size.y);

    const previous = renderer.getRenderTarget();
    const clearAlpha = renderer.getClearAlpha();
    const autoClear = renderer.autoClear;
    renderer.getClearColor(clearColor);
    try {
      renderer.setRenderTarget(target);
      renderer.autoClear = false;
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, false, false);
      renderer.render(scene, camera);
    } finally {
      renderer.autoClear = autoClear;
      renderer.setClearColor(clearColor, clearAlpha);
      renderer.setRenderTarget(previous);
    }
    return target.texture;
  }

  return {
    register, render,
    dispose() { target?.dispose(); glass.dispose(); entries.clear(); scene.clear(); },
  };
}
