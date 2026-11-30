import { createMarbling } from '../../js/effects/watercolor-marbling/index.mjs';
import { createPaintSurface } from './effects-paint-surface.js';

export const inkFlowEffects = [
  ['Гребень в мраморе', 'Ведите с зажатой кнопкой. Зубцы вытягивают мокрый пигмент в прожилки и оставляют узор.'],
  ['Столкновение потоков', 'Выберите цвет каждой струи и удерживайте кнопку мыши для подачи краски. Движение мыши смещает точку встречи.'],
  ['Гуашь мастихином', 'Выберите цвет и рисуйте с зажатой кнопкой или заштрихуйте всю сцену.'],
];

const COMB = 0, JETS = 1, KNIFE = 2;
export const jetEffectOffset = JETS;
export const knifeEffectOffset = KNIFE;
export const knifeColors = [
  ['#34566b', 'Глубокий синий'], ['#a85462', 'Пыльная роза'],
  ['#cb9361', 'Тёплая охра'], ['#ede0ca', 'Слоновая кость'],
  ['#6b8a79', 'Шалфейный'], ['#786781', 'Дымчатая сирень'],
];
const previewStrokes = [
  [[.13, .41], [.56, .30]], [[.44, .58], [.85, .49]],
  [[.18, .69], [.54, .61]], [[.41, .46], [.70, .37]],
  [[.59, .71], [.81, .64]],
];
export const jetPalette = [
  ['#24698d', 'Лазурный'], ['#d85258', 'Коралловый'],
  ['#258b80', 'Бирюзовый'], ['#d4aa60', 'Золотистая охра'],
  ['#71539a', 'Сиреневый'], ['#b13a70', 'Карминовый'],
  ['#588951', 'Шалфейный'], ['#ffffff', 'Белый'], ['#000000', 'Чёрный'],
];
const hatchSlope = -.24;
const hatchFrom = -.13;
const hatchTo = 1.13;
const hatchSpacing = .112;
const hatchStart = -.12;
const hatchEnd = 1.36;
const hatchRowDuration = .14;
const jetShiftDistance = .30;
const jetShiftDelay = 5.8;
const jetShiftDuration = .88;

