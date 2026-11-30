import * as THREE from 'three';
import {
  createSourceDrop,
  createWatercolorSmoke,
  VERSION,
} from '../../js/effects/watercolor-smoke/index.js';
const status = document.querySelector('#status'),
  modeButtons = [...document.querySelectorAll('[data-mode]')],
  trailButton = document.querySelector('#trail');
const verifyMode = new URLSearchParams(location.search).get('verify');
let verification = null;
if (/^capture-(paper|smoke|wash)$/.test(verifyMode || '')) document.body.dataset.capture = verifyMode.slice(8);
const verify = verifyMode !== null;
function setStatus(text) {
  if (status.textContent !== text) status.textContent = text;
}
addEventListener('error', (e) => {
  setStatus(e.message);
});
addEventListener('unhandledrejection', (e) => {
  setStatus(String(e.reason?.message || e.reason));
});
const stage = document.querySelector('#stage'),
  source = document.querySelector('#source');
if (verify) {
  stage.style.width = '1100px';
  stage.style.height = '720px';
}
const renderer = new THREE.WebGLRenderer({
  canvas: stage.querySelector('canvas'),
  antialias: false,
});
renderer.setPixelRatio(1);
const parchment = await new THREE.TextureLoader().loadAsync(
  '../menu-lab/collection/assets/gouache-parchment.webp',
);
parchment.colorSpace = THREE.SRGBColorSpace;
parchment.wrapS = parchment.wrapT = THREE.RepeatWrapping;
let width = stage.clientWidth,
  height = stage.clientHeight,
  previewScale = 2,
  appearance = 'paper',
  loading = false;
let effect = await createWatercolorSmoke({
  THREE,
  renderer,
  width,
  height,
  resolution: 384,
  options: { paperTexture: parchment },
});
const scene = new THREE.Scene(),
  camera = new THREE.OrthographicCamera();
camera.position.z = 1000;
camera.near = 0.1;
camera.far = 2000;
const frameMaterial = new THREE.MeshStandardMaterial({ color: 0xfffbf0, roughness: 1 });
const frameMesh = new THREE.Mesh(new THREE.BoxGeometry(198, 143, 3), frameMaterial);
scene.add(frameMesh);
const material = new THREE.MeshStandardMaterial({
  color: 0x90876e,
  roughness: 0.65,
  metalness: 0.3,
});
const ring = new THREE.Mesh(new THREE.TorusGeometry(36, 9, 10, 48), material),
  bar = new THREE.Mesh(new THREE.BoxGeometry(18, 115, 9), material);
scene.add(ring, bar, new THREE.HemisphereLight(0xfff5df, 0x50485f, 3));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(-200, 200, 600);
scene.add(sun);
let trailEnabled = false,
  lastTrailPoint = null,
  lastTrailTime = 0;
trailButton.onclick = async () => {
  if (loading) return;
  const enabled = !trailEnabled;
  if (enabled && appearance !== 'paper') await select('paper');
  trailEnabled = enabled;
  lastTrailPoint = null;
  syncTrailButton();
};
function syncTrailButton() {
  trailButton.setAttribute('aria-pressed', String(trailEnabled));
  trailButton.textContent = 'След за мышью · ' + (trailEnabled ? 'вкл' : 'выкл');
}
function paintPointer(event) {
  if (drop.active || !trailEnabled || loading || appearance !== 'paper') return;
  if (event.pointerType === 'touch' && event.type === 'pointermove' && !event.buttons) return;
  const now = performance.now(),
    rect = stage.getBoundingClientRect();
  const x = event.clientX - rect.left - stage.clientLeft,
    y = event.clientY - rect.top - stage.clientTop;
  if (x < 0 || y < 0 || x > width || y > height) return;
  const distance = lastTrailPoint
    ? Math.hypot(x - lastTrailPoint.x, y - lastTrailPoint.y)
    : Infinity;
  if (now - lastTrailTime < 45 || distance < 15) return;
  effect.emitSpot({
    x: x / width,
    y: y / height,
    radius: (13 + Math.random() * 16) * Math.min(1.4, previewScale),
  });
  lastTrailPoint = { x, y };
  lastTrailTime = now;
  document.body.dataset.trailSpots = String(Number(document.body.dataset.trailSpots || 0) + 1);
}
stage.addEventListener('pointermove', paintPointer);
stage.addEventListener('pointerdown', paintPointer);
stage.addEventListener('pointerleave', () => {
  lastTrailPoint = null;
});
function layout() {
  width = stage.clientWidth;
  height = stage.clientHeight;
  previewScale = Math.min(2, width / 540);
  renderer.setSize(width, height, false);
  camera.left = -width / 2;
  camera.right = width / 2;
  camera.top = height / 2;
  camera.bottom = -height / 2;
  camera.updateProjectionMatrix();
  ring.position.set(-155 * previewScale, 0, 0);
  bar.position.set(155 * previewScale, 0, 0);
  ring.scale.setScalar(previewScale);
  bar.scale.setScalar(previewScale);
  frameMesh.scale.setScalar(previewScale);
  bar.rotation.z = 0.25;
  stage.style.setProperty('--source-half-height', (143 * previewScale) / 2 + 'px');
  source.style.width = 198 * previewScale + 'px';
  source.style.height = 143 * previewScale + 'px';
  source.style.padding = 9 * previewScale + 'px';
  effect.resize(width, height);
  effect.setObstacles(scene, camera);
}
layout();
let renderAccumulator = 0,
  previous = performance.now();
