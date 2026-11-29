/** Shared synchronous scene contract; async loading finishes before entering it. */
export function createSceneLifecycle({enter=()=>{},pause=()=>{},save=()=>{},exit=()=>{},dispose=()=>{}}={}){
 let state='ready';
 return {
  get state(){return state;},
  enter(){if(state==='disposed'||state==='active')return false;enter();state='active';return true;},
  pause(){if(state!=='active')return false;pause();save();state='paused';return true;},
  save(){if(state==='disposed')return false;save();return true;},
  exit(){if(state==='disposed'||state==='ready')return false;pause();save();exit();state='ready';return true;},
  dispose(){if(state==='disposed')return false;try{if(state!=='ready'){pause();save();exit();}}finally{try{dispose();}finally{state='disposed';}}return true;},
 };
}
