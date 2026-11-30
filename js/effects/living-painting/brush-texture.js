import { createPourRandom } from '../watercolor-smoke/pour-random.js';

export const BRUSH_COLUMNS = 4;

function smoothstep(low, high, value) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

// Each tile carries coverage and pigment gathered at the wet edge.
export function createBrushTexture(THREE) {
  const tileSize = 64;
  const size = tileSize * BRUSH_COLUMNS;
  const pixels = new Uint8Array(size * size * 4);
  const random = createPourRandom(29087);
  const gridSize = 20;
  for (let tile = 0; tile < BRUSH_COLUMNS ** 2; tile++) {
    const grid = Array.from({ length: gridSize ** 2 }, random);
    const bend = (random() - 0.5) * 0.42;
    const tilt = (random() - 0.5) * 0.19;
    const taper = (random() - 0.5) * 0.24;
    const split = 0.31 + random() * 0.16;
    const tileX = (tile % BRUSH_COLUMNS) * tileSize;
    const tileY = Math.floor(tile / BRUSH_COLUMNS) * tileSize;
    function noise(x, y) {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const u = smoothstep(0, 1, x - ix);
      const v = smoothstep(0, 1, y - iy);
      const p = iy * gridSize + ix;
      const top = grid[p] * (1 - u) + grid[p + 1] * u;
      const bottom = grid[p + gridSize] * (1 - u) + grid[p + gridSize + 1] * u;
      return top * (1 - v) + bottom * v;
    }

    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const u = (x + 0.5) / tileSize;
        const v = (y + 0.5) / tileSize;
        const px = 2 * u - 1;
        const py = 2 * v - 1;
        const broad = noise(1 + u * 6, 2 + v * 4);
        const fine = noise(2 + u * 15, 1 + v * 12);
        const body = py - bend * (1 - px * px) - tilt * px;
        const width = 0.72 + taper * px + (broad - 0.5) * 0.52;
        const tip = Math.abs(px) + split * Math.sign(px) * body * body;
        const edge =
          Math.abs(body) / width +
          (tip / 0.92) ** 5 +
          (broad - 0.5) * 0.3 +
          (fine - 0.5) * 0.16;
        const margin = Math.max(Math.abs(px), Math.abs(py));
        const fade =
          (1 - smoothstep(0.63, 1.08, edge)) *
          (1 - smoothstep(0.88, 0.98, margin));
        const cloud = noise(8 + u * 5, 10 + v * 6);
        const pool =
          Math.exp(-((edge - 0.79) ** 2) * 91) * (0.25 + broad * 0.75);
        const coverage =
          fade * (0.65 + cloud * 0.23 + fine * 0.07 + pool * 0.12);
        const offset = ((tileY + y) * size + tileX + x) * 4;
        pixels[offset] = Math.round(Math.min(1, coverage) * 255);
        pixels[offset + 1] = Math.round(pool * 255);
        pixels[offset + 3] = 255;
      }
    }
  }

  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