function emit(seed, impact = 0) {
  const usedSeed = effect.emitRect({
    seed,
    impact,
    x: 0.5,
    y: 0.5,
    width: (198 * previewScale) / width,
    height: (143 * previewScale) / height,
  });
  document.body.dataset.pourSeed = String(usedSeed);
  renderAccumulator = 0;
  verification?.reset();
  delete document.body.dataset.check;
  delete document.body.dataset.complete;
}
async function select(mode) {
  if (loading || appearance === mode) return;
  loading = true;
  modeButtons.forEach((b) => (b.disabled = true));
  try {
    const next = await createWatercolorSmoke({
      THREE,
      renderer,
      width,
      height,
      resolution: 384,
      options: { appearance: mode, paperTexture: parchment },
    });
    effect.dispose();
    effect = next;
    appearance = mode;
    if (mode !== 'paper') {
      trailEnabled = false;
      syncTrailButton();
    }
    lastTrailPoint = null;
    layout();
    emit();
  } finally {
    loading = false;
    modeButtons.forEach((b) => {
      b.disabled = verify;
      b.setAttribute('aria-pressed', String(b.dataset.mode === appearance));
    });
  }
}
const dropButton = document.querySelector('#drop');
function sourcePose(lift, angle, scale) {
  const rise = lift * 85 * Math.min(1, previewScale);
  source.style.transform = `translate(-50%, calc(-50% - ${rise}px)) rotate(${angle}rad) scale(${scale})`;
  source.style.boxShadow = `0 ${7 + lift * 28}px ${24 + lift * 45}px rgba(61,50,69,${0.14 + lift * 0.12})`;
  frameMesh.position.set(0, rise, lift * 90);
  frameMesh.rotation.z = -angle;
  frameMesh.scale.setScalar(previewScale * scale);
}
function syncDropControls() {
  modeButtons.forEach((b) => (b.disabled = verify || loading || drop.active));
  document.querySelector('#emit').disabled = verify || drop.active;
  dropButton.disabled = verify || loading || drop.active;
  trailButton.disabled = verify || drop.active;
}
const drop = createSourceDrop({
  onPose: sourcePose,
  onImpact() {
    effect.setObstacles(scene, camera);
    emit(undefined, 1);
    document.body.dataset.dropImpacts = String(Number(document.body.dataset.dropImpacts || 0) + 1);
    document.body.dataset.dropPhase = 'impact';
  },
  onEnd() {
    effect.setObstacles(scene, camera);
    document.body.dataset.dropPhase = 'settled';
    syncDropControls();
  },
});
dropButton.onclick = () => {
  if (loading || drop.active) return;
  effect.clear();
  document.body.dataset.dropPhase = 'falling';
  drop.play();
  syncDropControls();
};
modeButtons.forEach(
  (b) =>
    (b.onclick = () => {
      if (!drop.active) select(b.dataset.mode);
    }),
);
document.querySelector('#emit').onclick = () => {
  if (!loading) emit();
};
document.querySelector('#clear').onclick = () => {
  if (!loading) {
    drop.cancel();
    syncDropControls();
    document.body.dataset.dropPhase = 'cleared';
    effect.setObstacles(scene, camera);
    effect.clear();
  }
};
addEventListener('resize', () => {
  if (!loading) layout();
});
emit();
let frameId;
function frame(now) {
  frameId = requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.1, (now - previous) / 1000));
  previous = now;
  if ((document.hidden && !verify) || loading || verification?.done) return;
  renderAccumulator += dt;
  if (renderAccumulator + 0.00025 < 1 / 60) return;
  const frameDt = renderAccumulator;
  renderAccumulator = 0;
  drop.step(verify ? 1 / 60 : frameDt);
  verification?.beginFrame();
  effect.step(verify ? 1 / 60 : frameDt);
  effect.render();
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(scene, camera);
  renderer.autoClear = true;
  verification?.endFrame(now);
  setStatus(
    verification
      ? verification.status()
      : `${VERSION} · ${appearance === 'paper' ? 'акварель на бумаге' : 'сравнение режимов'}`,
  );
}
addEventListener('pagehide', () => {
  cancelAnimationFrame(frameId);
  effect.dispose();
  verification?.dispose();
  frameMesh.geometry.dispose();
  frameMaterial.dispose();
  ring.geometry.dispose();
  bar.geometry.dispose();
  material.dispose();
  parchment.dispose();
  renderer.dispose();
});

if (verify) {
  loading = true;
  try {
    const { createVerification } = await import('./verification.js');
    // Programmatic case selection remains available; pointer controls stay disabled.
    loading = false;
    verification = await createVerification({
      mode: verifyMode,
      renderer,
      getEffect: () => effect,
      getAppearance: () => appearance,
      getSize: () => ({ width, height }),
      select,
      emit,
      scene,
      camera,
    });
  } catch (error) {
    document.body.dataset.verificationError = error.message;
    setStatus(error.message);
    loading = true;
  }
  document.querySelectorAll('button').forEach((button) => (button.disabled = true));
}
frameId = requestAnimationFrame(frame);
