import * as THREE from 'three';
import { createRainDrops } from './effects-rain-three.js';
import {
  createInkFlow, inkFlowEffects, jetEffectOffset, jetPalette, knifeColors, knifeEffectOffset,
} from './effects-ink-flow.js';
import {
  createKeyModel,
  disposeKeyModel,
} from '../menu-lab/collection/js/key-geometry.js';
import { defaultDesign } from '../menu-lab/collection/js/key-data.js';
import { preloadKeyTextures } from '../menu-lab/collection/js/key-materials.js';
import { createPictureTrack, createWetTrack } from './effects-wet.js';
import {
  makeBloodGlaze,
  makeBloodStain,
  makeKeyImprint,
  makeWhiteParchment,
} from './effects-water-visuals.js';
import {
  drawFallingDrop,
  drawRainDrop,
  rainDab,
} from '../../js/effects/watercolor-rain/index.mjs';
import { sampleBrushZones } from './effects-brush-colors.js';
import { makePigment } from './effects-materials.js';
import { createMarbling, marblingColors } from '../../js/effects/watercolor-marbling/index.mjs';
import { createPourRandom } from '../../js/effects/watercolor-smoke/pour-random.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const W = canvas.width,
  H = canvas.height;
const mask = document.createElement('canvas');
mask.width = W;
mask.height = H;
const layer = mask.getContext('2d');
const clamp = (t) => Math.max(0, Math.min(1, t));
const ease = (t) => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};
const palette = ['#37698f', '#a34467', '#b87d48', '#48776c', '#5c5284'];
const image = async (src) => {
  const item = new Image();
  item.src = src;
  try {
    await item.decode();
    return item;
  } catch {
    return null;
  }
};
const [trees, alps, parchment] = await Promise.all([
  image('../../art-archive/catalog/images/ART-0004.webp'),
  image('../../art-archive/catalog/detail/ART-0010.webp'),
  image('../menu-lab/collection/assets/gouache-parchment.webp'),
]);
const random = createPourRandom(711);
const drops = Array.from({ length: 50 }, () => ({
  angle: random() * Math.PI * 2,
  distance: 35 + random() * 205,
  size: 2 + random() ** 2 * 20,
  delay: random() * 0.45,
}));
let origin = [480, 300];

const renderer = new THREE.WebGLRenderer({
  alpha: true,
  premultipliedAlpha: false,
});
renderer.setSize(480, 300);
renderer.setClearColor(0, 0);
const gpuCanvas = renderer.domElement;
gpuCanvas.hidden = true;
gpuCanvas.className = 'ink-flow-canvas';
gpuCanvas.setAttribute('aria-label', 'Интерактивная анимация краски');
canvas.after(gpuCanvas);
const whiteParchment = makeWhiteParchment(parchment, W, H);
const fiberTexture = new THREE.CanvasTexture(whiteParchment);
const wetTrack = await createWetTrack(THREE, renderer, 480, 300, fiberTexture);
await preloadKeyTextures();

