export function makeWhiteParchment(parchment, width, height) {
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  const ctx = surface.getContext('2d');
  ctx.fillStyle = '#faf8f2';
  ctx.fillRect(0, 0, width, height);
  if (!parchment) return surface;
  ctx.save();
  ctx.filter = 'grayscale(1) contrast(1.24) brightness(1.18)';
  ctx.globalAlpha = 0.79;
  const crop = (parchment.width * height) / width;
  ctx.drawImage(
    parchment,
    0,
    (parchment.height - crop) / 2,
    parchment.width,
    crop,
    0,
    0,
    width,
    height,
  );
  ctx.restore();
  const light = ctx.createRadialGradient(
    width * 0.36,
    height * 0.22,
    35,
    width * 0.48,
    height * 0.43,
    width * 0.68,
  );
  light.addColorStop(0, '#fffdf7a3');
  light.addColorStop(0.53, '#fffdf727');
  light.addColorStop(1, '#bdb7b039');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);
  return surface;
}

export function makeKeyImprint(sprite, parchment) {
  const surface = document.createElement('canvas');
  surface.width = sprite.width;
  surface.height = sprite.height;
  const ctx = surface.getContext('2d');
  ctx.filter = 'blur(7px)';
  ctx.globalAlpha = 0.46;
  ctx.drawImage(sprite, 0, 3);
  ctx.filter = 'blur(3px)';
  ctx.globalAlpha = 0.31;
  ctx.drawImage(sprite, -2, 1);
  ctx.filter = 'none';
  ctx.globalAlpha = 1;
  ctx.drawImage(sprite, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-in';
  const ink = ctx.createLinearGradient(70, 96, 412, 202);
  ink.addColorStop(0, '#3b577f');
  ink.addColorStop(0.36, '#4d698d');
  ink.addColorStop(0.65, '#427679');
  ink.addColorStop(1, '#5d497e');
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, surface.width, surface.height);
  if (parchment) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.filter = 'grayscale(1) contrast(1.4)';
    ctx.globalAlpha = 0.13;
    ctx.drawImage(parchment, 0, 0, surface.width, surface.height);
  }
  return surface;
}

// A transparent glaze of clustered pigment, concentrated away from the wet edge.
export function makeBloodGlaze(random) {
  const size = 192;
  const surface = document.createElement('canvas');
  surface.width = surface.height = size;
  const ctx = surface.getContext('2d');
  const pixels = ctx.createImageData(size, size);
  const stride = 48;
  const samples = Array.from({ length: stride * stride }, random);
  function noise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const u = x - ix;
    const v = y - iy;
    const s = u * u * (3 - 2 * u);
    const t = v * v * (3 - 2 * v);
    const i = iy * stride + ix;
    return (
      (samples[i] * (1 - s) + samples[i + 1] * s) * (1 - t) +
      (samples[i + stride] * (1 - s) + samples[i + stride + 1] * s) * t
    );
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x / size;
      const py = y / size;
      const broad = noise(px * 7 + 3, py * 8 + 5);
      const granule = noise(px * 41 + 2, py * 42 + 2);
      const fiber = noise(px * 19 + 5, py * 37 + 3);
      const flow = noise(px * 15 + 10, py * 14 + 9);
      const r = Math.hypot((px - 0.49) * 1.96, (py - 0.51) * 2.08)
        + (broad - .5) * .38 + (flow - .5) * .16;
      const taper = Math.max(0, Math.min(1, (1 - r) / .19));
      const body = Math.max(0, 1 - r) ** .78;
      const tide = Math.exp(-((r - .81) ** 2) * 270) * Math.max(0, flow - .38);
      const clusters = broad * .53 + fiber * .29 + granule * .18;
      const offset = (y * size + x) * 4;
      pixels.data[offset] = 78 + broad * 34 + granule * 10;
      pixels.data[offset + 1] = 19 + fiber * 19;
      pixels.data[offset + 2] = 27 + flow * 20;
      pixels.data[offset + 3] = Math.min(156,
        taper * taper * (3 - 2 * taper) * (body * (20 + clusters ** 1.8 * 255) + tide * 115));
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return surface;
}

export function makeBloodStain(variant) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(size, size);
  const phase = variant * 1.89;
  const warm = [[151, 33, 44], [125, 26, 43], [157, 40, 47], [125, 34, 42]][variant];
  const smooth = (a, b, value) => {
    const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = (x + .5) * 2 / size - 1;
      const py = (y + .5) * 2 / size - 1;
      const angle = Math.atan2(py, px);
      const contour = .82 + .086 * Math.sin(angle * 3 + phase)
        + .055 * Math.cos(angle * 5 - phase) + .029 * Math.sin(angle * 9 + phase)
        + .013 * Math.cos(angle * 16 - phase);
      const radius = Math.hypot(px, py) / contour;
      if (radius >= 1) continue;

      const drift = Math.sin(px * 7 + py * 4 + phase) * Math.cos(py * 6 - px * 3) * .5
        + .22 * Math.sin(px * 17 + Math.sin(py * 12 + phase));
      const wash = Math.pow(Math.max(0, 1 - radius * .94), .67);
      const core = wash * (.70 + drift * .19);
      const rim = Math.exp(-((radius - .88) ** 2) * 120) * (.028 + .066 * Math.max(0, drift));
      const edge = 1 - smooth(.88, 1, radius);
      const depth = Math.max(0, core + rim);
      const offset = (y * size + x) * 4;
      pixels.data[offset] = warm[0] - depth * 30 + drift * 9;
      pixels.data[offset + 1] = warm[1] - depth * 21 + radius * 19;
      pixels.data[offset + 2] = warm[2] - depth * 14 + radius * 15;
      pixels.data[offset + 3] = 255 * edge * depth;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}
