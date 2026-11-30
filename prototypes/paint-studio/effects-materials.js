import { createPourRandom } from '../../js/effects/watercolor-smoke/pour-random.js';

// Prebaked paint reliefs: one irregular height field, lit from the upper left.
export function makePigment(color, seed) {
  const size = 192;
  const surface = document.createElement('canvas');
  surface.width = surface.height = size;
  const ctx = surface.getContext('2d');
  const pixels = ctx.createImageData(size, size);
  const random = createPourRandom(seed);
  const phase = random() * Math.PI * 2;
  const rgb = color
    .slice(1)
    .match(/../g)
    .map((hex) => parseInt(hex, 16));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / (size / 2) - 1;
      const py = (y + 0.5) / (size / 2) - 1;
      const angle = Math.atan2(py, px);
      const edge =
        0.83 +
        0.066 * Math.sin(angle * 3 + phase) +
        0.043 * Math.cos(angle * 7 - phase) +
        0.026 * Math.sin(angle * 13 + phase) +
        0.012 * Math.cos(angle * 29);
      const r = Math.hypot(px, py) / edge;
      const breadth = 0.05 + 0.04 * Math.sin(angle * 9 + phase) ** 2;
      const alpha = Math.min(1, Math.max(0, (1 - r) / breadth));
      if (!alpha) continue;
      const grain =
        (random() - 0.5) * 11 + 5 * Math.sin(x * 0.12 + Math.sin(y * 0.08) * 2);
      const rim = Math.exp(-((r - 0.91) ** 2) * 310);
      const shading =
        28 * (1 - r) - rim * 19 + 11 * Math.sin(px * 7 + py * 5 + phase);
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) pixels.data[i + c] = rgb[c] + shading + grain;
      pixels.data[i + 3] = alpha * (147 + rim * 72 + grain * 2);
    }
  ctx.putImageData(pixels, 0, 0);
  return surface;
}