function bakeKey() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(
    -1.85,
    1.85,
    1.15,
    -1.15,
    0.1,
    30,
  );
  camera.position.set(0, 0, 10);
  const key = createKeyModel(defaultDesign(3));
  const bounds = new THREE.Box3().setFromObject(key);
  const size = bounds.getSize(new THREE.Vector3());
  const pivot = new THREE.Group();
  key.position.sub(bounds.getCenter(new THREE.Vector3()));
  pivot.add(key);
  pivot.scale.setScalar(2.75 / Math.max(size.x, size.y));
  pivot.rotation.z = size.y > size.x ? -1.32 : -0.24;
  scene.add(pivot, new THREE.HemisphereLight(0xfff3d8, 0x70627b, 2));
  const light = new THREE.DirectionalLight(0xffe4b7, 3);
  light.position.set(-3, 5, 6);
  scene.add(light);
  renderer.setClearColor(0, 0);
  renderer.render(scene, camera);
  const sprite = document.createElement('canvas');
  sprite.width = 480;
  sprite.height = 300;
  sprite.getContext('2d').drawImage(renderer.domElement, 0, 0);
  disposeKeyModel(key);
  return sprite;
}
const keySprite = bakeKey();
const keyImprint = makeKeyImprint(keySprite, parchment);
const redGlazes = Array.from({ length: 4 }, (_, i) => makeBloodGlaze(createPourRandom(7412 + 191 * i)));
const burgundy = '#982c49';
const wine = '#7d1c38';
const rainIndex = 1;
const soakIndex = 3;
const transitionIndex = 4;
const bloodIndex = 5;
const hybridIndex = 6;
const rainDrops = createRainDrops(THREE, renderer, canvas);
const revealCard = { x: 135, y: 57, w: 690, h: 486 };
const rainLead = 0.24;
const rainAmount = $('#rain-amount');
let rain = [];
function makeRain(x, y, count) {
  const random = createPourRandom(2831);
  const points = Array.from({ length: count }, (_, i) => {
    const reach = Math.sqrt((i + 0.5) / count);
    const angle = i * 2.39996;
    return {
      x: x + Math.cos(angle) * reach * 171 + (random() - 0.5) * 22,
      y: y + Math.sin(angle) * reach * 132 + (random() - 0.5) * 19,
      size: 5.2 + random() * 4.7,
      radius: 49 + random() * 23,
      duration: 0.11 + random() * 0.065,
      order: random(),
    };
  });
  return points
    .sort((a, b) => a.order - b.order)
    .map((drop, i) => {
      const frame = 46 + Math.floor((i * 83) / count);
      return {
        ...drop,
        frame,
        impact: (frame / 160 - rainLead) / (1 - rainLead),
      };
    });
}
const soakingDrops = [
  { dx: -80, dy: 30, size: 13, radius: 54, impact: 0.18 },
  { dx: 8, dy: -13, size: 18, radius: 76, impact: 0.27 },
  { dx: 79, dy: 26, size: 12, radius: 52, impact: 0.36 },
];
function soakDabs(frame, stamp) {
  for (const [i, drop] of soakingDrops.entries()) {
    const progress = (frame / 160 - drop.impact) / .29;
    if (progress <= 0 || progress >= 1) continue;
    const radius = drop.radius * (.36 + .72 * progress ** .64);
    const drift = radius * Math.sin(progress * Math.PI) * .22;
    const load = ease(progress / .48) * (1 - ease((progress - .7) / .3));
    stamp(480 + drop.dx + Math.cos(i * 2.4) * drift,
      306 + drop.dy + Math.sin(i * 2.4) * drift, radius,
      i === 1 ? wine : burgundy, .44 + .27 * load, .035 + load * .112, 'paint', 'wash');
  }
}
function drawRedDrops(t, x, y, drops, kind) {
  for (const d of drops) {
    const flight = 1 - (d.impact - t) / 0.17;
    if (flight >= 0 && flight < 1)
      drawFallingDrop(ctx, x + d.dx, y + d.dy, d.size, flight, kind);
  }
}
const pigments = new Map();
function pig(color, phase) {
  const seed = Math.round(phase * 91) & 7;
  const key = [color, seed].join('/');
  if (!pigments.has(key))
    pigments.set(key, makePigment(color, 1787 + seed * 87));
  return pigments.get(key);
}

