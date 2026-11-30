import {formatToolCount} from '../gameplay/tool-supply.js';
// The pin puzzle is played on the 3D mechanism; the sidebar only reports its rules and progress.
export function createLockPanelUI({ $, state, getPuzzle, getPinXs,
    pinPuzzleModes, pinPuzzleSymbols, puzzleActiveIndex, puzzleReady, shackleBody }) {
  function setText(id,value){
    const node=$(id);
    if(node.textContent!==value)node.textContent=value;
  }
  function setDisabled(id,value){
    const node=$(id),disabled=Boolean(value);
    if(node.disabled!==disabled)node.disabled=disabled;
  }
  const actions={classic:'Проверить · пробел',sequence:'Проверить · пробел',
    special:'Проверить · пробел',tension:'Фиксировать · пробел',
    resonance:'Остановить · пробел',pinflight:'Подбросить / поймать',
    springtumblers:'Фиксировать · пробел',symbolpins:'Фиксировать · пробел'};
  const flightLabels={idle:'готов к подбросу',up:'поднимается',apex:'лови!',down:'опускается',fixed:'пойман'};
  function renderPinPuzzleUI(){
    const g=getPuzzle();
    $('pinGamesSection').classList.toggle('playing',Boolean(g));
    if(!g){
      $('pinPuzzleFeedback').classList.remove('visible');
      setText('pinPuzzleFeedback','');
      return;
    }
    const current=puzzleActiveIndex(g);
    const completed=g.fixed.filter(Boolean).length;
    const progress=['classic','sequence','special'].includes(g.type)?
      g.values.filter((v,i)=>v===g.targets[i]).length:completed;
    let detail='';
    if(g.type==='classic')detail=` Целевая позиция: ${g.targets[0]}.`;
    if(g.type==='sequence')detail=` Код: ${g.targets.join(' · ')}.`;
    if(g.type==='special')detail=` Связь: ${{chain:'цепь',mirror:'зеркало',wave:'волна'}[g.linkType]}.`;
    if(g.type==='springtumblers')detail=' Инвертированные тумблеры отмечены ↕.';
    if(g.type==='symbolpins')detail=` Порядок: ${g.order.map(i=>pinPuzzleSymbols[i]).join(' → ')}.`;
    setText('pinPuzzleRule',pinPuzzleModes[g.type].rule+detail);
    const seconds=g.timeLeft>0||g.expired?` · ${g.timeLeft.toFixed(1)} с`:'';
    const indicator=g.type==='tension'?` · Усилие ${Math.round(g.value)}%`:
      g.type==='pinflight'?` · Штифт ${current+1} ${flightLabels[g.phases[current].phase]}`:
      ` · Штифт ${current+1}`;
    setText('pinPuzzleStats',`${progress}/${g.count} · ${formatToolCount(g.picks)} отмычек · ${g.score} очк.${indicator}${seconds}`);
    const toast=$('pinPuzzleFeedback');
    if(toast.textContent!==g.feedback){
      toast.textContent=g.feedback;
      toast.classList.toggle('error',g.error);
      toast.classList.remove('visible');
      // Restart only for a new message; frequent puzzle-frame updates must not keep it on screen.
      void toast.offsetWidth;
      toast.classList.add('visible');
    }
  }
  function updateButtons(){
    const game=state.mode==='pin'?getPuzzle():null;
    const name=state.picking?'отмычку':'ключ';
    setText('insertButton',state.insertTarget?`Извлечь ${name}`:`Вставить ${name}`);
    setText('turnButton',shackleBody.released?'Сбросить':(game?.completed||((state.mode==='code'||state.mode==='disc')&&state.turnTarget))?'Открывается…':state.turnTarget?'Закрыть':'Открыть');
    setDisabled('turnButton',!shackleBody.released&&(state.mode==='code'?Boolean(state.turnTarget):
      (game?.completed||game?.over)||(state.mode==='disc'&&state.turnTarget)||!state.insertTarget||state.insertP<.96||
      (!game&&state.mode==='pin'&&state.picking&&state.pinSetCount<getPinXs().length)));
    setText('wrongButton',state.wrong?'✓ Неверный ключ':'Неверный ключ');
    setDisabled('wrongButton',state.mode!=='pin'||state.picking||Boolean(game));
    setDisabled('toolButton',state.mode!=='pin'||Boolean(game));
    setText('toolButton',state.picking?'Инструмент: отмычка':'Инструмент: ключ');
    setText('pickButton',game?actions[game.type]:state.picking?'Поднять · W / ↑':'Поднять штифт');
    setDisabled('pickButton',game?(game.over||game.completed||game.expired||!state.insertTarget||state.insertP<.90):
      (!state.picking||!state.insertTarget||state.insertP<.95||state.pinSetCount>=getPinXs().length));
    setDisabled('insertButton',state.mode==='disc'&&Boolean(state.turnTarget));
  }
  return { renderPinPuzzleUI, updateButtons };
}
