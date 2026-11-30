import test from 'node:test';
import assert from 'node:assert/strict';
import {installWorkbenchInput} from '../public/js/workbench-input.js';
import {inspectKey,BREAK_CUT,cutTolerance} from '../public/js/logic.js';
const event=(name,values)=>Object.assign(new Event(name,{cancelable:true}),values);
function harness({cut,method='guided'}){
  const previousWindow=globalThis.window;
  const keyboard=new EventTarget();globalThis.window=keyboard;
  const canvas=new EventTarget();canvas.style={};canvas.setPointerCapture=()=>{};
  canvas.getBoundingClientRect=()=>({left:0,top:0,right:600,bottom:400});
  const state={mode:'key',keyMethod:method,difficulty:4,activeCut:0,
    cuts:[cut,0,0,0],targets:[.1,.1,.1,.1],warnedOvercut:[]};
  const notices=[],noop=()=>{};
  const scene={hitTest:()=>({kind:'cut',index:0}),setFilePointer:noop,
    setFiling:noop,setCuts:noop,filingPulse:noop,filingChips:noop,
    fileStrokePixels:()=>20,filingContact:()=>0};
  const detach=installWorkbenchInput({canvas,state,scene,save:noop,
    toast:(message,options)=>notices.push({message,...options}),
    measuredCuts:()=>state.cuts,inspectCurrentKey:()=>inspectKey(state.cuts,state.targets),
    selectCut:i=>{state.activeCut=i;},renderCuts:noop,releaseCapture:noop});
  return {state,notices,
    down:()=>canvas.dispatchEvent(event('pointerdown',{button:0,pointerId:1,clientX:100,clientY:100})),
    move:()=>canvas.dispatchEvent(event('pointermove',{pointerId:1,buttons:1,clientX:120,clientY:100})),
    up:()=>canvas.dispatchEvent(event('pointerup',{pointerId:1,clientX:120,clientY:100})),
    space:()=>keyboard.dispatchEvent(event('keydown',{code:'Space',repeat:false})),
    releaseSpace:()=>keyboard.dispatchEvent(event('keyup',{code:'Space'})),
    dispose(){detach();if(previousWindow===undefined)delete globalThis.window;
      else globalThis.window=previousWindow;}
  };
}
for(const damage of ['overcut','broken'])for(const gesture of ['mouse','space']){
  test(`${damage}: every new ${gesture} filing attempt repeats the central notice`,()=>{
    const h=harness({cut:damage==='broken'?BREAK_CUT:.2});
    try{
      for(let attempt=1;attempt<=3;attempt++){
        if(gesture==='mouse')h.down();else h.space();
        assert.equal(h.notices.length,attempt);
        assert.equal(h.notices.at(-1).damage,true);
        assert.match(h.notices.at(-1).message,damage==='broken'?/сломан/:/перепилен/);
        if(damage==='broken')assert.ok(!h.state.filing&&!h.state.spaceFiling);
        if(gesture==='mouse')h.up();else h.releaseSpace();
      }
    }finally{h.dispose();}
  });
}
for(const method of ['guided','imprint','soap']){
  test(`${method}: crossing the overcut boundary shows one central notice per gesture`,()=>{
    const h=harness({cut:.1+cutTolerance(.1)-.001,method});
    try{
      h.down();assert.equal(h.notices.length,0);
      h.move();assert.equal(h.notices.length,1);
      assert.equal(h.notices[0].damage,true);
      h.move();assert.equal(h.notices.length,1,'continuous movement does not spam notices');
      h.up();h.down();assert.equal(h.notices.length,2);
    }finally{h.dispose();}
  });
}