function route(frame, stamp, from, to, color, offset, radius) {
  if (frame < offset || frame > offset + 48 || frame % 2) return;
  const p = (frame - offset) / 48;
  stamp(
    from[0] + (to[0] - from[0]) * p,
    from[1] + (to[1] - from[1]) * p + Math.sin(p * Math.PI) * 33,
    radius * (0.7 + 0.3 * Math.sin(p * Math.PI)),
    color,
    1.3,
    0.48,
  );
}
function wetRecipe(index, [x, y]) {
  return (frame, stamp) => {
    if (index === 0 || index === hybridIndex) {
      route(frame, stamp, [x, y], [257, 161], palette[0], 0, 140);
      route(frame, stamp, [x, y], [718, 413], palette[1], 22, 132);
      route(frame, stamp, [702, 166], [270, 443], palette[2], 52, 126);
      route(frame, stamp, [294, 283], [742, 285], palette[0], 84, 103);
    }
    if (index === rainIndex) {
      if (frame < 32 && frame % 2 === 0) {
        const side = frame < 16 ? -1 : 1;
        stamp(
          x + side * 48 + Math.cos(frame) * 49,
          y + Math.sin(frame) * (side > 0 ? 60 : 48) - side * 12,
          83 + 15 * Math.cos(frame * 1.77),
          palette[side > 0 ? 1 : 0],
          0.78,
          0.39 + 0.21 * Math.sin(frame),
        );
      }
      for (const drop of rain) rainDab(drop, frame - drop.frame, palette[0], stamp);
    }
    if (index === soakIndex) soakDabs(frame, stamp);
  };
}
const wetScenes = new Set([0, rainIndex, soakIndex, hybridIndex]);
function wet(t, context = ctx) {
  context.save();
  if (context === ctx) context.globalCompositeOperation = 'multiply';
  const paint = wetTrack.seek(t);
  context.drawImage(paint, 0, paint.height - 300, 480, 300, 0, 0, W, H);
  context.restore();
}
function wetRed(t) {
  const stain = wetTrack.seek(t);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = .78;
  ctx.filter = 'saturate(.91)';
  ctx.drawImage(stain, 0, 0, W, H);
  ctx.restore();

  layer.clearRect(0, 0, W, H);
  for (const [i, drop] of soakingDrops.entries()) {
    const age = ease((t - drop.impact) / .26);
    if (!age) continue;
    const radius = drop.radius * (.35 + 1.05 * age);
    layer.save();
    layer.translate(480 + drop.dx, 306 + drop.dy);
    layer.rotate(i * 1.72);
    layer.globalAlpha = age * .65;
    layer.drawImage(redGlazes[i], -radius * 1.04, -radius * .94, radius * 2.08, radius * 1.88);
    layer.globalAlpha *= .28;
    layer.rotate(.86);
    layer.drawImage(redGlazes[(i + 1) % redGlazes.length], -radius * .73, -radius * .62, radius * 1.52, radius * 1.47);
    layer.restore();
  }
  layer.globalCompositeOperation = 'destination-in';
  layer.drawImage(stain, 0, 0, W, H);
  layer.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(mask, 0, 0);
  ctx.restore();
}

