import { DISC_MARKS } from '../gameplay/rotary-puzzle.js';

export function createRotaryPanel({ $, document, state, dispatch }) {
  const list = $('rotaryWheels');
  const send = command => dispatch(command, { source: 'ui' });
  const slots = Array.from({ length: 6 }, (_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button rotary-wheel';
    const number = document.createElement('small');
    number.textContent = index + 1;
    const mark = document.createElement('strong');
    button.append(number, mark);
    button.addEventListener('click', () => send({ type: 'rotary-select', index }));
    list.append(button);
    return { button, mark };
  });
  const down = $('rotaryDown'), up = $('rotaryUp');
  down.addEventListener('click', () => send({ type: 'rotary-adjust', delta: -1 }));
  up.addEventListener('click', () => send({ type: 'rotary-adjust', delta: 1 }));

  function render() {
    const { mode, rotary } = state;
    const puzzle = rotary.get(mode);
    if (!puzzle) return;
    const code = mode === 'code';
    const editable = !state.turnTarget && (code || Boolean(state.insertTarget));
    $('rotaryClue').textContent = code
      ? codeClue(puzzle.wheels)
      : 'Рисунок слева направо · ' + puzzle.wheels.map(wheel => DISC_MARKS[wheel.target]).join('  ');
    $('rotaryProgress').textContent = code ? '' : `${rotary.matches(puzzle)} из 6 совпало`;
    for (const [index, { button, mark }] of slots.entries()) {
      const wheel = puzzle.wheels[index];
      button.hidden = !wheel;
      if (!wheel) continue;
      const value = rotary.value(puzzle, wheel);
      mark.textContent = code ? value : DISC_MARKS[value];
      button.disabled = !editable;
      button.setAttribute('aria-pressed', String(index === puzzle.selected));
      button.setAttribute('aria-label', `${code ? 'Разряд' : 'Диск'} ${index + 1} · ${mark.textContent}`);
    }
    down.disabled = up.disabled = !editable;
  }
  return { render, announce: message => { $('rotaryFeedback').textContent = message; } };
}

function codeClue(wheels) {
  const [first, second, third] = wheels.map(wheel => wheel.target);
  return `Записка · первая цифра — ${first}, сумма первых двух — ${first + second}, сумма последних двух — ${second + third}.`;
}
