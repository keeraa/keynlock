// Sample the same centered crop that the transition will reveal.
export function sampleBrushZones(art, width, height, bands) {
  const columns = 5;
  if (!art) return bands.map(() => Array(columns).fill('#fcf6e5'));
  const sample = document.createElement('canvas');
  sample.width = 100;
  sample.height = Math.round((100 * height) / width);
  const ctx = sample.getContext('2d', { willReadFrequently: true });
  const scale = Math.max(sample.width / art.width, sample.height / art.height);
  const w = art.width * scale;
  const h = art.height * scale;
  ctx.drawImage(art, (sample.width - w) / 2, (sample.height - h) / 2, w, h);
  const { data } = ctx.getImageData(0, 0, sample.width, sample.height);
  return bands.map((bandY) =>
    Array.from({ length: columns }, (_, column) => {
      const x0 = (column * sample.width) / columns;
      const x1 = ((column + 1) * sample.width) / columns;
      const y0 = Math.max(
        0,
        Math.floor(((bandY - 67) / height) * sample.height),
      );
      const y1 = Math.min(
        sample.height,
        Math.ceil(((bandY + 24) / height) * sample.height),
      );
      const groups = new Map();
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const offset = (y * sample.width + x) * 4;
          const r = data[offset],
            g = data[offset + 1],
            b = data[offset + 2];
          const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
          const group = groups.get(key) ?? [0, 0, 0, 0, 0];
          const variation = Math.max(r, g, b) - Math.min(r, g, b);
          group[0] += 1 + variation / 95;
          group[1] += r;
          group[2] += g;
          group[3] += b;
          group[4]++;
          groups.set(key, group);
        }
      }
      let dominant = [0, 252, 246, 229, 1];
      for (const group of groups.values())
        if (group[0] > dominant[0]) dominant = group;
      const [, r, g, b, count] = dominant;
      return `rgb(${Math.round(r / count)} ${Math.round(g / count)} ${Math.round(b / count)})`;
    }),
  );
}
