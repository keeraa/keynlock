import test from 'node:test';
import assert from 'node:assert/strict';
import {createWatercolorEffect,createWatercolorSmoke} from '../index.js';
import {copyPalette,releaseTimeScale,validateRuntime,validateSource} from '../runtime.js';
import {WATERCOLOR_PALETTE} from '../watercolor-appearance.js';

function host({webgl2=true,float=true,buffers=4}={}) {
 const gl={MAX_DRAW_BUFFERS:1,getExtension:()=>float?{}:null,getParameter:()=>buffers};
 if(webgl2)gl.drawBuffers=()=>{};
 return {THREE:{},renderer:{isWebGLRenderer:true,getContext:()=>gl},width:640,height:480,resolution:256};
}
test('host requirements fail before any GPU allocations',()=>{
 assert.throws(()=>validateRuntime(host({webgl2:false})),/WebGL2/);
 assert.throws(()=>validateRuntime(host({float:false})),/EXT_color_buffer_float/);
 assert.throws(()=>validateRuntime(host({buffers:1}),{attachments:2}),/2 colour attachments/);
 assert.doesNotThrow(()=>validateRuntime(host(),{attachments:2}));
});
test('invalid public factory input is rejected before constructing Three resources',async()=>{
 assert.equal(createWatercolorSmoke,createWatercolorEffect);
 await assert.rejects(createWatercolorEffect({options:{appearance:'unknown'}}),/Unknown appearance/);
 for(const appearance of ['paper','smoke','wash']) {
  await assert.rejects(createWatercolorEffect({...host(),resolution:63,options:{appearance}}),RangeError);
  await assert.rejects(createWatercolorEffect({...host(),options:{appearance,palette:['#ffffff']}}),TypeError);
 }
 await assert.rejects(createWatercolorEffect({...host(),options:{appearance:'paper',substeps:0}}),RangeError);
 await assert.rejects(createWatercolorEffect({...host(),options:{appearance:'smoke',density:NaN}}),RangeError);
});
test('the host palette is copied, validated and immutable',()=>{
 const input=[...WATERCOLOR_PALETTE], result=copyPalette(input);
 input[0]='#ffffff';
 assert.equal(result[0],WATERCOLOR_PALETTE[0]);
 assert.equal(Object.isFrozen(result),true);
 assert.throws(()=>copyPalette([...result.slice(0,6),'red']),TypeError);
});
test('source validation rejects bad replay seeds and impact before state changes',()=>{
 const source={x:.5,y:.5,width:.3,height:.2};
 for(const seed of [-1,1.2,NaN,0x100000000]) assert.throws(()=>validateSource({...source,seed}),/seed/);
 for(const impact of [-.1,1.1,Infinity]) assert.throws(()=>validateSource({...source,impact}),/Impact/);
 assert.doesNotThrow(()=>validateSource({...source,seed:0xffffffff,impact:1}));
});
test('impact releases run at 1.4x only during emission',()=>{
 assert.equal(releaseTimeScale(1,.5,1.1),1.4);
 assert.equal(releaseTimeScale(0,.5,1.1),1);
 assert.equal(releaseTimeScale(1,1.1,1.1),1);
 assert.equal(releaseTimeScale(1,9,1.1),1);
});
