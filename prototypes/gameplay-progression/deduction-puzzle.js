/* Connected differences plus a total determine exactly one integer profile. */
(() => {
  'use strict';
  function create(tier=1,random=Math.random){
    const count=[4,5,6][tier-1]||4,max= tier===1?3:4;
    const target=Array.from({length:count},()=>Math.floor(random()*(max+1)));
    const order=Array.from({length:count},(_,i)=>i);
    if(tier>1)for(let i=count-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
    const total=target.reduce((a,b)=>a+b,0);
    const clues=[`Сумма высот всех зубцов — ${total}.`];
    const relations=[];
    for(let k=1;k<count;k++){
      const a=order[k-1],b=order[k],delta=target[b]-target[a];
      relations.push({a,b,delta});
      clues.push(delta===0?`Зубцы ${a+1} и ${b+1} одной высоты.`:`Зубец ${b+1} на ${Math.abs(delta)} ${delta>0?'выше':'ниже'} зубца ${a+1}.`);
    }
    return {count,max,total,relations,clues,check(values){
      const correct=values.length===count&&values.every((v,i)=>v===target[i]);
      const matches=values.filter((v,i)=>v===target[i]).length;
      return {correct,matches};
    }};
  }
  window.KeynlockDeductionPuzzle=Object.freeze({create});
})();