export function createInkFlow(THREE, renderer, width, height) {
  const surfaces = new Map();
  let active = -1, flow, last, held = false;
  let knifeColor = knifeColors[0][0], knifeDirection, hatch;
  let jets = [], pourTime = 0, jetAge = 0;
  let shiftAtEnd = false, shiftProgress = 0, timeSincePour = 0;
  const jetColors = [jetPalette[0][0], jetPalette[1][0]];
  let aim = [.5, .5], light = [.5, .5];

  function surface(mode) {
    if (!surfaces.has(mode)) surfaces.set(mode, createPaintSurface(THREE, renderer, 768, 480, mode === KNIFE));
    return surfaces.get(mode);
  }

  function select(mode) {
    active = mode;
    held = false;
    last = undefined;
    aim = light = [.5, .5];
    jets = [];
    hatch = undefined;
    pourTime = jetAge = 0;
    shiftProgress = timeSincePour = 0;
    if (mode === COMB || mode === KNIFE) {
      const paint = surface(mode);
      paint.reset();
      if (mode === KNIFE) {
        for (const [index, [from, to]] of previewStrokes.entries()) {
          paint.stroke(from, to);
          paint.flush(knifeColors[index][0], [from, to]);
        }
        knifeDirection = undefined;
      }
    } else if (mode === JETS) {
      flow ??= createMarbling(THREE, renderer, width, height, {
        simulationHz: 120, gridHeight: 64, inkScale: .70,
        settlingDecay: .952, motionDuration: 8,
      });
      flow.reset(4190, { empty: true });
      pourTime = 1.15;
    }
  }

  function press(x, y) {
    if (active < 0 || hatch) return;
    held = true;
    aim = [x, y];
    last = aim;
    if (active === KNIFE) {
      knifeDirection = undefined;
    } else if (active === JETS) {
      pourTime = Math.max(pourTime, .76);
    }
  }

  function move(x, y) {
    aim = [x, y];
    if (!held || !last || active === JETS) return;
    const distance = Math.hypot((x - last[0]) * width, (y - last[1]) * height);
    if (distance < 2.5) return;
    if (active === KNIFE) knifeDirection ??= [last, aim];
    surface(active).stroke(last, aim);
    last = aim;
  }

  function release() {
    if (!held) return;
    if (active === KNIFE) {
      if (!knifeDirection) {
        const [x, y] = last;
        knifeDirection = [[x - .014, y], [x + .014, y]];
        surface(KNIFE).stroke(...knifeDirection);
      }
      surface(KNIFE).flush(knifeColor, knifeDirection);
    }
    held = false;
    last = undefined;
  }

  function pour(dt) {
    if (!dt) return;
    jetAge += dt;
    pourTime = Math.max(0, pourTime - dt);
    if ((held || pourTime) && jets.length < 2) {
      const x = .26 + aim[0] * .48, y = .22 + aim[1] * .56;
      jets.push({ x, y, time: 0, progress: 0, colors: [...jetColors] });
    }
    for (const jet of jets) {
      jet.time += dt;
      const next = Math.min(1, jet.time / .54);
      for (const [index, side] of [-1, 1].entries()) {
        const start = side === -1 ? .105 : .895;
        const position = (p) => [
          start + (jet.x - start) * p,
          jet.y + side * (.082 * (1 - p) + .057 * Math.sin(p * Math.PI)) +
            (p > .69 ? Math.sin(jetAge * 2.9 + p * 8) * .027 * p : 0),
        ];
        flow.jet(position(jet.progress), position(next), jet.colors[index], .057);
      }
      jet.progress = next;
    }
    jets = jets.filter((jet) => jet.progress < 1);
  }

  function hatchStep(paint, dt) {
    const rowHeight = hatchStart + hatch.row * hatchSpacing;
    const point = (progress) => {
      const t = hatch.row % 2 ? 1 - progress : progress;
      const x = hatchFrom + (hatchTo - hatchFrom) * t;
      return [x, rowHeight + x * hatchSlope];
    };
    const next = Math.min(1, hatch.progress + dt / hatchRowDuration);
    if (next === hatch.progress) return;
    const from = point(hatch.progress), to = point(next);
    paint.stroke(from, to);
    paint.flush(hatch.color, [from, to]);
    hatch.progress = next;
    if (next === 1) {
      hatch.progress = 0;
      hatch.row++;
      if (hatchStart + hatch.row * hatchSpacing > hatchEnd) hatch = undefined;
    }
  }

  return {
    select, press, move, release,
    setJetColor(side, color) {
      jetColors[side] = color;
    },
    setJetShift(enabled) {
      shiftAtEnd = enabled;
    },
    setKnifeColor(color) {
      if (held && active === KNIFE) release();
      knifeColor = color;
    },
    startHatch() {
      if (active !== KNIFE) return;
      release();
      hatch = { color: knifeColor, row: 0, progress: 0 };
    },
    draw(dt = 0) {
      if (active === COMB || active === KNIFE) {
        const paint = surface(active);
        paint.flush(knifeColor, knifeDirection);
        if (hatch) hatchStep(paint, dt);
        if (active === KNIFE && !held && !hatch) {
          const f = 1 - Math.exp(-dt * 10);
          light = [light[0] + (aim[0] - light[0]) * f, light[1] + (aim[1] - light[1]) * f];
        }
        paint.render(...light);
        return { rendered: true, updated: true };
      }
      if (active === JETS) {
        const previousShift = shiftProgress;
        const pouring = held || pourTime > 0 || jets.length > 0;
        timeSincePour = pouring ? 0 : Math.min(jetShiftDelay, timeSincePour + dt);
        if (shiftProgress > 0 && pouring) {
          shiftProgress = Math.max(0, shiftProgress - dt / jetShiftDuration);
        }
        if (!shiftProgress) pour(dt);

        const moved = flow.step(dt);
        if (shiftAtEnd && !pouring && timeSincePour === jetShiftDelay) {
          shiftProgress = Math.min(1, shiftProgress + dt / jetShiftDuration);
        }
        const offset = jetShiftDistance * shiftProgress ** 2 * (3 - 2 * shiftProgress);
        flow.render(undefined, offset);
        return { rendered: true, updated: moved || shiftProgress !== previousShift };
      }
    },
    dispose() {
      active = -1;
      surfaces.forEach((paint) => paint.dispose());
      flow?.dispose();
    },
  };
}
