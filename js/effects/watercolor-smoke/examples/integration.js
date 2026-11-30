import { createWatercolorEffect, createSourceDrop } from '../index.js';

/** Caller supplies its Three namespace and calls update/draw from its own frame loop. */
export async function mountWatercolor({
  THREE,
  renderer,
  width,
  height,
  obstacles,
  camera,
  paperTexture,
  onPose,
}) {
  const paint = await createWatercolorEffect({
    THREE,
    renderer,
    width,
    height,
    resolution: 384,
    options: { appearance: 'paper', paperTexture },
  });
  const source = { x: 0.5, y: 0.5, width: 0.36, height: 0.4 };
  paint.setObstacles(obstacles, camera);
  const drop = createSourceDrop({
    onPose,
    onImpact() {
      paint.setObstacles(obstacles, camera);
      paint.emitRect({ ...source, impact: 1 });
    },
  });
  return {
    pour() {
      paint.emitRect(source);
    },
    drop() {
      paint.clear();
      drop.play();
    },
    clear() {
      drop.cancel();
      paint.clear();
    },
    update(dt) {
      drop.step(dt);
      paint.step(dt);
    },
    draw(target = null) {
      paint.render(target);
    },
    resize(w, h) {
      paint.resize(w, h);
      paint.setObstacles(obstacles, camera);
    },
    dispose() {
      drop.cancel();
      paint.dispose();
    },
  };
}
