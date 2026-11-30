import { DataTexture, RedFormat } from 'three';
import { planPicture } from './watercolor-picture.js';

export async function verifyWatercolor(studio, renderer) {
  const checks = [];
  const check = (name, passed, detail) => checks.push({ name, passed, detail });
  studio.clear();
  studio.setDrying(1);
  for (let i = 0; i < 8; i++)
    studio.dab({
      x: 0.35 + i * 0.035,
      y: 0.5,
      radius: 50,
      color: i < 4 ? '#4b91c6' : '#cc6389',
      water: 1.2,
      strength: 0.7,
      seed: 100 + i,
    });
  for (let i = 0; i < 150; i++) studio.step(1 / 60);
  const wet = studio.inspect();
  check('paint is deposited', wet.mass > 0 && wet.fixedMass > 0 && wet.mobileMass > 0, wet);
  studio.setDrying(35);
  for (let i = 0; i < 180; i++) studio.step(1 / 60);
  const dry = studio.inspect();
  check(
    'water evaporates and pigment binds',
    dry.water < wet.water * 0.01 &&
      dry.mobileMass < wet.mobileMass * 0.05 &&
      dry.fixedMass > wet.fixedMass,
    dry,
  );
  studio.setDrying(0);
  for (let i = 0; i < 8; i++)
    studio.dab({
      x: 0.35 + i * 0.035,
      y: 0.5,
      radius: 60,
      tool: 'water',
      water: 1.7,
      seed: 200 + i,
    });
  for (let i = 0; i < 45; i++) studio.step(1 / 60);
  const rewet = studio.inspect();
  check(
    'clean water mobilizes dry pigment',
    rewet.mobileMass > dry.mobileMass + 1 &&
      rewet.fixedMass < dry.fixedMass &&
      rewet.water > dry.water,
    rewet,
  );
  check('rewetting does not add pigment', Math.abs(rewet.mass - dry.mass) / dry.mass < 0.08, {
    before: dry.mass,
    after: rewet.mass,
  });
  check(
    'finite fields',
    [wet, dry, rewet].every((f) => f.nonFinite === 0),
  );
  studio.render();
  const memory = { ...renderer.info.memory };
  studio.clear();
  check('clear empties pigment', studio.inspect().mass === 0);
  studio.dab({
    x: 0.45,
    y: 0.45,
    radius: 80,
    color: '#4b91c6',
    water: 1.2,
    strength: 0.7,
    seed: 333,
  });
  studio.step(1 / 60);
  studio.render();
  check(
    'clear and repaint do not allocate textures',
    renderer.info.memory.textures === memory.textures,
  );
  function replay(dt, frames) {
    studio.clear();
    for (let i = 0; i < 8; i++)
      studio.dab({
        x: 0.3 + i * 0.04,
        y: 0.5,
        radius: 40,
        color: '#4b91c6',
        water: 1,
        strength: 0.5,
        seed: 300 + i,
      });
    studio.step(0);
    const queued = studio.inspect().queued;
    for (let i = 0; i < frames; i++) studio.step(dt);
    const field = studio.inspect();
    return {
      queued,
      signature: JSON.stringify([field.mass, field.mobileMass, field.fixedMass, field.water]),
    };
  }
  const sixty = replay(1 / 60, 60),
    oneTwenty = replay(1 / 120, 120);
  check('zero dt keeps every brush stamp queued', sixty.queued === 8 && oneTwenty.queued === 8);
  check('120 Hz and 60 Hz preserve the same paint', sixty.signature === oneTwenty.signature);
  const reserve = new DataTexture(
    Uint8Array.of(255, 255, 0, 0), 2, 2, RedFormat,
  );
  reserve.needsUpdate = true;
  const highlightDab = {
    x: 0.5, y: 0.28, radius: 12, water: 0.7, color: '#4b91c6', seed: 416,
  };
  studio.clear();
  studio.setPictureReserve(reserve, [0.15, 0.15, 0.7, 0.7]);
  studio.dab(highlightDab);
  studio.step(1 / 60);
  const reserved = studio.inspect();
  studio.setPictureReserve(null);
  reserve.dispose();
  studio.dab(highlightDab);
  studio.step(1 / 60);
  check(
    'picture reserve preserves top highlights and releases them for manual paint',
    reserved.mass === 0 && reserved.water > 0 && studio.inspect().mass > 0,
  );
  function testImage(width, height, pixel) {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++)
      data.set(pixel(i % width, Math.floor(i / width)), 4 * i);
    return { data, width, height };
  }
  const diagonal = testImage(80, 80, (x, y) =>
    Math.abs(x - y) < 9 ? [82, 125, 172, 255] : [255, 255, 255, 255],
  );
  const washes = planPicture(diagonal, 600, 450).passes[0].dabs
    .filter(({ brush }) => brush === 'pool');
  check(
    'broad washes follow a diagonal region at varied angles and sizes',
    washes.length > 10 &&
      washes.filter(({ angle }) => Math.abs(Math.sin(2 * angle)) > 0.85).length >
        washes.length * 0.6 &&
      Math.max(...washes.map(({ radius }) => radius)) >
        1.6 * Math.min(...washes.map(({ radius }) => radius)),
  );
  const base = testImage(60, 36, (x) => [60 + x * 2, 90 + x * 1.5, 155 - x, 255]);
  const gradient = planPicture(base, 600, 450);
  const sharp = testImage(60, 36, (x) => x < 30 ? [74, 152, 74, 255] : [152, 125, 112, 255]);
  const hardEdge = planPicture(sharp, 600, 450);
  const mist = gradient.passes[1];
  check(
    'picture mist softens gradients between paint and drying passes',
    mist?.dabs?.length > 0 &&
      mist.dabs.every(({ tool }) => tool === 'water') &&
      gradient.passes.findIndex(({ settle }) => settle > 0) > 1,
  );
  const flatMist = hardEdge.passes.find(({ title }) => title === 'Увлажняем однотонные заливки');
  check(
    'light water mist stays inside uniform washes and away from the sharp seam',
    flatMist?.dabs.length > 0 &&
      flatMist.dabs.every(({ x, tool, water }) =>
        tool === 'water' && water < 0.23 && Math.abs(x - 0.5) > 0.015,
      ) &&
      !hardEdge.passes.some(({ title }) => title === 'Смягчаем переходы туманом'),
  );
  const rim = gradient.passes.at(-2)?.dabs ?? [];
  const [left, top, spanX, spanY] = gradient.bounds;
  check(
    'the last paint pass leaves a few drops on the margins',
    rim.length >= 8 && rim.length <= 36 &&
      rim.every(({ brush, x, y }) => brush === 'drop' && x >= 0 && x <= 1 && y >= 0 && y <= 1) &&
      rim.some(({ x }) => x < left) &&
      rim.some(({ x }) => x > left + spanX) &&
      rim.some(({ y }) => y < top) &&
      rim.some(({ y }) => y > top + spanY),
  );
  const radii = rim.map(({ radius }) => radius);
  const reaches = rim.map(({ x, y }) =>
    Math.max((left - x) * 600, (x - left - spanX) * 600,
      (top - y) * 450, (y - top - spanY) * 450),
  );
  check(
    'margin splashes vary in size and distance from the composition',
    Math.max(...radii) > 2.5 * Math.min(...radii) &&
      reaches.some((reach) => reach > 10) && reaches.some((reach) => reach < 3),
  );
  const patch = testImage(75, 64, (x, y) => {
    if (x < 14 || x >= 59 || y < 12 || y >= 52) return [255, 255, 255, 255];
    const tone = Math.sin((x + y) * 0.74) * 10;
    return [112 + tone, 132 + tone, 153 + tone, 255];
  });
  const textured = planPicture(patch, 600, 450);
  const [patchLeft, patchTop, patchWidth, patchHeight] = textured.bounds;
  const texture = textured.passes.at(-3)?.dabs ?? [];
  check(
    'texture droplets land inside the painted patch in local tones',
    texture.length > 0 && texture.every(({ x, y, brush, strength }) => {
      const px = (x - patchLeft) * patch.width / patchWidth;
      const py = (y - patchTop) * patch.height / patchHeight;
      return brush === 'drop' && strength < 0.5 && px > 14 && px < 59 && py > 12 && py < 52;
    }),
  );
  const fine = testImage(120, 72, (x, y) =>
    y === 35 && x >= 29 && x < 91 ? [35, 55, 85, 255] : [144, 165, 150, 255],
  );
  const traced = planPicture({ ...base, fine }, 600, 450);
  const lines = traced.passes.flatMap(({ dabs }) =>
    dabs?.filter(({ brush }) => brush === 'line') ?? [],
  );
  check(
    'fine ridges become strokes along the source direction',
    lines.length > 0 && lines.every(({ angle, breadth }) =>
      Math.abs(Math.sin(angle)) < 0.15 && breadth < 0.6,
    ),
  );
  studio.clear();
  studio.dab(highlightDab);
  studio.clearPendingDabs();
  studio.step(1 / 60);
  check('stopping auto paint discards queued marks', studio.inspect().mass === 0);
  return { passed: checks.every((c) => c.passed), checks };
}
export async function verifyLiving(effect, renderer) {
  const checks = [];
  const check = (name, passed, detail) => checks.push({ name, passed, detail });
  effect.render();
  const baseline = { ...renderer.info.memory };
  const read = () => {
    const gl = renderer.getContext(),
      w = renderer.domElement.width,
      h = renderer.domElement.height,
      data = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return data;
  };
  effect.setProgress(0);
  effect.render();
  const blank = read();
  effect.setProgress(1);
  effect.render();
  const painted = read();
  effect.setOptions({ original: 1 });
  effect.render();
  const source = read();
  effect.setOptions({ original: 0, opacity: 0.5 });
  effect.setProgress(0);
  effect.render();
  const underlay = read();
  check(
    'partially transparent strokes use the full source as the backdrop',
    underlay.every((value, i) => value === source[i]),
  );
  effect.setProgress(1);
  effect.setOptions({ opacity: 0 });
  effect.render();
  const transparent = read();
  check(
    'fully transparent strokes reveal the opaque source',
    transparent.every((value, i) => value === source[i] && (i % 4 !== 3 || value === 255)),
  );
  effect.setOptions({ opacity: 1 });

  let changed = 0;
  for (let i = 0; i < blank.length; i += 4)
    if (
      Math.abs(blank[i] - painted[i]) +
        Math.abs(blank[i + 1] - painted[i + 1]) +
        Math.abs(blank[i + 2] - painted[i + 2]) >
      20
    )
      changed++;
  check('reveal changes paper into image', changed > 1000, { pixels: changed });
  effect.step(1);
  effect.render();
  const moved = read();
  let motion = 0;
  for (let i = 0; i < moved.length; i += 4) if (moved[i] !== painted[i]) motion++;
  check('strokes move over time', motion > 1000, { pixels: motion });
  for (const count of [8000, 12000, 22000]) {
    effect.setOptions({ count });
    effect.render();
  }
  check(
    'stroke rebuild releases geometry',
    renderer.info.memory.geometries === baseline.geometries,
    { baseline, after: { ...renderer.info.memory } },
  );
  const data = new Uint8Array(32 * 24 * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 200;
    data[i + 1] = 80;
    data[i + 2] = 100;
    data[i + 3] = 255;
  }
  for (let i = 0; i < 3; i++) {
    effect.setImage({ data, width: 32, height: 24 });
    effect.render();
  }
  check(
    'image replacement releases textures',
    renderer.info.memory.textures === baseline.textures,
    { baseline, after: { ...renderer.info.memory } },
  );
  check('image is ready', effect.inspect().loaded);
  return { passed: checks.every((c) => c.passed), checks };
}
