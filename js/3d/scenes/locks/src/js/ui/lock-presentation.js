import {modeDetails,pinPuzzleModes} from '../gameplay/modes.js';

const FREE_HINT='Клик по дужке или пробел — попытка открыть замок. ЛКМ — вращение · ПКМ — сдвиг · Колесо — масштаб.';

/** The lab's DOM projection of mode, challenge and tool selection. */
export function createLockPresentation({$,document}){
  function showMode(mode){
    $('modeTitle').textContent = modeDetails[mode].title;
    $('modeDescription').textContent = modeDetails[mode].description;
    $('pinFinishControls').style.display = mode === 'pin' ? 'block' : 'none';
    $('pinGamesSection').style.display = mode === 'pin' ? 'block' : 'none';
    const rotary = mode === 'code' || mode === 'disc';
    $('rotarySection').hidden = !rotary;
    $('insertButton').hidden = mode === 'code';
    $('pinToolActions').hidden = mode !== 'pin';
    $('wrongButton').hidden = mode !== 'pin';
    $('plateSection').style.display = mode === 'plate' ? 'block' : 'none';
    $('lockActionsSection').style.display = mode === 'plate' ? 'none' : 'block';
    $('wrenchPicker').style.display = rotary ? 'none' : '';
    $('lockFootnote').textContent = rotary
      ? 'A/D или ←/→ — выбрать диск · W/S или ↑/↓ — повернуть · Enter или пробел — открыть · R — заново.'
      : FREE_HINT;
    document.querySelectorAll('#modeButtons button').forEach(button => {
      const active = button.dataset.mode === mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }
  function showPinSetup({type,level}){
    document.querySelectorAll('#pinPuzzleLevels button').forEach(button=>{
      const active=Number(button.dataset.level)===level;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    });
    $('pinPuzzleSelect').value=type;
    $('pinGamesSection').classList.toggle('playing',type!=='free');
    $('modeDescription').textContent=type!=='free'?pinPuzzleModes[type].rule:
      `${modeDetails.pin.description} При перемещении отмычки ищи штифт, который упирается.`;
    $('lockFootnote').textContent=type!=='free'?
      'A/D или ←/→ — соседний штифт · W/S или ↑/↓ — по механике · Пробел — действие · Enter — открыть · R/N — заново.':
      FREE_HINT;
  }
  function showWrench(index){
    document.querySelectorAll('#wrenchPicker .wrench-choice').forEach(option => {
      const active = Number(option.dataset.wrench) === index;
      option.classList.toggle('active', active);
      option.setAttribute('aria-pressed', String(active));
    });
  }
  return {showMode,showPinSetup,showWrench};
}