const bloodSpots = [
  [-124, 44, 60, .16, -.34, 1.02], [12, -37, 78, .30, .42, .83],
  [116, 74, 37, .44, -.21, 1.08], [79, 120, 20, .53, .71, .86],
  [-172, 80, 7, .22, -.6, .86], [65, -91, 5, .36, 0, 1],
  [159, 92, 4, .51, .1, 1], [55, 143, 4, .58, .2, .83],
];
let bloodTiles;
function paintBlood(t) {
  bloodTiles ??= Array.from({ length: 4 }, (_, i) => makeBloodStain(i));
  ctx.drawImage(whiteParchment, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  for (const [i, [dx, dy, radius, impact, angle, aspect]] of bloodSpots.entries()) {
    if (t <= impact) continue;
    const age = clamp((t - impact) / .37);
    const growth = 1 - (1 - age) ** 2;
    const span = radius * (.19 + .81 * growth);
    ctx.save();
    ctx.translate(origin[0] + dx, origin[1] + dy);
    ctx.rotate(angle);
    ctx.globalAlpha = ease(age / .49);
    ctx.drawImage(bloodTiles[i % bloodTiles.length], -span, -span * aspect, 2 * span, 2 * span * aspect);
    ctx.restore();
  }
  ctx.restore();
}

function paper(context = ctx) {
  context.fillStyle = '#e9dec7';
  context.fillRect(0, 0, W, H);
  if (parchment) {
    context.globalAlpha = 0.33;
    context.drawImage(parchment, 0, 0, W, H);
    context.globalAlpha = 1;
  }
  const light = context.createRadialGradient(
    W * 0.43,
    H * 0.36,
    100,
    W * 0.48,
    H * 0.48,
    W * 0.64,
  );
  light.addColorStop(0, '#fff8e357');
  light.addColorStop(1, '#392b272f');
  context.fillStyle = light;
  context.fillRect(0, 0, W, H);
}
function picture(context, art, x, y, w, h) {
  context.fillStyle = '#fcf6e5';
  context.fillRect(x, y, w, h);
  if (!art) return;
  const scale = Math.max((w - 22) / art.width, (h - 22) / art.height);
  context.save();
  context.beginPath();
  context.rect(x + 11, y + 11, w - 22, h - 22);
  context.clip();
  context.drawImage(
    art,
    x + (w - art.width * scale) / 2,
    y + (h - art.height * scale) / 2,
    art.width * scale,
    art.height * scale,
  );
  context.restore();
}
function blot(x, y, rx, ry, color, opacity, phase) {
  if (rx <= 0 || ry <= 0) return;
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(x, y);
  ctx.rotate(Math.sin(phase * 2.81) * 0.4);
  ctx.drawImage(pig(color, phase), -rx, -ry, rx * 2, ry * 2);
  ctx.restore();
}
function bristlePass(context, x, y, length, width, angle, color, seed) {
  if (length < 1) return;
  const opacity = context.globalAlpha;
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  if (Array.isArray(color)) {
    const gradient = context.createLinearGradient(65, 0, W + 65, 0);
    for (const [i, pigment] of color.entries()) {
      gradient.addColorStop((i + 0.15) / color.length, pigment);
      gradient.addColorStop((i + 0.85) / color.length, pigment);
    }
    context.strokeStyle = gradient;
  } else context.strokeStyle = color;
  const random = createPourRandom(seed);
  for (let i = 0; i < 125; i++) {
    const offset = (random() - 0.5) * width;
    const reach = length * (0.84 + 0.16 * random());
    const curl = 7 * (random() - 0.5);
    context.globalAlpha = opacity * (0.28 + 0.65 * random());
    context.lineWidth = 1 + random() * 4;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(random() * 16, offset);
    context.bezierCurveTo(
      reach * 0.26,
      offset + curl,
      reach * 0.69,
      offset - curl * 2,
      reach,
      offset + curl * 0.4,
    );
    context.stroke();
  }
  context.restore();
}
function drawKey(x, y, scale, angle, stamp = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.drawImage(stamp ? keyImprint : keySprite, -240, -150);
  ctx.restore();
}
let pictureTrack, pictureTrackLoading, disposed = false;
function reveal(t, watercolor = false) {
  const { x, y, w, h } = revealCard;
  ctx.save();
  ctx.shadowColor = '#41322656';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 9;
  ctx.fillStyle = watercolor ? '#f9f8f3' : '#fcf4e0';
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  if (watercolor && !pictureTrack) return;
  layer.clearRect(0, 0, W, H);
  layer.save();
  layer.filter = 'blur(3px)';
  wet(t, layer);
  layer.restore();
  layer.save();
  layer.globalAlpha = ease((t - 0.65) / 0.35);
  layer.fillStyle = '#fff';
  layer.fillRect(x, y, w, h);
  layer.restore();
  layer.globalCompositeOperation = 'source-in';
  if (watercolor) {
    layer.drawImage(pictureTrack.seek(clamp((t - 0.045) / 0.92)), 0, 0, W, H);
  } else picture(layer, trees, x, y, w, h);
  layer.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(mask, 0, 0);
  if (watercolor && t > .58) {
    const [left, top, width, height] = pictureTrack.artBounds;
    ctx.globalAlpha = .58 * ease((t - .58) / .42);
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = 'blur(1.4px) saturate(.75) contrast(.84) brightness(1.14)';
    ctx.drawImage(trees, x + left * w, y + top * h, width * w, height * h);
  }
  ctx.restore();
}
const brushBands = Array.from({ length: 7 }, (_, i) => 48 + i * 89);
const transitionZones = sampleBrushZones(alps, W, H, brushBands);
let transition;
function transitionCanvas(height = H) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = height;
  return canvas;
}

function prepareTransition() {
  const from = transitionCanvas();
  const to = transitionCanvas();
  picture(from.getContext('2d'), trees, -12, -12, W + 24, H + 24);
  picture(to.getContext('2d'), alps, -12, -12, W + 24, H + 24);
  const bands = brushBands.map((y, i) => {
    const top = Math.max(0, y - 135);
    const tile = transitionCanvas(Math.min(H, y + 80) - top);
    const raw = transitionCanvas(tile.height);
    bristlePass(raw.getContext('2d'), -65, y - top, 1250, 142, -.043, transitionZones[i], 923 + i);
    const paint = tile.getContext('2d');
    paint.filter = 'blur(.85px)';
    paint.drawImage(raw, 0, 0);
    return { tile, top };
  });
  const scratch = transitionCanvas(215);
  return { from, to, bands, scratch, edgeContext: scratch.getContext('2d') };
}

