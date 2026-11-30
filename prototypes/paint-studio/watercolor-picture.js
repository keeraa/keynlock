import { createPourRandom } from '../../js/effects/watercolor-smoke/pour-random.js';
import { mistDabs } from './watercolor-mist.js';

const SAMPLE_SIZE = 112;
const DETAIL_SAMPLE_SIZE = 224;

export async function samplePicture(blob) {
  const bitmap = await createImageBitmap(blob);
  try {
    const surface = document.createElement('canvas');
    const ctx = surface.getContext('2d');
    function read(size) {
      const scale = size / Math.max(bitmap.width, bitmap.height);
      surface.width = Math.max(1, Math.round(bitmap.width * scale));
      surface.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, surface.width, surface.height);
      return ctx.getImageData(0, 0, surface.width, surface.height);
    }
    const base = read(SAMPLE_SIZE);
    return { data: base.data, width: base.width, height: base.height, fine: read(DETAIL_SAMPLE_SIZE) };
  } finally {
    bitmap.close();
  }
}

const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const hex = (rgb) =>
  '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const isPaper = (rgb) => Math.min(...rgb) > 244;
const mixColor = (a, b, t) => a.map((value, c) => value + (b[c] - value) * t);
function smoothstep(low, high, value) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

// Compare lightness separately from the red-green and blue-yellow differences.
function colorPoint(rgb) {
  const [r, g, b] = rgb;
  return [luminance(rgb) * 0.72, (r - g) * 1.12, (b - (r + g) / 2) * 0.94];
}
function colorDistance(a, b) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}
function nearestColor(point, palette) {
  let best = 0;
  let distance = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const candidate = colorDistance(point, palette[i]);
    if (candidate >= distance) continue;
    best = i;
    distance = candidate;
  }
  return best;
}
function choosePalette(samples) {
  if (!samples.length) return [];
  const palette = [samples[Math.floor(samples.length / 2)]];
  while (palette.length < 8) {
    let farthest;
    let distance = 110;
    for (const point of samples) {
      const score = colorDistance(point, palette[nearestColor(point, palette)]);
      if (score <= distance) continue;
      farthest = point;
      distance = score;
    }
    if (!farthest) break;
    palette.push(farthest);
  }
  for (let pass = 0; pass < 6; pass++) {
    const totals = palette.map(() => [0, 0, 0, 0]);
    for (const point of samples) {
      const sum = totals[nearestColor(point, palette)];
      for (let c = 0; c < 3; c++) sum[c] += point[c];
      sum[3]++;
    }
    for (const [i, sum] of totals.entries()) {
      if (sum[3]) palette[i] = sum.slice(0, 3).map((v) => v / sum[3]);
    }
  }
  const usage = palette.map(() => 0);
  for (const point of samples) usage[nearestColor(point, palette)]++;
  const remaining = palette
    .map((point, i) => ({ point, count: usage[i] }))
    .sort((a, b) => b.count - a.count)
    .map(({ point }) => point);
  const ordered = [remaining.shift()];
  while (remaining.length) {
    const next = nearestColor(ordered.at(-1), remaining);
    ordered.push(remaining.splice(next, 1)[0]);
  }
  return ordered;
}

