import { createStudioPaper } from './paper-solver.js';
export const STUDIO_VERSION = '1.0.0';
/** Own KEYNLOCK paper solver. No Wet Edge source, shaders or textures are used. */
export async function createWatercolorStudio(args) {
  const paper = await createStudioPaper({
    ...args,
    options: { ...args.options, fadeRate: 0, dropCount: 0, rewetRate: 2.5 },
  });
  const queue = [];
  let disposed = false,
    accumulator = 0;
  const alive = () => {
    if (disposed) throw new Error('Watercolor studio disposed');
  };
  return {
    version: STUDIO_VERSION,
    dab({
      x,
      y,
      radius = 24,
      color = '#369a93',
      water = 1,
      strength = 0.7,
      tool = 'paint',
      pressure = 1,
      brush = 'organic',
      angle = 0,
      breadth = 1,
      seed,
    }) {
      alive();
      if (seed !== undefined && (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff))
        throw new RangeError('Invalid seed');
      if (
        !['organic', 'round', 'wash', 'flat', 'glaze', 'drop', 'line', 'pool'].includes(brush) ||
        !Number.isFinite(angle) || !Number.isFinite(breadth) || breadth < 0.12 || breadth > 1
      )
        throw new RangeError('Invalid brush profile');
      if (!['paint', 'water', 'lift'].includes(tool)) throw new RangeError('Unknown brush tool');
      if (
        ![x, y, radius, water, strength, pressure].every(Number.isFinite) ||
        x < 0 ||
        x > 1 ||
        y < 0 ||
        y > 1 ||
        radius <= 0 ||
        water < 0 ||
        water > 3 ||
        strength < 0 ||
        strength > 3 ||
        pressure < 0 ||
        pressure > 1 ||
        !/^#[\da-f]{6}$/i.test(color)
      )
        throw new RangeError('Invalid brush input');
      if (queue.length >= 1024) return false;
      queue.push({
        x,
        y,
        radius: radius * (0.4 + 0.6 * pressure),
        color,
        brush,
        angle,
        breadth,
        water: tool === 'lift' ? 0.15 : water,
        paint: tool === 'paint' ? strength : 0,
        lift: tool === 'lift' ? 0.25 : 0,
        seed,
      });
      return true;
    },
    step(dt) {
      alive();
      if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Invalid dt');
      accumulator += Math.min(dt, 0.1);
      let count = 0;
      while (accumulator + 1e-8 >= 1 / 60) {
        for (let n = 0; n < paper.config.stampCapacity && queue.length; n++) paper.emitSpot(queue.shift());
        count += paper.step(1 / 60);
        accumulator = Math.max(0, accumulator - 1 / 60);
      }
      return count;
    },
    get pendingDabs() {
      return queue.length;
    },
    clearPendingDabs() {
      alive();
      queue.length = 0;
    },
    render(target) {
      alive();
      paper.render(target);
    },
    resize(w, h) {
      alive();
      paper.resize(w, h);
    },
    clear() {
      alive();
      queue.length = 0;
      accumulator = 0;
      paper.clear();
    },
    setDrying(rate) {
      alive();
      paper.setDrying(rate);
    },
    showWet(on) {
      alive();
      paper.showWet(on);
    },
    usePictureTones(on) {
      alive();
      paper.usePictureTones(on);
    },
    setPictureReserve(texture, bounds) {
      alive();
      paper.setPictureReserve(texture, bounds);
    },
    inspect() {
      alive();
      return { ...paper.inspect(), queued: queue.length };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      queue.length = 0;
      paper.dispose();
    },
  };
}