function paintMovingBands(progress) {
  layer.clearRect(0, 0, W, H);
  const { bands, scratch, edgeContext } = transition;
  for (const [i, { tile, top }] of bands.entries()) {
    const front = (W + 124) * clamp(progress * 1.39 - i * .039) - 62;
    if (front <= -40) continue;
    if (front >= W + 40) {
      layer.drawImage(tile, 0, top);
      continue;
    }
    edgeContext.clearRect(0, 0, W, tile.height);
    edgeContext.drawImage(tile, 0, 0);
    const edge = edgeContext.createLinearGradient(front - 31, 0, front + 31, 0);
    edge.addColorStop(0, '#fff');
    edge.addColorStop(1, '#fff0');
    edgeContext.globalCompositeOperation = 'destination-in';
    edgeContext.fillStyle = edge;
    edgeContext.fillRect(0, 0, W, tile.height);
    edgeContext.globalCompositeOperation = 'source-over';
    layer.drawImage(scratch, 0, 0, W, tile.height, 0, top, W, tile.height);
  }
}

function paintTransition(t) {
  transition ??= prepareTransition();
  const laid = ease(t / .46);
  const revealed = ease((t - .49) / .51);
  const finish = ease((t - .86) / .14);
  if (finish === 1) {
    ctx.drawImage(transition.to, 0, 0);
    return;
  }
  ctx.drawImage(transition.from, 0, 0);
  if (laid) {
    paintMovingBands(laid);
    ctx.globalAlpha = 1 - revealed;
    ctx.drawImage(mask, 0, 0);
    ctx.globalAlpha = 1;
  }
  if (revealed) {
    paintMovingBands(revealed);
    layer.globalCompositeOperation = 'source-in';
    layer.drawImage(transition.to, 0, 0);
    layer.globalCompositeOperation = 'source-over';
    ctx.drawImage(mask, 0, 0);
  }
  if (finish) {
    ctx.globalAlpha = finish;
    ctx.drawImage(transition.to, 0, 0);
    ctx.globalAlpha = 1;
  }
}
const effects = [
  [
    'Проявление рисунка водой',
    'Мокрое пятно открывает картину по мере растекания.',
    4.5,
    (t) => reveal(t),
  ],
  [
    'Акварельный развод от капли',
    'Дождь размывает акварель. Каждая капля осветляет пигмент, а следы постепенно сливаются.',
    4.8,
    (t) => {
      ctx.save();
      ctx.filter = 'blur(2.2px)';
      wet(rainLead + (1 - rainLead) * t);
      ctx.restore();
      rainDrops.draw(ctx, rain, t);
      for (const drop of rain) {
        if (t >= drop.impact) drawRainDrop(ctx, drop, t - drop.impact);
      }
    },
  ],
  [
    'Отпечаток ключа',
    'Ключ поднимается с бумаги и оставляет след из пигмента и капель.',
    3.6,
    (t) => {
      const [x, y] = origin;
      const approach = ease(t * 4.8);
      const lift = ease((t - 0.31) * 1.66);
      const print = ease((t - 0.19) * 7);
      if (print) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.filter = 'blur(1.4px)';
        for (const [i, d] of drops.slice(0, 30).entries()) {
          const p = ease((t - 0.23 - d.delay * 0.34) * 2.8);
          blot(
            x + Math.cos(d.angle) * d.distance * p,
            y + Math.sin(d.angle) * d.distance * p * 0.47,
            d.size * p * 0.48,
            d.size * p * 0.36,
            palette[i % 5],
            p * 0.48,
            i,
          );
        }
        ctx.filter = 'none';
        ctx.globalAlpha = print;
        drawKey(x, y, 1.04, -0.12, true);
        ctx.restore();
      }
      ctx.save();
      ctx.shadowColor = '#261b20a0';
      ctx.shadowOffsetY = 4 + 22 * (1 - approach + lift);
      ctx.shadowBlur = 4 + 30 * (1 - approach + lift);
      drawKey(
        x + 154 * lift,
        y - 156 * (1 - approach + lift),
        1.04 + 0.29 * lift,
        -0.12 - 0.32 * lift,
      );
      ctx.restore();
    },
  ],
  [
    'Промокание бумаги',
    'Бордовые акварельные капли впитываются, а влажный лист слегка выгибается.',
    5.5,
    (t) => {
      const damp = Math.sin(Math.PI * clamp((t - 0.18) / 0.82));
      const bow = (damp * 0.8 + t * 0.22) * 48;
      ctx.save();
      ctx.shadowColor = '#392c2560';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 12;
      ctx.beginPath();
      ctx.moveTo(156, 121);
      ctx.quadraticCurveTo(480, 121 - bow, 803, 121);
      ctx.lineTo(821, 479);
      ctx.quadraticCurveTo(490, 479 + bow, 140, 479);
      ctx.closePath();
      ctx.fillStyle = '#fff7e7';
      ctx.fill();
      ctx.clip();
      ctx.shadowColor = 'transparent';
      const shade = ctx.createLinearGradient(0, 122, 0, 490);
      shade.addColorStop(0, '#34292428');
      shade.addColorStop(0.24, '#fff9ee20');
      shade.addColorStop(0.78, '#fffdf890');
      shade.addColorStop(1, '#34292430');
      if (parchment) {
        ctx.globalAlpha = .44;
        ctx.drawImage(parchment, 125, 89, 710, 430);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = shade;
      ctx.fillRect(120, 85, 730, 450);
      wetRed(t);
      ctx.restore();
      drawRedDrops(t, 480, 306, soakingDrops, 'burgundy');
    },
  ],
  [
    'Переход между сценами кистью',
    'Кисть берёт цвета из зон следующей картины и прокладывает полосы перед её появлением.',
    2.2,
    paintTransition,
  ],
  [
    'Акварельная кровь на пергаменте',
    'Красный пигмент постепенно проступает и растекается по волокнам белого пергамента.',
    4.2,
    paintBlood,
  ],
  [
    'Проявление акварели водой',
    'Вода открывает заливки, прозрачные тени и брызги прямо во время акварельной рисовки.',
    5.6,
    (t) => reveal(t, true),
  ],
  [
    'Мраморирование',
    'Двигайте курсор или ведите пальцем по воде. Краска продолжит двигаться после жеста.',
  ],
  ...inkFlowEffects,
];
const inkFlowStart = effects.length - inkFlowEffects.length;
const marblingIndex = inkFlowStart - 1;
const jetIndex = inkFlowStart + jetEffectOffset;
const knifeIndex = inkFlowStart + knifeEffectOffset;
const marbleControls = $('#marble-controls');
const playbackControls = $('#playback-controls');
const jetControls = $('#jet-controls');
const jetShift = $('#jet-shift');
const knifeControls = $('#knife-controls');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let marbling, gesture, hoverPoint, inkFlow;
let marbleColor = 0;
let marbleSeed = 8321;
function getMarbling() {
  if (!marbling) {
    marbling = createMarbling(THREE, renderer, W, H, {
      simulationHz: 60, gridHeight: 124, inkScale: 1.12,
      colors: marblingColors.slice(0, -2).map(([color]) => color),
    });
    marbling.reset(marbleSeed);
  }
  return marbling;
}