// A narrow colored ridge has a clear cross-section and continues along its
// tangent. Keep a spacing budget so a noisy texture does not take over.
function fineStrokes({ data, width, height }) {
  const tones = new Float32Array(width * height * 3);
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    const alpha = data[i * 4 + 3] / 255;
    const channels = [0, 1, 2].map((c) => 255 - (255 - data[i * 4 + c]) * alpha);
    rgb.set(channels, i * 3);
    tones.set(colorPoint(channels), i * 3);
  }
  const directions = [[1, 0], [0, 1], [1, 1], [1, -1]];
  const candidates = [];
  const ridges = new Map();
  for (let y = 3; y < height - 3; y++) {
    for (let x = 3; x < width - 3; x++) {
      const i = (y * width + x) * 3;
      if (tones[i] > 151) continue;
      let best = 0;
      let normal;
      for (const [dx, dy] of directions) {
        const across = (dy * width + dx) * 3;
        const along = (dx * width - dy) * 3;
        const light = Math.min(tones[i - across * 2], tones[i + across * 2]) - tones[i];
        const localTone = Math.abs(tones[i - along] - tones[i + along]);
        const chroma = Math.hypot(
          tones[i + 1] - (tones[i - across * 2 + 1] + tones[i + across * 2 + 1]) * 0.5,
          tones[i + 2] - (tones[i - across * 2 + 2] + tones[i + across * 2 + 2]) * 0.5,
        );
        const score = light + chroma * 0.32 - localTone * 0.64;
        if (score <= best) continue;
        best = score;
        normal = [dx, dy];
      }
      if (best >= 6) {
        const point = { x, y, normal, best, rgb: rgb.subarray(i, i + 3) };
        candidates.push(point);
        ridges.set(i / 3, point);
      }
    }
  }
  candidates.sort((a, b) => b.best - a.best);
  const selected = [];
  const occupied = new Uint8Array(width * height);
  const tiles = new Map();
  for (const point of candidates) {
    const { x, y, normal: [nx, ny] } = point;
    const id = y * width + x;
    const tile = Math.floor(y / 14) * Math.ceil(width / 14) + Math.floor(x / 14);
    const count = tiles.get(tile) ?? 0;
    if (occupied[id] || count >= 3) continue;
    const trace = [point];
    const ends = [];
    for (const side of [-1, 1]) {
      let end = point;
      for (let step = 0; step < 6; step++) {
        const nextX = end.x - ny * side;
        const nextY = end.y + nx * side;
        let next;
        for (const offset of [0, -1, 1]) {
          const sx = nextX + nx * offset, sy = nextY + ny * offset;
          if (sx < 3 || sx >= width - 3 || sy < 3 || sy >= height - 3) continue;
          const index = sy * width + sx;
          const ridge = ridges.get(index);
          if (!ridge || occupied[index]) continue;
          const [rx, ry] = ridge.normal;
          if (Math.abs(nx * rx + ny * ry) < Math.hypot(nx, ny) * Math.hypot(rx, ry) * 0.67)
            continue;
          const dr = ridge.rgb[0] - point.rgb[0];
          const dg = ridge.rgb[1] - point.rgb[1];
          const db = ridge.rgb[2] - point.rgb[2];
          if (Math.hypot(dr, dg, db) > 48) continue;
          next = ridge;
          break;
        }
        if (!next) break;
        end = next;
        trace.push(next);
      }
      ends.push(end);
    }
    if (trace.length < 3) continue;
    const [start, end] = ends;
    const dx = end.x - start.x, dy = end.y - start.y;
    selected.push({
      ...point,
      x: (start.x + end.x) / 2,
      y: (start.y + end.y) / 2,
      length: Math.hypot(dx, dy),
      angle: Math.atan2(-dy, dx),
    });
    tiles.set(tile, count + 1);
    for (const sample of trace) {
      const index = sample.y * width + sample.x;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) occupied[index + oy * width + ox] = 1;
      }
    }
    if (selected.length >= 380) break;
  }
  return selected;
}

function connectedRegions(cells, columns, rows) {
  const visited = new Set();
  const regions = [];
  const neighbors = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const cell of cells.values()) {
    if (visited.has(cell.id)) continue;
    const region = [cell];
    visited.add(cell.id);
    let sx = 0,
      sy = 0;
    for (let i = 0; i < region.length; i++) {
      const current = region[i];
      sx += current.column;
      sy += current.row;
      for (const [dx, dy] of neighbors) {
        const column = current.column + dx;
        const row = current.row + dy;
        if (column < 0 || column >= columns || row < 0 || row >= rows) continue;
        const id = row * columns + column;
        const next = cells.get(id);
        if (next?.family !== cell.family || visited.has(id)) continue;
        visited.add(id);
        region.push(next);
      }
    }
    const cx = sx / region.length,
      cy = sy / region.length;
    const distance = (p) =>
      Math.hypot(p.column - cx, p.row - cy) + p.jitter * 1.5;
    region.sort((a, b) => distance(a) - distance(b));
    const fromCenter = Math.hypot(cx - (columns - 1) / 2, cy - (rows - 1) / 2);
    regions.push({ family: cell.family, cells: region, fromCenter });
  }
  return regions.sort(
    (a, b) =>
      a.family - b.family ||
      b.cells.length - a.cells.length ||
      a.fromCenter - b.fromCenter,
  );
}

