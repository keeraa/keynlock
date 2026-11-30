/** Fictional digit and symbol puzzles. Wheel input is independent of the 3D models. */
export const DISC_MARKS = ['●', '▲', '■', '◆', '✚', '✦', '☾', '✿'];

const rules = { code: { count: 3, positions: 10 }, disc: { count: 6, positions: DISC_MARKS.length } };
const wrap = (value, size) => ((value % size) + size) % size;

export function createRotaryPuzzles(random) {
  const puzzles = {};
  const roll = size => Math.floor(random() * size);

  function reset(mode) {
    const { count, positions } = rules[mode];
    const targets = Array.from({ length: count }, () => roll(positions));
    const wheels = targets.map(target => {
      const start = mode === 'code' ? 0 : wrap(target + 1 + roll(positions - 1), positions);
      return { target, start, moves: 0 };
    });
    // With all wheels at zero, the code must still require a move.
    if (mode === 'code' && wheels.every(wheel => wheel.target === 0)) wheels[1].target = 1;
    return puzzles[mode] = { wheels, positions, selected: 0, dialMoves: 0 };
  }

  function get(mode) { return puzzles[mode]; }
  function value(puzzle, wheel) { return wrap(wheel.start + wheel.moves, puzzle.positions); }
  function angle(puzzle, wheel) { return (wheel.start + wheel.moves - wheel.target) * 2 * Math.PI / puzzle.positions; }
  function matches(puzzle) { return puzzle.wheels.filter(wheel => value(puzzle, wheel) === wheel.target).length; }
  function isSolved(mode) {
    const puzzle = get(mode);
    return Boolean(puzzle && matches(puzzle) === puzzle.wheels.length);
  }

  function select(mode, index) {
    const puzzle = get(mode);
    if (!puzzle?.wheels[index]) return;
    puzzle.selected = index;
  }

  function adjust(mode, delta) {
    const puzzle = get(mode);
    if (!puzzle) return;
    puzzle.wheels[puzzle.selected].moves += delta;
    puzzle.dialMoves += delta;
  }

  return { reset, get, value, angle, matches, isSolved, select, adjust };
}
