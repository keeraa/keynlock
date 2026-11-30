// A soft wetting footprint plus smaller beads, in the caller's coordinate units.
export function* mistDabs(radius, water, beads, random = Math.random) {
  if (water <= 0) return;
  yield { dx: 0, dy: 0, tool: 'water', brush: 'wash', radius, water: water * 0.28 };
  for (let i = 0; i < beads; i++) {
    const angle = random() * Math.PI * 2;
    const distance = radius * random() ** 0.8;
    yield {
      dx: Math.cos(angle) * distance,
      dy: Math.sin(angle) * distance,
      tool: 'water',
      brush: 'round',
      radius: radius * (0.028 + random() ** 2 * 0.07),
      water: water * 0.22,
    };
  }
}
