import * as THREE from 'three';
import {createWatercolorSmoke} from '../../../js/effects/watercolor-smoke/index.js';

// Menu-lab ownership adapter. The reusable effect owns no canvas, objects or UI.
export async function createSmokeEngine(canvas){
 const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false});renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;
 let effect;
 try{effect=await createWatercolorSmoke({THREE,renderer,width:innerWidth,height:innerHeight});}catch(error){renderer.dispose();throw error;}
 let scene=null,camera=null;
 return {backend:'WebGL 2',detail:'Watercolor Smoke v2.13.0 · 256² · water flux · pigment adsorption',
  frame(){effect.step(1/60);effect.render();if(scene){renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);renderer.autoClear=true;}},
  setObstacles(nextScene,nextCamera){scene=nextScene;camera=nextCamera;effect.setObstacles(scene,camera);},
  drop(x,y,width,height){effect.emitRect({x,y,width,height});},smokeStats(){return effect.inspect();},clear(){effect.clear();},
  resize(){renderer.setSize(innerWidth,innerHeight);effect.resize(innerWidth,innerHeight);},
  dispose(){effect.dispose();renderer.dispose();}
 };
}
