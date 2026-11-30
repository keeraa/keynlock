export function drawFallingDrop(ctx, x, y, size, flight, kind = 'water') {
  const red = kind === 'red';
  const watercolor = kind === 'burgundy';
  const fall = flight * flight;
  const height = 183 * (1 - fall);
  const squash = Math.max(0, (flight - 0.91) / 0.09);
  ctx.save();
  ctx.translate(x + 6 * (1 - flight), y - height);
  ctx.scale(size * (1 + squash * 0.41), size * (1.19 - squash * 0.43));
  ctx.beginPath();
  ctx.moveTo(-0.06, -1.19 + squash * 0.37);
  ctx.bezierCurveTo(0.11, -0.78, 0.97, -0.46, 0.97, 0.22);
  ctx.bezierCurveTo(0.98, 1.31, -0.96, 1.28, -0.99, 0.25);
  ctx.bezierCurveTo(-0.98, -0.34, -0.32, -0.68, -0.06, -1.19 + squash * 0.37);
  const body = ctx.createRadialGradient(-0.3, -0.33, 0.03, 0.05, 0.14, 1.13);
  const colors = watercolor
    ? ['#e8abb6c4', '#b35873d9', '#852742ee', '#65162ee2', '#761f36a8']
    : red
      ? ['#ffafa0', '#e96a65', '#ba213e', '#981c3c', '#60132c']
      : ['#ffffff', '#f0ece387', '#acaea342', '#687a9570', '#535c6a9e'];
  [0, 0.24, 0.59, 0.86, 1].forEach((stop, i) =>
    body.addColorStop(stop, colors[i]),
  );
  ctx.fillStyle = body;
  ctx.fill();
  if (watercolor) {
    ctx.clip();
    const bloom = ctx.createRadialGradient(0.22, 0.34, 0.06, 0.16, 0.4, 0.77);
    bloom.addColorStop(0, '#52102673');
    bloom.addColorStop(0.55, '#8b2b4a45');
    bloom.addColorStop(1, '#8b2b4a00');
    ctx.fillStyle = bloom;
    ctx.fillRect(-1.1, -1.25, 2.2, 2.5);
  } else {
    ctx.fillStyle = red ? '#ffe0c7b5' : '#fffffff0';
    ctx.beginPath();
    ctx.ellipse(-0.36, -0.32, 0.105, 0.27, 0.48, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function rainDab(drop, age, color, stamp) {
  if (age !== 0 && age !== 3 && age !== 7 && age !== 13) return;
  const radius = drop.radius * (0.48 + (0.52 * age) / 13);
  stamp(drop.x, drop.y, radius * 1.15, color, 1.33, 0, 'water');
  stamp(drop.x, drop.y, radius, color, 0, 0, 'lift');
}

export function drawRainDrop(ctx, drop, age) {
  if (age >= -drop.duration && age < 0) {
    drawFallingDrop(ctx, drop.x, drop.y, drop.size, 1 + age / drop.duration);
  } else if (age >= 0 && age < 0.095) {
    const spread = age / 0.095;
    ctx.beginPath();
    ctx.ellipse(
      drop.x,
      drop.y,
      drop.size * (0.42 + 1.4 * spread),
      drop.size * (0.29 + 0.92 * spread),
      0,
      0,
      Math.PI * 2,
    );
    ctx.strokeStyle = `rgba(255, 249, 236, ${0.38 * (1 - spread)})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}
