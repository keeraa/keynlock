/** Shared mode transitions, reset and shackle-unlock rules. No scene construction. */
import { WRENCH_TO_PLATE_SYMBOL } from '../mechanisms/plate-symbols.js';
import { resetLockMotion } from './lock-state-transitions.js';
import { replaceKeyProfile } from '../geometry/key-profile.js';

export function createLockSession({ state, modeDetails, mechanismRegistry, showMode = () => {},
  getPinPuzzle, setPinPuzzle, getPinXs, pinKey, pickRig, tensionRig, makeKeyProfile,
  restoreShackle, resetPicking, rerollBinding=()=>{}, status, startPinPuzzle, renderPinPuzzleUI,
  updateButtons, shackleBody, puzzleReady, puzzleNotice, puzzleDamage, puzzleComplete,
  platePuzzle, renderPlateUI, renderRotaryUI = () => {}, rotaryNotice = () => {} }) {
  function resetRotary() {
    if (state.mode !== 'code' && state.mode !== 'disc') return;
    state.rotary?.reset(state.mode);
    rotaryNotice('');
    renderRotaryUI();
  }
  function resetPlates() {
    platePuzzle.reset();
    platePuzzle.selectTool(WRENCH_TO_PLATE_SYMBOL[state.selectedTension]);
    renderPlateUI();
  }
  function setMode(mode) {
    setPinPuzzle(null);
    state.mode = mode;
    resetLockMotion(state);
    state.picking = false;
    restoreShackle();
    resetPicking();
    mechanismRegistry.activate(mode);
    showMode(mode);
    replaceKeyProfile(pinKey, makeKeyProfile);
    pinKey.rig.visible = true; pickRig.visible = false; tensionRig.visible = false;
    if (mode === 'plate') resetPlates();
    resetRotary();
    status(`Выбран ${modeDetails[mode].title.toLowerCase()} механизм`);
    if (mode === 'pin') {
      startPinPuzzle(state.pinSetup.type, state.pinSetup.level);
      return;
    }
    renderPinPuzzleUI();
    updateButtons();
  }
  function reset() {
    mechanismRegistry.reset(state.mode);
    if (state.mode === 'plate') {
      resetPlates();
      resetLockMotion(state, { clearWrong: false });
      restoreShackle(); status(`${platePuzzle.model.plateCount} пластин перемешаны.`); updateButtons();
      return;
    }
    const pinPuzzle = getPinPuzzle();
    if (state.mode === 'pin' && pinPuzzle) {
      startPinPuzzle(pinPuzzle.type, pinPuzzle.level);
      return;
    }
    resetLockMotion(state);
    restoreShackle();
    resetPicking();
    if(state.mode==='pin')rerollBinding();
    replaceKeyProfile(pinKey, makeKeyProfile);
    resetRotary();
    status(''); updateButtons();
  }
  function attemptShackleOpen() {
    const pinPuzzle = getPinPuzzle();
    if (shackleBody.released) { status('Дужка уже на поверхности. Сброс восстановит замок.'); return; }
    if (state.turnTarget) { status('Дужка освобождается из корпуса'); return; }
    if (state.mode === 'plate') {
      if (!platePuzzle.isSolved()) {
        shackleBody.shaking = 1;
        status(`Пластинчатый замок закрыт: подбери общий узор и выставь все ${platePuzzle.model.plateCount} штифтов на позицию 4.`);
        return;
      }
      state.insertTarget = 1; state.insertP = 1;
      state.turnTarget = 1; state.unlockTarget = 1;
      status(`Все ${platePuzzle.model.plateCount} пластин на линии среза — дужка освобождается.`);
      updateButtons();
      return;
    }
    if (state.mode === 'pin' && pinPuzzle) {
      if (pinPuzzle.over) { puzzleNotice('Отмычки закончились. Нажми «Сброс».', true); return; }
      if (!state.insertTarget || state.insertP < .95) { puzzleNotice('Сначала дождись вставки отмычки.'); return; }
      if (!puzzleReady(pinPuzzle)) {
        if(pinPuzzle.type==='pinflight'){puzzleNotice('Сначала поймай все штифты.');return;}
        shackleBody.shaking = 1;
        puzzleDamage('Рано открывать: штифты ещё не выставлены', 'early'); return;
      }
      puzzleComplete(); return;
    }
    if (state.mode === 'code' || state.mode === 'disc') {
      const code = state.mode === 'code';
      if (!code && (!state.insertTarget || state.insertP < .96)) {
        rotaryNotice('Сначала вставь ключ.');
        return;
      }
      if (!state.rotary?.isSolved(state.mode)) {
        shackleBody.shaking = 1;
        rotaryNotice(code ? 'Комбинация не подошла. Сверь цифры с запиской.' :
          'Рисунок не совпал. Проверь порядок знаков слева направо.');
        return;
      }
      state.turnTarget = 1; state.unlockTarget = 1;
      rotaryNotice(code ? 'Код принят. Дужка освобождается.' : 'Все диски выставлены. Дужка освобождается.');
      renderRotaryUI(); updateButtons();
      return;
    }
    const ready = state.insertTarget && state.insertP > .95 &&
      !(state.mode === 'pin' && state.wrong) &&
      !(state.mode === 'pin' && state.picking && state.pinSetCount < getPinXs().length);
    if (!ready) {
      shackleBody.shaking = 1;
      status('Дужка заперта: механизм слегка дрожит, но не открывается');
      return;
    }
    state.turnTarget = 1; state.unlockTarget = 1;
    status('Механизм разблокирован: дужка выходит из гнёзд и падает');
    updateButtons();
  }
  return { setMode, reset, attemptShackleOpen };
}
