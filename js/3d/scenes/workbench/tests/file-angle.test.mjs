import test from 'node:test';
import assert from 'node:assert/strict';
import {fileCuttingStrength} from '../public/js/filing-effects.js';
import {installWorkbenchInput} from '../public/js/workbench-input.js';

const event=(name,values)=>Object.assign(new Event(name,{cancelable:true}),values);
test('upward corners cut faster than faces, with four equal working corners',()=>{
  for(let face=-4;face<=4;face++){
    const roll=face*Math.PI/2;
    assert.ok(Math.abs(fileCuttingStrength(roll)-1)<1e-10);
    assert.ok(Math.abs(fileCuttingStrength(roll+Math.PI/4)-2.5)<1e-10);
  }
  for(let i=0;i<100;i++){
    const roll=i*Math.PI/100;
    assert.ok(fileCuttingStrength(roll)>=1&&fileCuttingStrength(roll)<=2.5);
    assert.ok(Math.abs(fileCuttingStrength(roll)-fileCuttingStrength(-roll))<1e-10);
  }
});

for(const keyMethod of ['guided','imprint','soap']){
  test(`${keyMethod}: the same mouse stroke removes 2.5 times more metal on a corner`,()=>{
    const previousWindow=globalThis.window;
    function stroke(roll){
      globalThis.window=new EventTarget();
      const canvas=new EventTarget();canvas.style={};canvas.setPointerCapture=()=>{};
      const state={mode:'key',keyMethod,activeCut:0,cuts:[0,0,0,0],
        targets:[.5,.5,.5,.5],warnedOvercut:[]};
      const noop=()=>{};
      const scene={hitTest:()=>({kind:'cut',index:0}),setFilePointer:noop,setFiling:noop,
        setCuts:noop,fileStrokePixels:()=>20,filingContact:()=>0,filingPulse:noop,
        filingChips:noop,getFileCuttingStrength:()=>fileCuttingStrength(roll)};
      const dispose=installWorkbenchInput({canvas,state,scene,save:noop,toast:noop,
        measuredCuts:()=>state.cuts,inspectCurrentKey:()=>({brokenAt:-1}),
        selectCut:noop,renderCuts:noop,releaseCapture:noop});
      try{
        canvas.dispatchEvent(event('pointerdown',{button:0,pointerId:1,clientX:10,clientY:10}));
        canvas.dispatchEvent(event('pointermove',{pointerId:1,buttons:1,clientX:30,clientY:10}));
        return state.cuts[0];
      }finally{dispose();}
    }
    try{
      const face=stroke(0),corner=stroke(Math.PI/4);
      assert.ok(face>0);
      assert.ok(Math.abs(corner/face-2.5)<1e-10);
    }finally{
      if(previousWindow===undefined)delete globalThis.window;
      else globalThis.window=previousWindow;
    }
  });
}