function paintMarbling() {
  marbling.render();
  ctx.drawImage(renderer.domElement, 0, 0, W, H);
}
function paletteButtons(container, palette, onSelect, initialColor = 0) {
  const buttons = palette.map(([color, name], i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'marble-color';
    button.style.setProperty('--pigment', color);
    button.setAttribute('aria-label', name);
    button.title = name;
    button.setAttribute('aria-pressed', String(i === initialColor));
    button.onclick = () => {
      onSelect(color, i);
      buttons.forEach((item, index) => item.setAttribute('aria-pressed', String(index === i)));
    };
    return button;
  });
  container.append(...buttons);
}
paletteButtons($('#marble-colors'), marblingColors, (_, i) => { marbleColor = i; });
paletteButtons($('#knife-colors'), knifeColors, color => inkFlow.setKnifeColor(color));
paletteButtons($('#left-jet-colors'), jetPalette, color => inkFlow.setJetColor(0, color));
paletteButtons($('#right-jet-colors'), jetPalette, color => inkFlow.setJetColor(1, color), 1);
function canvasPoint(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  return [
    clamp((event.clientX - rect.left) / rect.width),
    clamp((event.clientY - rect.top) / rect.height),
  ];
}
canvas.addEventListener('pointerdown', (event) => {
  if (selected !== marblingIndex || gesture || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  const point = canvasPoint(event);
  gesture = { id: event.pointerId, point };
  hoverPoint = undefined;
  marbling.drop(...point, marblingColors[marbleColor][0]);
});
canvas.addEventListener('pointermove', (event) => {
  if (selected !== marblingIndex || (gesture && gesture.id !== event.pointerId))
    return;
  if (!gesture && event.pointerType !== 'mouse') return;
  const point = canvasPoint(event);
  const last = gesture?.point ?? hoverPoint;
  if (
    last &&
    Math.hypot((point[0] - last[0]) * W, (point[1] - last[1]) * H) < 3
  )
    return;
  if (gesture) gesture.point = point;
  else hoverPoint = point;
  if (last) marbling.drag(last, point, marblingColors[marbleColor][0]);
});
canvas.addEventListener('pointerleave', () => {
  hoverPoint = undefined;
});
canvas.addEventListener('lostpointercapture', (event) => {
  if (event.pointerId === gesture?.id) gesture = undefined;
});
$('#marble-drop').onclick = () => {
  marbling.drop(0.5, 0.5, marblingColors[marbleColor][0]);
};
$('#marble-reset').onclick = () => {
  marbling.reset(++marbleSeed);
  paintMarbling();
};
let inkPointer;
gpuCanvas.addEventListener('pointermove', (event) => {
  if (inkPointer !== undefined && event.pointerId !== inkPointer) return;
  inkFlow?.move(...canvasPoint(event));
  if (paused && inkPointer !== undefined) inkFlow?.draw(.02);
});
gpuCanvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || inkPointer !== undefined) return;
  inkPointer = event.pointerId;
  gpuCanvas.setPointerCapture(inkPointer);
  inkFlow?.press(...canvasPoint(event));
  if (paused) inkFlow?.draw(.03);
});
gpuCanvas.addEventListener('lostpointercapture', (event) => {
  if (event.pointerId !== inkPointer) return;
  inkPointer = undefined;
  inkFlow?.release();
  if (paused) inkFlow?.draw();
});

