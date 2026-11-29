import {finiteVector,saveLocationView,readLocationView,locationDestination} from '../../../../core/locations/navigation.js';

export function mountArchiveLocation({window,document,camera,controls,cameraInput,roomWalk,zoneTransitions}){
 const button=document.querySelector('#open-art-archive');
 let disposed=false;
 let storage;try{storage=window.localStorage;}catch{}
 function capture(){
  // Workshop cameras are restored through their own navigation; returning to
  // the room must not re-enable workshop input with an orphaned camera pose.
  if(disposed||!cameraInput.canPickZone())return;
  saveLocationView(storage,'lair',{position:camera.position.toArray(),target:controls.target.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,walking:cameraInput.isWalking()});
 }
 const saved=readLocationView(storage,'lair');
 if(saved&&finiteVector(saved.position)&&finiteVector(saved.target)&&finiteVector(saved.quaternion,4)){
  zoneTransitions.stopApproach();
  if(saved.walking){cameraInput.setMode('walk');roomWalk.restoreView(saved);}
  else{
   cameraInput.setMode('room');
   camera.position.fromArray(saved.position);controls.target.fromArray(saved.target);
   if(Number.isFinite(saved.fov))camera.fov=Math.max(20,Math.min(80,saved.fov));
   camera.updateProjectionMatrix();controls.update();
  }
 }
 function open(){
  const url=locationDestination(document,window.location,'art-archive','art-archive/');
  if(!url)return false;
  url.searchParams.set('entry','lair');
  capture();document.exitPointerLock?.();window.location.assign(url.href);return true;
 }
 button?.addEventListener('click',open);
 window.addEventListener('keydown',event=>{
  if(event.code==='Digit6'&&!event.repeat&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&cameraInput.canPickZone()&&!event.target?.closest?.('input,select,textarea,[contenteditable]')){event.preventDefault();button?.click();}
 });
 window.addEventListener('pagehide',capture);
 return {capture,open,dispose(){disposed=true;window.removeEventListener('pagehide',capture);}};
}
