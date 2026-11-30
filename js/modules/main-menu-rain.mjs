import { createWatercolorStudio } from '../effects/watercolor-studio/index.js';
import { drawRainDrop, rainDab } from '../effects/watercolor-rain/index.mjs';

const leftEdge = 0.49;
const frameSeconds = 1 / 60;
const cycleFrames = 390;
const smooth = (v) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

export async function createMenuRain(THREE, renderer, backdrop, colors) {
  const height = 600;
  const width = Math.max(100, Math.round(height * (1 - leftEdge) * backdrop.clientWidth / backdrop.clientHeight));
  const size = Math.min(width, height);
  const paper = await createWatercolorStudio({
    THREE, renderer, width, height, resolution: 192,
    options: { transparentLayer: true, substeps: 2 },
  });
  const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false });
  const surface = document.createElement('canvas');
  surface.hidden = true;
  surface.className = 'mainMenuRainDrops';
  surface.style.left = `${leftEdge * 100}%`;
  surface.width = width;
  surface.height = height;
  const ctx = surface.getContext('2d');
  backdrop.append(surface);

  let drops = [];
  let frame = 0, carry = 0, active = false;
  const stamp = (x, y, radius, color, water, strength, tool = 'paint') => paper.dab({
    x: x / width, y: y / height, radius, color, water, strength, tool,
    seed: (Math.round(x * 1123 + y * 1529) + frame * 1399) >>> 0,
  });

  function stop() {
    active = false;
    surface.hidden = true;
    ctx.clearRect(0, 0, width, height);
  }

  return {
    get active() { return active; },
    start() {
      paper.clear();
      frame = carry = 0;
      active = true;
      surface.hidden = false;
      drops = Array.from({ length: 34 }, (_, i) => ({
        x: width * (0.08 + 0.86 * Math.random()),
        y: height * (0.065 + 0.88 * Math.random()),
        radius: size * (0.105 + 0.095 * Math.random()),
        size: 3.1 + 4.8 * Math.random(),
        duration: 0.10 + 0.065 * Math.random(),
        impact: 74 + i * 5 + Math.floor(5 * Math.random()),
      }));
      for (const [x, y, color] of [
        [0.37, 0.14, 0], [0.70, 0.22, 5], [0.46, 0.35, 1],
        [0.77, 0.43, 0], [0.28, 0.49, 5], [0.57, 0.62, 2],
        [0.80, 0.73, 3], [0.36, 0.83, 1], [0.65, 0.92, 4],
      ]) {
        for (let i = 0; i < 3; i++) {
          stamp(width * (x + (Math.random() - 0.5) * 0.13),
            height * (y + (Math.random() - 0.5) * 0.12),
            size * (0.18 + 0.10 * Math.random()), colors[color], 1.22, 0.74);
        }
      }
    },
    step(dt, canvas) {
      carry += dt;
      let changed = false;
      while (carry >= frameSeconds) {
        carry -= frameSeconds;
        frame++;
        for (const drop of drops) rainDab(drop, frame - drop.impact, colors[0], stamp);
        if (frame < 274) {
          paper.step(frameSeconds);
          changed = true;
        }
      }
      if (frame >= cycleFrames) {
        stop();
        return;
      }
      if (changed) paper.render(target);
      const time = frame + carry / frameSeconds;
      ctx.clearRect(0, 0, width, height);
      for (const drop of drops) drawRainDrop(ctx, drop, (time - drop.impact) / 200);
      const rect = backdrop.getBoundingClientRect();
      const field = canvas.getBoundingClientRect();
      return {
        texture: target.texture,
        bounds: [
          (rect.left + rect.width * leftEdge - field.left) / field.width,
          (field.bottom - rect.bottom) / field.height,
          rect.width * (1 - leftEdge) / field.width,
          rect.height / field.height,
        ],
        opacity: 0.88 * smooth(frame / 44) * smooth((cycleFrames - frame) / 92),
      };
    },
    stop,
    dispose() {
      stop();
      surface.remove();
      paper.dispose();
      target.dispose();
    },
  };
}