export function planPicture({ data, width, height, fine }, sheetWidth, sheetHeight) {
  const unit = Math.min(sheetWidth / width, sheetHeight / height) * 0.85;
  const originX = (sheetWidth - width * unit) / 2;
  const originY = (sheetHeight - height * unit) / 2;
  const random = createPourRandom(2391);
  const pixels = Array.from({ length: width * height }, (_, i) => {
    const offset = i * 4;
    const alpha = data[offset + 3] / 255;
    return [0, 1, 2].map((c) => 255 - (255 - data[offset + c]) * alpha);
  });
  const luminosity = pixels.map(luminance);
  const colorPoints = pixels.map(colorPoint);
  const palette = choosePalette(
    colorPoints.filter((_, i) => i % 3 === 0 && !isPaper(pixels[i])),
  );
  if (!palette.length) {
    const first = pixels.find((rgb) => !isPaper(rgb));
    if (!first) return { passes: [], totalDabs: 0 };
    palette.push(colorPoint(first));
  }

  const sampleAt = (x, y) =>
    Math.max(0, Math.min(height - 1, y)) * width +
    Math.max(0, Math.min(width - 1, x));
  const reserve = Uint8Array.from(luminosity, (light, i) => {
    if (isPaper(pixels[i])) return 255;
    const x = i % width;
    const y = Math.floor(i / width);
    const surround =
      (luminosity[sampleAt(x - 2, y)] +
        luminosity[sampleAt(x + 2, y)] +
        luminosity[sampleAt(x, y - 2)] +
        luminosity[sampleAt(x, y + 2)]) /
      4;
    const pale = smoothstep(211, 248, Math.min(...pixels[i]));
    const glint = smoothstep(198, 242, light) * smoothstep(8, 40, light - surround);
    return Math.round(255 * Math.max(pale, glint * 0.78));
  });
  function average(x, y, span) {
    const channels = [0, 0, 0];
    const xEnd = Math.min(width, x + span);
    const yEnd = Math.min(height, y + span);
    for (let j = y; j < yEnd; j++) {
      for (let i = x; i < xEnd; i++) {
        const rgb = pixels[j * width + i];
        for (let c = 0; c < 3; c++) channels[c] += rgb[c];
      }
    }
    return channels.map((v) => v / ((xEnd - x) * (yEnd - y)));
  }
  function makeGrid(stride, details = false) {
    const columns = Math.ceil(width / stride);
    const rows = Math.ceil(height / stride);
    const cells = new Map();
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const left = column * stride,
          top = row * stride;
        const rgb = average(left, top, stride);
        if (isPaper(rgb)) continue;
        const x = (left + Math.min(width, left + stride)) / 2;
        const y = (top + Math.min(height, top + stride)) / 2;
        const ix = Math.floor(x),
          iy = Math.floor(y);
        const w = sampleAt(ix - 1, iy),
          e = sampleAt(ix + 1, iy),
          n = sampleAt(ix, iy - 1),
          s = sampleAt(ix, iy + 1);
        const west = luminosity[w], east = luminosity[e];
        const north = luminosity[n], south = luminosity[s];
        const dx = east - west;
        const dy = south - north;
        const luma = luminance(rgb);
        let edge = Math.hypot(dx, dy);
        let angle = Math.atan2(-dy, dx);
        for (const ch of [1, 2]) {
          const cx = colorPoints[e][ch] - colorPoints[w][ch];
          const cy = colorPoints[s][ch] - colorPoints[n][ch];
          const variation = Math.hypot(cx, cy) * 0.60;
          if (variation <= edge) continue;
          edge = variation;
          angle = Math.atan2(-cy, cx);
        }
        const darkDetail = average(Math.max(0, ix - 1), Math.max(0, iy - 1), 3);
        const contrast = Math.max(0, luminance(darkDetail) - luma);
        const point = colorPoint(rgb);
        const neighborhood = colorPoint(darkDetail);
        const chroma = Math.max(
          0,
          Math.hypot(point[1], point[2]) -
            Math.hypot(neighborhood[1], neighborhood[2]),
        );
        const score = edge * 0.6 + contrast * 1.4 + chroma * 0.65;
        if (details && (score < 10 || luma > 218)) continue;
        const id = row * columns + column;
        cells.set(id, {
          id,
          row,
          column,
          x,
          y,
          rgb,
          score,
          edge,
          contrast,
          chroma,
          family: nearestColor(point, palette),
          angle: angle + Math.PI / 2,
          jitter: random(),
        });
      }
    }
    if (details && cells.size > 1700) {
      const byDetail = [...cells.values()].sort((a, b) => b.score - a.score);
      // Save a few marks in each area before spending the remaining budget.
      const selected = new Set();
      const tileCounts = new Map();
      const tileColumns = Math.ceil(columns / 12);
      for (const cell of byDetail) {
        const tile = Math.floor(cell.row / 12) * tileColumns +
          Math.floor(cell.column / 12);
        const hits = tileCounts.get(tile) ?? 0;
        if (hits >= 5) continue;
        selected.add(cell.id);
        tileCounts.set(tile, hits + 1);
      }
      for (const cell of byDetail) {
        if (selected.size >= 1700) break;
        selected.add(cell.id);
      }
      for (const id of cells.keys()) {
        if (!selected.has(id)) cells.delete(id);
      }
    }
    return connectedRegions(cells, columns, rows);
  }

  const paint = palette.map(() => []);
  const blends = [];
  const uniformMist = [];
  const glazes = palette.map(() => []);
  const details = palette.map(() => []);
  const accents = palette.map(() => []);
  const splashes = palette.map(() => []);
  function add(pass, cell, style) {
    const x = (originX + cell.x * unit) / sheetWidth;
    const y = (originY + cell.y * unit) / sheetHeight;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    pass.push({
      x,
      y,
      color: style.tool === 'water' ? '#000000' : hex(cell.rgb),
      ...style,
      radius: Math.max(1.1, style.radius * unit),
      seed: Math.floor(random() * 0x100000000),
    });
  }

  function addMist(pass, point, radius, water, beads) {
    for (const { dx, dy, ...style } of mistDabs(radius, water, beads, random)) {
      add(pass, { x: point.x + dx, y: point.y + dy }, style);
    }
  }

  // Evaluate the outline of each wash in source space. Centers are drawn
  // from a shuffled set and the long brush axis follows compatible color.
  const washRandom = createPourRandom(5491);
  const candidates = luminosity.map((_, index) => index);
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(washRandom() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const washCoverage = new Uint8Array(width * height);
  const mistCenters = [];
  for (const index of candidates) {
    if (washCoverage[index] || reserve[index] > 214) continue;
    const x = index % width + 0.5 + (washRandom() - 0.5) * 0.74;
    const y = Math.floor(index / width) + 0.5 + (washRandom() - 0.5) * 0.74;
    const point = colorPoints[index];
    function reach(angle, limit) {
      const dx = Math.cos(angle), dy = Math.sin(angle);
      for (let distance = 1.25; distance < limit; distance += 1.5) {
        const sx = Math.floor(x + dx * distance);
        const sy = Math.floor(y + dy * distance);
        if (sx < 0 || sx >= width || sy < 0 || sy >= height) return distance;
        const id = sy * width + sx;
        if (reserve[id] > 205 || colorDistance(point, colorPoints[id]) > 850)
          return distance;
      }
      return limit;
    }
    const startAngle = washRandom() * Math.PI;
    const limit = 8 + washRandom() * 10;
    let axis = startAngle;
    let axisReach = 0;
    let bestAxis = 0;
    for (let i = 0; i < 5; i++) {
      const angle = startAngle + i * Math.PI / 5;
      const front = reach(angle, limit);
      const back = reach(angle + Math.PI, limit);
      const shared = Math.min(front, back);
      const score = front + back + shared * 1.6;
      if (score <= bestAxis) continue;
      axis = angle;
      axisReach = shared;
      bestAxis = score;
    }
    const across = Math.min(reach(axis + Math.PI / 2, 10), reach(axis - Math.PI / 2, 10));
    const radius = Math.min(across, axisReach, 8.4) * (0.71 + washRandom() * 0.17);
    if (radius < 2.45) continue; // Narrow features are picked up by the form pass.
    const along = Math.min(radius * 2.05, axisReach * 0.96);
    const broad = radius >= 3.6;
    if (radius >= 4.2 && reserve[index] < 38) mistCenters.push({ x, y, radius });
    const cos = Math.cos(axis), sin = Math.sin(axis);
    const coverageRadius = Math.ceil(along);
    const sum = [0, 0, 0];
    let hits = 0;
    for (let sy = Math.max(0, Math.floor(y) - coverageRadius); sy <= Math.min(height - 1, Math.floor(y) + coverageRadius); sy++) {
      for (let sx = Math.max(0, Math.floor(x) - coverageRadius); sx <= Math.min(width - 1, Math.floor(x) + coverageRadius); sx++) {
        const dx = sx + 0.5 - x, dy = sy + 0.5 - y;
        if (((dx * cos + dy * sin) / along) ** 2 + ((dy * cos - dx * sin) / radius) ** 2 > 0.58)
          continue;
        const id = sy * width + sx;
        if (reserve[id] > 205 || colorDistance(point, colorPoints[id]) > 850)
          continue;
        washCoverage[id] = broad ? 2 : Math.max(1, washCoverage[id]);
        for (let channel = 0; channel < 3; channel++) sum[channel] += pixels[id][channel];
        hits++;
      }
    }
    const rgb = hits ? sum.map((v) => v / hits) : pixels[index];
    add(paint[nearestColor(point, palette)], { x, y, rgb }, {
      brush: 'pool',
      angle: -axis,
      radius,
      breadth: radius / along,
      water: broad ? 0.48 + washRandom() * 0.16 : 0.30 + washRandom() * 0.18,
      strength: broad ? 0.29 + washRandom() * 0.10 : 0.19 + washRandom() * 0.08,
    });
  }

  // Shift the brush center within compatible color. The analysis grid is used
  // for comparing neighboring tones, and brush placement has its own sampling.
  const placement = createPourRandom(13769);
  function offCenter(cell, reach) {
    const origin = colorPoint(cell.rgb);
    for (let attempt = 0; attempt < 4; attempt++) {
      const angle = placement() * Math.PI * 2;
      const distance = reach * (0.25 + placement() * 0.75);
      const x = cell.x + Math.cos(angle) * distance;
      const y = cell.y + Math.sin(angle) * distance;
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const index = sampleAt(Math.floor(x), Math.floor(y));
      if (reserve[index] > 145 || colorDistance(origin, colorPoints[index]) > 760) continue;
      return { x, y, rgb: mixColor(cell.rgb, pixels[index], 0.32) };
    }
    return cell;
  }

  const forms = makeGrid(3);
  const formColumns = Math.ceil(width / 3);
  const formCells = new Map(
    forms.flatMap(({ cells }) => cells.map((cell) => [cell.id, cell])),
  );
  const mistTiles = new Set();
  const mistTileSize = 10;
  const mistColumns = Math.ceil(width / mistTileSize);
  const shadows = palette.map(() => []);
  for (const { family, cells } of forms) {
    for (const cell of cells) {
      let transition = false;
      if (cell.edge < 35) {
        // Test each shared border once. A real gradient has intermediate colors
        // on both sides, whereas a sharp seam jumps between the two endpoints.
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          const column = cell.column + dx;
          if (column >= formColumns) continue;
          const neighbor = formCells.get((cell.row + dy) * formColumns + column);
          if (!neighbor || neighbor.edge >= 35) continue;
          const delta = cell.rgb.map((value, c) => neighbor.rgb[c] - value);
          const distance = Math.hypot(...delta);
          if (distance < 4.5 || distance > 78) continue;
          let smooth = true;
          for (const t of [0.25, 0.5, 0.75]) {
            const ix = Math.floor(cell.x + (neighbor.x - cell.x) * t);
            const iy = Math.floor(cell.y + (neighbor.y - cell.y) * t);
            const index = sampleAt(ix, iy);
            const error = pixels[index].map(
              (value, c) => value - cell.rgb[c] - delta[c] * t,
            );
            if (reserve[index] > 55 || Math.hypot(...error) > distance * 0.23 + 2) {
              smooth = false;
              break;
            }
          }
          if (!smooth) continue;
          transition = true;
          const center = {
            x: (cell.x + neighbor.x) / 2,
            y: (cell.y + neighbor.y) / 2,
          };
          const tile = Math.floor(center.y / mistTileSize) * mistColumns +
            Math.floor(center.x / mistTileSize);
          if (mistTiles.has(tile)) break;
          mistTiles.add(tile);
          addMist(blends, center, 3.4, 1.24, 3);
          break;
        }
      }
      const broadTone = average(
        Math.max(0, Math.floor(cell.x) - 5),
        Math.max(0, Math.floor(cell.y) - 5),
        11,
      );
      const depth = luminance(broadTone) - luminance(cell.rgb);
      if (depth > 12 && cell.edge < 40) {
        shadows[family].push({ cell, depth });
      }
      const wash = washCoverage[sampleAt(Math.floor(cell.x), Math.floor(cell.y))];
      if (wash === 2 && cell.edge < 20 && depth < 9 && cell.jitter > 0.24) continue;
      const soft = cell.edge < 32;
      const point = offCenter(cell, soft ? 1.82 : 1.25);
      add(paint[family], point, {
        brush: 'drop',
        angle: cell.angle + (placement() - 0.5) * (soft ? 1.7 : 0.65),
        breadth: 0.57 + placement() * 0.41,
        radius: (soft ? 2.63 : 1.98) * (0.73 + placement() * 0.55),
        water: soft ? 0.40 : 0.23,
        strength: transition ? 0.28 : soft ? 0.36 : 0.31,
      });
    }
  }

  for (const [family, candidates] of shadows.entries()) {
    const glazed = new Set();
    for (const { cell, depth } of candidates.sort((a, b) => b.depth - a.depth)) {
      const { column, row } = cell;
      if (glazed.has(cell.id)) continue;
      const right = Math.min(formColumns - 1, column + 1);
      for (let y = Math.max(0, row - 1); y <= row + 1; y++) {
        for (let x = Math.max(0, column - 1); x <= right; x++) {
          glazed.add(y * formColumns + x);
        }
      }
      add(
        glazes[family],
        offCenter(cell, 2.15),
        {
          brush: 'wash',
          radius: 2.9 + placement() * 1.85,
          water: 0.19,
          strength: 0.13 + Math.min(0.12, depth / 500),
        },
      );
    }
  }

  const detail = makeGrid(1, true);
  for (const { family, cells } of detail) {
    for (const cell of cells) {
      if (cell.score < 18 || cell.jitter < 0.34) continue;
      const x = Math.max(0, Math.floor(cell.x) - 1);
      const y = Math.max(0, Math.floor(cell.y) - 1);
      const hardEdge = smoothstep(25, 66, cell.edge);
      const point = offCenter(cell, 0.79 + hardEdge * 0.25);
      add(details[family], {
        ...point,
        rgb: mixColor(point.rgb, average(x, y, 3), 0.30 + 0.39 * hardEdge),
      }, {
        brush: 'wash',
        radius: 1.15 + 0.50 * hardEdge + cell.jitter * 0.38,
        water: 0.13 + 0.10 * hardEdge + cell.jitter * 0.08,
        strength: 0.15 + Math.min(0.27, (cell.contrast + cell.chroma) / 115),
      });
    }
  }

  // Deposit translucent droplets inside a color region. Check the center
  // and the surrounding paper so the spray stays within the painted object.
  const textureTiles = new Set();
  const textureTile = 12;
  const textureColumns = Math.ceil(width / textureTile);
  const textureRandom = createPourRandom(9028);
  for (const { family, cells } of forms) {
    const ranked = cells.map((cell) => {
      const x = Math.max(0, Math.floor(cell.x) - 2);
      const y = Math.max(0, Math.floor(cell.y) - 2);
      const rgb = average(x, y, 5);
      const local = colorPoint(rgb);
      const variance = Math.sqrt(colorDistance(colorPoint(cell.rgb), local));
      return { cell, rgb, local, variance };
    }).sort((a, b) => b.variance - a.variance);
    for (const { cell, rgb, local, variance } of ranked) {
      if (variance < 4 || variance > 38 || cell.edge > 29 || luminance(rgb) > 233)
        continue;
      if (cell.x < 4 || cell.x > width - 4 || cell.y < 4 || cell.y > height - 4)
        continue;
      const tile = Math.floor(cell.y / textureTile) * textureColumns +
        Math.floor(cell.x / textureTile);
      if (textureTiles.has(tile)) continue;
      const count = 2 + Math.floor(textureRandom() * 5);
      let placed = 0;
      for (let i = 0; i < count; i++) {
        const angle = textureRandom() * Math.PI * 2;
        const distance = 0.55 + textureRandom() * 3.65;
        const x = cell.x + Math.cos(angle) * distance;
        const y = cell.y + Math.sin(angle) * distance;
        if (x < 2 || x > width - 2 || y < 2 || y > height - 2) continue;
        const ix = Math.floor(x), iy = Math.floor(y);
        const samples = [[0, 0], [-2, 0], [2, 0], [0, -2], [0, 2]];
        if (samples.some(([dx, dy]) => {
          const at = sampleAt(ix + dx, iy + dy);
          return reserve[at] > 64 || colorDistance(colorPoints[at], local) > 640;
        })) continue;
        const source = pixels[sampleAt(ix, iy)];
        const radius = 0.32 + textureRandom() ** 2 * 1.34;
        add(splashes[family], {
          x,
          y,
          rgb: mixColor(source, rgb, 0.45),
        }, {
          brush: 'drop',
          angle,
          breadth: 0.70 + textureRandom() * 0.27,
          radius,
          water: 0.13 + textureRandom() * 0.21,
          strength: 0.25 + textureRandom() * 0.22,
        });
        placed++;
      }
      if (placed) textureTiles.add(tile);
    }
  }
  if (fine) {
    for (const mark of fineStrokes(fine)) {
      const family = nearestColor(colorPoint(mark.rgb), palette);
      const radius = 0.40 + 0.18 * random();
      const halfLength = mark.length * width / fine.width / 2 + radius;
      const x = (mark.x + 0.5) * width / fine.width;
      const y = (mark.y + 0.5) * height / fine.height;
      const surround = average(Math.max(0, Math.floor(x) - 1), Math.max(0, Math.floor(y) - 1), 3);
      add(accents[family], {
        x,
        y,
        rgb: mixColor(surround, mark.rgb, 0.46),
      }, {
        brush: 'line',
        angle: mark.angle,
        breadth: Math.max(0.12, radius / halfLength),
        radius,
        water: 0.09 + 0.08 * random(),
        strength: 0.15 + Math.min(0.29, mark.best / 115),
      });
    }
  }
  // Pick pigment from the visible silhouette facing each side. Sample the
  // outer strip directly so bright sky and colored signs can both emit drops.
  const edgeSplashes = [];
  const edgeSeed = data[(Math.floor(height / 3) * width + Math.floor(width / 2)) * 4];
  const edgeRandom = createPourRandom(8249 + edgeSeed);
  for (const [normalX, normalY] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const vertical = normalX !== 0;
    const length = vertical ? height : width;
    const depth = vertical ? width : height;
    const margin = (vertical ? originX : originY) / unit;
    const gaps = [];
    const groups = Math.max(1, Math.min(2, Math.round(length / 82 + edgeRandom())));
    for (let i = 0; i <= groups; i++) gaps.push(0.28 + edgeRandom() ** 2 * 1.65);
    const spacing = length / gaps.reduce((sum, gap) => sum + gap, 0);
    let target = 0;
    for (let group = 0; group < groups; group++) {
      target += gaps[group] * spacing;
      const window = Math.max(1, Math.min(7, spacing * 0.28));
      const start = Math.max(0, Math.floor(target - window));
      const end = Math.min(length, Math.ceil(target + window));
      let anchor;
      let best = -Infinity;
      for (let along = start; along < end; along++) {
        for (let inset = 0; inset < Math.ceil(depth * 0.20); inset++) {
          const cross = normalX + normalY < 0 ? inset : depth - 1 - inset;
          const x = vertical ? cross : along;
          const y = vertical ? along : cross;
          const index = sampleAt(x, y);
          if (reserve[index] > 100 || luminosity[index] > 236) continue;
          const [, redGreen, blueYellow] = colorPoints[index];
          const score = -Math.abs(along - target) - inset * 1.1 +
            Math.min(8, Math.hypot(redGreen, blueYellow) * 0.10) +
            (236 - luminosity[index]) * 0.022;
          if (score > best) {
            best = score;
            anchor = { x: x + 0.5, y: y + 0.5, rgb: pixels[index], inset };
          }
          break;
        }
      }
      if (!anchor) continue;
      const reach = Math.min(17, (margin + anchor.inset + 0.5) * 0.84);
      const energy = edgeRandom();
      const spread = reach * (0.20 + energy * 0.72);
      const count = 2 + Math.floor(edgeRandom() ** 1.25 * 5);
      const drift = (edgeRandom() - 0.5) * 1.8;
      const fan = 1.5 + edgeRandom() * 5;
      for (let i = 0; i < count; i++) {
        const size = edgeRandom();
        const radius = size < 0.68 ? 0.20 + size * 0.50 :
          size < 0.94 ? 0.60 + (size - 0.68) * 2.4 :
            1.25 + edgeRandom() * (0.25 + energy * 0.9);
        const out = i === count - 1 && energy > 0.55
          ? reach * (0.86 + edgeRandom() * 0.14)
          : spread * (0.22 + edgeRandom() ** 1.45 * 0.78);
        const across = out * drift + (edgeRandom() - edgeRandom()) * (fan + out * 0.35);
        const dx = normalX * out - normalY * across;
        const dy = normalY * out + normalX * across;
        add(edgeSplashes, {
          x: anchor.x + dx,
          y: anchor.y + dy,
          rgb: anchor.rgb,
        }, {
          brush: 'drop',
          angle: Math.atan2(-dy, dx),
          breadth: 0.48 + edgeRandom() * 0.50,
          radius,
          water: 0.09 + edgeRandom() * 0.17 + Math.min(0.20, radius * 0.085),
          strength: 0.35 + edgeRandom() * 0.25 + Math.min(0.15, radius * 0.10),
        });
      }
    }
  }

  // A little extra water inside broad, nearly uniform washes makes gentle
  // blooms. Leave transitions and the paper's light areas out of this pass.
  const gentleMist = createPourRandom(4638);
  const misted = [];
  for (const area of mistCenters) {
    const x = Math.floor(area.x), y = Math.floor(area.y);
    if (x < 5 || x >= width - 5 || y < 5 || y >= height - 5) continue;
    const center = colorPoints[sampleAt(x, y)];
    const offsets = [[-4, 0], [4, 0], [0, -4], [0, 4], [-3, -3], [3, 3], [-3, 3], [3, -3]];
    if (offsets.some(([dx, dy]) => {
      const id = sampleAt(x + dx, y + dy);
      return reserve[id] > 42 || colorDistance(center, colorPoints[id]) > 160;
    })) continue;
    const spacing = 12 + gentleMist() * 8;
    if (misted.some((point) => Math.hypot(point.x - area.x, point.y - area.y) < spacing))
      continue;
    addMist(uniformMist, area, Math.min(4.4, area.radius * 0.74), 0.62 + gentleMist() * 0.18, 3);
    misted.push(area);
  }

  const passes = [
    { title: 'Пишем заливки по цветам', drying: 1.3, dabs: paint.flat() },
    { title: 'Смягчаем переходы туманом', drying: 1, dabs: blends },
    { title: 'Увлажняем однотонные заливки', drying: 1, dabs: uniformMist },
    { title: 'Даём заливкам схватиться', drying: 10, settle: 0.48 },
    { title: 'Накладываем прозрачные тени', drying: 4.6, dabs: glazes.flat() },
    { title: 'Пишем детали кистью', drying: 3.3, dabs: details.flat() },
    { title: 'Смягчаем переходы в мелких деталях', drying: 5, dabs: accents.flat() },
    { title: 'Добавляем брызгами фактуру предметам', drying: 3.8, dabs: splashes.flat() },
    { title: 'Наносим брызги по краям', drying: 3.8, dabs: edgeSplashes },
    { title: 'Даём краске подсохнуть', drying: 6, settle: 0.38 },
  ].filter(({ dabs }) => !dabs || dabs.length > 0);
  return {
    passes,
    totalDabs: passes.reduce((sum, pass) => sum + (pass.dabs?.length ?? 0), 0),
    reserve,
    bounds: [
      originX / sheetWidth,
      originY / sheetHeight,
      (width * unit) / sheetWidth,
      (height * unit) / sheetHeight,
    ],
  };
}
