// @ts-check
// SIKISI · ink-outline — full-screen ink contour in the KEYNLOCK style.
// Source: KEYNLOCK Lair (scenes/lair/src/rendering/scene-outline.js), which came
// from Key Archive and Key Forge. Made game-agnostic: THREE is passed in, colours
// and thresholds are options, the background blur is left to the game.
// Principles and tuning: README.md next to this file.
import { vertexShader, fragmentShader } from './shaders.js';

export const INK_DEFAULTS = Object.freeze({
  color: '#2b241d',        // warm brown-black, not pure black: reads as ink on gouache
  radius: 1.35,            // stroke reach in CSS px (scaled by pixel ratio)
  opacity: .82,
  normalThreshold: .42,    // fold between faces (difference of view normals)
  depthThreshold: .018,    // step in distance, relative to the distance itself
  planeThreshold: .0035,   // small step off a face's plane (a frame 4 cm off a wall)
  fadeNear: 9, fadeFar: 40,// metres: ink softens to 45 % with distance, never to nothing
});

export const INK_QUALITY = Object.freeze({
  high:    { samples: 4, normals: true },
  medium:  { samples: 2, normals: true },
  low:     { samples: 0, normals: false }, // folds then come from depth steps only
});

const GLASS_LAYER = 9;

/**
 * @param {{ THREE: any, renderer: any, scene: any, camera: any, options?: Partial<typeof INK_DEFAULTS>, quality?: keyof typeof INK_QUALITY, composite?: {fragmentShader:string, uniforms:Record<string,any>} }} p
 * @returns render() replaces renderer.render(scene, camera).
 */
