import {finiteVector,readLocationView,saveLocationView,locationDestination} from '../../vendor/shared-locations/navigation.js';
import {PLAYER_DEFAULTS} from '../../config/runtime.js';
import {getLanguage} from '../localization/i18n.js';

export function mountManorLocation({window,document,elements,camera,player,navigation,config,prepareExit=()=>{}}){
 const destination=locationDestination(document,window.location,'lair');
 if(!destination)return {connected:false,restore:()=>false,go:()=>false,forgetView(){},dispose(){}};
 let storage;try{storage=window.localStorage;}catch{}
 let skipCapture=false;
 function capture(){if(skipCapture)return;saveLocationView(storage,'art-archive',{position:camera.position.toArray(),yaw:player.state.yaw,pitch:player.state.pitch,floorY:player.state.floorY});}
 function go(){
  prepareExit();capture();document.exitPointerLock?.();window.location.assign(destination.href);return true;
 }
 function restore(){
  const view=readLocationView(storage,'art-archive');
  if(!view||!finiteVector(view.position)||![view.yaw,view.pitch,view.floorY].every(Number.isFinite))return false;
  const [x,,z]=view.position,floor=navigation.floorAt(x,z,view.floorY);
  if(floor===null||!Number.isFinite(floor))return false;
  camera.position.set(x,config.building.floorElevation+PLAYER_DEFAULTS.eyeHeight+floor,z);
  Object.assign(player.state,{yaw:view.yaw,pitch:Math.max(-1.31,Math.min(1.27,view.pitch)),floorY:floor});
  player.clearInput();player.prepareView();return true;
 }
 const button=document.createElement('button');button.id='return-to-lair';button.type='button';
 const intro=button.cloneNode();intro.id='intro-return-to-lair';elements('start-btn')?.after(intro);intro.addEventListener('click',go);
 const render=()=>{intro.textContent=button.textContent=getLanguage()==='en'?'← Return to the Lair':'← В Логово';};render();
 elements('resume-btn')?.after(button);
 button.addEventListener('click',go);window.addEventListener('pagehide',capture);
 elements('language-select')?.addEventListener('change',render);
 return {connected:true,restore,go,forgetView(){skipCapture=true;try{storage?.removeItem('keynlock.location-view.art-archive');}catch{}},dispose(){button.remove();intro.remove();window.removeEventListener('pagehide',capture);elements('language-select')?.removeEventListener('change',render);}};
}
