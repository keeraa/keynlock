/** Real-time movement and deadlines for pin mini-games, isolated from input handling. */
export function updatePinFlight(g,index,now,onPhaseChange){
  const flight=g.phases[index];
  if(flight.phase==='idle'||flight.phase==='fixed')return;
  const elapsed=Math.max(0,(now-flight.startedAt)/1000);
  const {up,window,down}=flight;
  const previous=flight.phase;
  if(elapsed<up){
    g.motion[index]=Math.sin(elapsed/up*Math.PI*.5);
  }else if(elapsed<up+window){
    flight.phase='apex';g.motion[index]=1;
  }else if(elapsed<up+window+down){
    flight.phase='down';
    g.motion[index]=Math.cos((elapsed-up-window)/down*Math.PI*.5);
  }else{
    flight.phase='idle';g.motion[index]=0;
  }
  if(previous!==flight.phase)onPhaseChange?.(flight.phase);
}

export function createPinPuzzleTicker({THREE,state,getPuzzle,puzzleReady,puzzleDamage,puzzleNotice,onPinPhase}) {
  return function tickPinPuzzle(dt,now){
    const g=getPuzzle();
    if(!g||g.over||g.completed||!state.insertTarget||state.insertP<.90)return;
    g.elapsed+=dt;
    if(g.type==='tension'){
      const drift=Math.sin(g.elapsed*(1.7+g.level*.4))*9+
        Math.sin(g.elapsed*(3.3+g.level*.7))*(3+g.level*1.4);
      g.needle=THREE.MathUtils.clamp(g.value+drift,0,100);
    }else if(g.type==='resonance'){
      const speed=g.resonanceSpeed*(1+(g.level>1?.12*Math.sin(g.elapsed*.55):0));
      g.needle=50+46*Math.sin(g.resonancePhase+g.elapsed*speed);
    }else if(g.type==='pinflight'){
      for(let i=0;i<g.count;i++)updatePinFlight(g,i,now,i===g.selected?onPinPhase:undefined);
    }
    if(g.timeLeft>0&&!puzzleReady(g)){
      g.timeLeft=Math.max(0,g.timeLeft-dt);
      if(g.timeLeft===0){
        if(g.type==='springtumblers')puzzleDamage('Время вышло, тумблеры перестроены','timeout');
        else if(g.type==='symbolpins'){
          g.expired=true;
          puzzleNotice('Время вышло: движение заблокировано. Нажми «Сброс».',true);
        }
      }
    }
  };
}