export function createInkOutline({ THREE, renderer, scene, camera, options = {}, quality = 'high', composite }) {
  const ink = { ...INK_DEFAULTS, ...options };
  let enabled = true, widthScale = 1, samples = INK_QUALITY[quality].samples, normals = INK_QUALITY[quality].normals;
  let target = null, normalTarget = null;
  const size = new THREE.Vector2();
  const normalMaterial = new THREE.MeshNormalMaterial({side:THREE.DoubleSide});
  const floatTargets=renderer.extensions?.has('EXT_color_buffer_float')??true;
  const clearColor = new THREE.Color();

  // See-through things (glass, glows, flames, dust, userData.atmosphere) stay out of the
  // normal pass — the depth buffer does not hold them either. Re-found once a second.
  let hidden = [], masks = [], hiddenFoundAt = -Infinity;
  const plainRender = THREE.Object3D.prototype.onBeforeRender;
  const isGlass = o => o.isMesh && !o.userData.atmosphere && o.layers.isEnabled(0) && o.onBeforeRender === plainRender &&
    [o.material].flat().some(m => m?.transparent && m.blending === THREE.NormalBlending && m.opacity >= .12 && m.colorWrite !== false);
  const seeThrough = o => o.visible && (o.isPoints || o.isLine || o.isSprite ||
    (o.isMesh && ([o.material].flat().some(m => m?.transparent || m?.depthWrite === false) || o.userData.atmosphere)));
  // Clears normal-buffer alpha where glass / excluded objects are in front → ink there drops to 15 %.
  const alphaMask = new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor,
  });

  const uniforms = {
    tColor: { value: null }, tDepth: { value: null }, tNormal: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) }, uProjectionInverse: { value: new THREE.Matrix4() },
    uViewUp: { value: new THREE.Vector3(0, 1, 0) }, uNear: { value: camera.near }, uFar: { value: camera.far },
    uWidth: { value: ink.radius }, uInk: { value: ink.opacity }, uInkColor: { value: new THREE.Color(ink.color) },
    uNormalThreshold: { value: ink.normalThreshold }, uDepthThreshold: { value: ink.depthThreshold },
    uPlaneThreshold: { value: ink.planeThreshold }, uFadeNear: { value: ink.fadeNear }, uFadeFar: { value: ink.fadeFar },
    uUseNormals: { value: normals ? 1 : 0 },
    ...composite?.uniforms,
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader,
    fragmentShader:composite?.fragmentShader??fragmentShader, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); quad.frustumCulled = false;
  const screen = new THREE.Scene(); screen.add(quad);
  const screenCamera = new THREE.Camera();

  function releaseTargets(){
    target?.depthTexture?.dispose(); target?.dispose(); normalTarget?.dispose();
    target=null;normalTarget=null;
    uniforms.tColor.value=null;uniforms.tDepth.value=null;uniforms.tNormal.value=null;
  }
  function ensureTarget() {
    renderer.getDrawingBufferSize(size);
    const sampleCount=floatTargets?samples:0;
    if(target&&target.width===size.x&&target.height===size.y&&target.samples===sampleCount&&
      Boolean(normalTarget)===normals)return target;
    releaseTargets();
    const type=floatTargets?THREE.HalfFloatType:THREE.UnsignedByteType;
    if(normals)normalTarget=new THREE.WebGLRenderTarget(size.x,size.y,{type});
    const depthTexture=new THREE.DepthTexture(size.x,size.y,floatTargets?THREE.FloatType:THREE.UnsignedIntType);
    target=new THREE.WebGLRenderTarget(size.x,size.y,{samples:sampleCount,type,depthTexture,
      minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
    uniforms.tNormal.value=normalTarget?.texture??target.texture;
    uniforms.tColor.value = target.texture; uniforms.tDepth.value = depthTexture; uniforms.uResolution.value.set(size.x, size.y);
    return target;
  }

  function renderNormals() {
    const now = performance.now();
    if (now - hiddenFoundAt > 1000) {
      hidden=[];masks=[];
      scene.traverseVisible(o=>{
        if(o.isMesh&&(o.userData.excludeFromInk||isGlass(o)))masks.push(o);
        if(seeThrough(o))hidden.push(o);
      });
      hiddenFoundAt=now;
    }
    const shown=hidden.filter(seeThrough);
    for(const o of shown)o.visible=false;
    const { background, overrideMaterial } = scene; const shadows = renderer.shadowMap.autoUpdate;
    renderer.getClearColor(clearColor); const clearAlpha = renderer.getClearAlpha();
    scene.background = null; scene.overrideMaterial = normalMaterial;
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; // colour pass already drew shadows
    renderer.setRenderTarget(normalTarget); renderer.setClearColor(0x8080ff, 1); renderer.clear();
    renderer.render(scene, camera);
    const stats={...renderer.info.render};
    for(const o of shown)o.visible=true;
    const activeMasks=masks.filter(o=>o.visible&&(o.userData.excludeFromInk||isGlass(o)));
    if(activeMasks.length){
      const layers=camera.layers.mask,autoClear=renderer.autoClear;
      const originalMasks=activeMasks.map(o=>o.layers.mask);
      for(const o of activeMasks)o.layers.enable(GLASS_LAYER);
      camera.layers.set(GLASS_LAYER);scene.overrideMaterial=alphaMask;renderer.autoClear=false;
      renderer.render(scene,camera);
      renderer.autoClear=autoClear;camera.layers.mask=layers;
      activeMasks.forEach((o,i)=>{o.layers.mask=originalMasks[i];});
      stats.calls+=renderer.info.render.calls;
      stats.triangles+=renderer.info.render.triangles;
    }
    scene.background=background;scene.overrideMaterial=overrideMaterial;renderer.shadowMap.autoUpdate=shadows;
    renderer.setClearColor(clearColor,clearAlpha);
    return stats;
  }

  /** Optional hook: (frameTexture, depthTexture) => void, e.g. depth blur. Called after the colour pass. */
  let afterColor = null;

  function render() {
    if (!enabled) { renderer.render(scene, camera); return {...renderer.info.render}; }
    const frame = ensureTarget();
    uniforms.uNear.value = camera.near; uniforms.uFar.value = camera.far;
    uniforms.uProjectionInverse.value.copy(camera.projectionMatrixInverse);
    camera.updateMatrixWorld();
    uniforms.uViewUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
    uniforms.uWidth.value = ink.radius * widthScale * Math.max(1, renderer.getPixelRatio());
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(frame); renderer.render(scene, camera);
    const stats={...renderer.info.render};
    const lines=normals?renderNormals():{calls:0,triangles:0};
    afterColor?.(frame.texture, frame.depthTexture);
    renderer.setRenderTarget(previous); renderer.render(screen, screenCamera);
    return {...stats,sceneTriangles:stats.triangles,
      calls:stats.calls+lines.calls+renderer.info.render.calls,
      triangles:stats.triangles+lines.triangles+renderer.info.render.triangles};
  }

  return {
    render,
    setEnabled(v) { enabled = !!v; if(!enabled)releaseTargets(); }, isEnabled: () => enabled,
    /** Stroke width in percent of the default (20–140 % is a good UI range). */
    setWidth(percent) { widthScale = THREE.MathUtils.clamp((Number(percent) || 0) / 100, .3, 2.2); },
    setOptions(next) {
      Object.assign(ink, next);
      uniforms.uInk.value = ink.opacity; uniforms.uInkColor.value.set(ink.color);
      uniforms.uNormalThreshold.value = ink.normalThreshold; uniforms.uDepthThreshold.value = ink.depthThreshold;
      uniforms.uPlaneThreshold.value = ink.planeThreshold; uniforms.uFadeNear.value = ink.fadeNear; uniforms.uFadeFar.value = ink.fadeFar;
    },
    setQuality(level) { const q = typeof level === 'string' ? INK_QUALITY[level] : level; samples = q.samples; normals = !!q.normals; uniforms.uUseNormals.value = normals ? 1 : 0; },
    setAfterColorPass(fn) { afterColor = typeof fn === 'function' ? fn : null; },
    /** Force re-scan of see-through/excluded objects (after adding glass, dust, etc.). */
    refresh() { hiddenFoundAt = -Infinity; },
    dispose() { releaseTargets(); material.dispose(); normalMaterial.dispose(); alphaMask.dispose(); quad.geometry.dispose(); },
  };
}
