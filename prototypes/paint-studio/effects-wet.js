import { createWatercolorStudio } from '../../js/effects/watercolor-studio/index.js';
import { planPicture, samplePicture } from './watercolor-picture.js';

const STEPS = 160;
export async function createWetTrack(
  THREE,
  renderer,
  width,
  height,
  fiberTexture,
) {
  const studio = await createWatercolorStudio({
    THREE,
    renderer,
    width,
    height,
    resolution: 320,
    options: { transparentLayer: true, substeps: 2, fiberTexture },
  });
  let recipe, frame = 0;
  function advance(end) {
    while (frame < end) {
      recipe(frame, stamp);
      studio.step(1 / 60);
      frame++;
    }
  }
  const stamp = (
    x,
    y,
    radius,
    color,
    water = 0.9,
    strength = 0.65,
    tool = 'paint',
    brush = 'organic',
  ) =>
    studio.dab({
      x: x / 960,
      y: y / 600,
      radius: (radius * width) / 960,
      color,
      water,
      strength,
      tool,
      brush,
      seed: (frame * 14621 + Math.round(x * 53 + y * 97)) >>> 0,
    });
  return {
    reset(next) {
      recipe = next;
      frame = 0;
      studio.clear();
      studio.setDrying(1);
    },
    seek(t) {
      const end = Math.floor(t * STEPS);
      if (end < frame) this.reset(recipe);
      advance(end);
      studio.render();
      return renderer.domElement;
    },
    dispose: () => studio.dispose(),
  };
}

export async function createPictureTrack(THREE, renderer, image, card) {
  const response = await fetch(image.src);
  if (!response.ok) throw new Error('Картина для проявления не загрузилась');
  const pixels = await samplePicture(await response.blob());
  const { passes, bounds, reserve } = planPicture(pixels, card.w / 2, card.h / 2);
  const texture = new THREE.DataTexture(reserve, pixels.width, pixels.height, THREE.RedFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const studio = await createWatercolorStudio({
    THREE, renderer, width: 480, height: 300, resolution: 320,
    options: { substeps: 2, stampCapacity: 24 },
  });
  const [left, top, spanX, spanY] = bounds;
  studio.setPictureReserve(texture, [
    (card.x + left * card.w) / 960, (card.y + top * card.h) / 600,
    spanX * card.w / 960, spanY * card.h / 600,
  ]);
  studio.usePictureTones(true);
  const steps = [];
  for (const pass of passes) {
    if (!pass.dabs) {
      for (let i = 0; i < Math.ceil(pass.settle * 30); i++) steps.push({ drying: pass.drying });
      continue;
    }
    for (let i = 0; i < pass.dabs.length; i += 24) {
      const dabs = pass.dabs.slice(i, i + 24).map((dab) => ({
        ...dab,
        x: (card.x + dab.x * card.w) / 960,
        y: (card.y + dab.y * card.h) / 600,
      }));
      steps.push({ drying: pass.drying, dabs });
    }
  }
  let painted = 0;
  return {
    artBounds: bounds,
    seek(progress) {
      const end = Math.floor(progress * steps.length);
      if (end < painted) {
        studio.clear();
        painted = 0;
      }
      while (painted < end) {
        const { drying, dabs } = steps[painted++];
        studio.setDrying(drying * 2);
        for (const dab of dabs ?? []) studio.dab(dab);
        studio.step(1 / 60);
      }
      studio.render();
      return renderer.domElement;
    },
    dispose() {
      studio.dispose();
      texture.dispose();
    },
  };
}