let selected = 0,
  progress = 0,
  paused = false,
  previous,
  frameId;
let sampleStart = null;
let sampledFrames = 0;
let sampledUpdates = 0;
const buttons = effects.map(([name], index) => {
  const button = document.createElement('button');
  button.textContent = name;
  button.onclick = () => start(index);
  $('#effects').append(button);
  return button;
});
function draw() {
  if (selected !== bloodIndex && selected !== transitionIndex) paper();
  effects[selected][3](progress);
  canvas.dataset.effect = String(selected + 1);
  canvas.dataset.progress = progress.toFixed(3);
  $('#scrub').value = Math.round(progress * 1000);
}
function pause(value) {
  paused = value;
  $('#pause').textContent = paused ? 'Продолжить' : 'Пауза';
  $('#pause').setAttribute('aria-pressed', String(paused));
}
function start(index = selected, point = [480, 300]) {
  selected = index;
  const isMarbling = index === marblingIndex;
  const isInkFlow = index >= inkFlowStart;
  if (inkPointer !== undefined) {
    if (gpuCanvas.hasPointerCapture(inkPointer)) gpuCanvas.releasePointerCapture(inkPointer);
    inkPointer = undefined;
  }
  if (!isInkFlow && !gpuCanvas.hidden) inkFlow?.select(-1);
  if (!isMarbling && gesture) {
    if (canvas.hasPointerCapture(gesture.id))
      canvas.releasePointerCapture(gesture.id);
    gesture = undefined;
  }
  hoverPoint = undefined;
  marbleControls.hidden = !isMarbling;
  jetControls.hidden = index !== jetIndex;
  jetShift.hidden = index !== jetIndex;
  knifeControls.hidden = index !== knifeIndex;
  $('#rain-controls').hidden = index !== rainIndex;
  $('#scrub-controls').hidden = isInkFlow;
  playbackControls.hidden = isMarbling;
  canvas.classList.toggle('marbling-canvas', isMarbling);
  canvas.hidden = isInkFlow;
  gpuCanvas.hidden = !isInkFlow;
  sampleStart = null;
  sampledFrames = sampledUpdates = 0;
  delete gpuCanvas.dataset.fps;
  delete gpuCanvas.dataset.updates;
  const renderWidth = isMarbling ? 1152 : isInkFlow || index === rainIndex ? W : 480;
  if (renderer.domElement.width !== renderWidth)
    renderer.setSize(renderWidth, renderWidth * H / W);
  buttons.forEach((button, i) =>
    button.setAttribute('aria-pressed', String(i === index)),
  );
  $('#description').textContent = effects[index][1];
  if (isInkFlow) {
    inkFlow ??= createInkFlow(THREE, renderer, W, H);
    inkFlow.select(index - inkFlowStart);
    gpuCanvas.dataset.effect = String(index + 1);
    progress = 0;
    pause(reducedMotion.matches);
    inkFlow.draw();
    return;
  }
  if (isMarbling) {
    getMarbling();
    canvas.dataset.effect = String(index + 1);
    delete canvas.dataset.progress;
    paintMarbling();
    return;
  }
  origin = point;
  if (index === rainIndex) rain = makeRain(...point, Number(rainAmount.value));
  if (wetScenes.has(index)) wetTrack.reset(wetRecipe(index, point));
  if (index === hybridIndex && !trees) {
    $('#description').textContent = 'Картина для проявления не загрузилась.';
  } else if (index === hybridIndex && !pictureTrack && !pictureTrackLoading) {
    pictureTrackLoading = createPictureTrack(THREE, renderer, trees, revealCard)
      .then((track) => {
        if (disposed) track.dispose();
        else {
          pictureTrack = track;
          if (selected === hybridIndex) draw();
        }
      })
      .catch(() => {
        if (selected === hybridIndex)
          $('#description').textContent = 'Не удалось подготовить акварель для проявления.';
      })
      .finally(() => { pictureTrackLoading = null; });
  }
  progress = 0;
  pause(false);
  draw();
}
$('#replay').onclick = () => start(selected, origin);
jetShift.onclick = () => {
  if (selected !== jetIndex) return;
  const enabled = jetShift.getAttribute('aria-pressed') !== 'true';
  jetShift.setAttribute('aria-pressed', String(enabled));
  inkFlow.setJetShift(enabled);
  start(jetIndex, origin);
};
$('#knife-hatch').onclick = () => {
  if (selected !== knifeIndex) return;
  inkFlow.startHatch();
  pause(false);
};
$('#pause').onclick = () => {
  if (progress === 1) start(selected, origin);
  else pause(!paused);
};
rainAmount.oninput = () => {
  $('#rain-amount-value').value = rainAmount.value;
};
rainAmount.onchange = () => {
  if (selected !== rainIndex) return;
  rain = makeRain(...origin, Number(rainAmount.value));
  wetTrack.reset(wetRecipe(selected, origin));
  draw();
};
$('#scrub').oninput = () => {
  pause(true);
  progress = Number($('#scrub').value) / 1000;
  draw();
};
canvas.onclick = (event) => {
  if (selected === marblingIndex) return;
  const rect = canvas.getBoundingClientRect();
  start(selected, [
    Math.max(
      265,
      Math.min(695, ((event.clientX - rect.left) / rect.width) * W),
    ),
    Math.max(
      210,
      Math.min(390, ((event.clientY - rect.top) / rect.height) * H),
    ),
  ]);
};
function frame(now) {
  frameId = requestAnimationFrame(frame);
  const dt =
    previous === undefined
      ? 0
      : Math.min(0.05, Math.max(0, (now - previous) / 1000));
  previous = now;
  if (document.hidden) {
    sampleStart = null;
    sampledFrames = sampledUpdates = 0;
    return;
  }
  if (selected >= inkFlowStart) {
    if (paused) {
      sampleStart = null;
      sampledFrames = sampledUpdates = 0;
      return;
    }
    const result = inkFlow.draw(dt);
    if (!result?.rendered) return;
    if (sampleStart === null) sampleStart = now;
    else {
      sampledFrames++;
      if (result.updated) sampledUpdates++;
      if (now - sampleStart >= 1000) {
        gpuCanvas.dataset.fps = String(Math.round(sampledFrames * 1000 / (now - sampleStart)));
        gpuCanvas.dataset.updates = String(Math.round(sampledUpdates * 1000 / (now - sampleStart)));
        sampleStart = now;
        sampledFrames = sampledUpdates = 0;
      }
    }
    return;
  }
  if (selected === marblingIndex) {
    if (marbling.step(dt)) paintMarbling();
    return;
  }
  if (paused || progress === 1 || (selected === hybridIndex && !pictureTrack)) return;
  progress = clamp(progress + dt / effects[selected][2]);
  draw();
}
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) {
    disposed = true;
    cancelAnimationFrame(frameId);
    marbling?.dispose();
    inkFlow?.dispose();
    rainDrops.dispose();
    wetTrack.dispose();
    pictureTrack?.dispose();
    fiberTexture.dispose();
    renderer.dispose();
  }
});
start();
if (reducedMotion.matches) pause(true);
frameId = requestAnimationFrame(frame);
