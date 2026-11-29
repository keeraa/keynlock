import {createVillageSaveCodec} from './vendor/village-versioned-save.js';
export const GAME_KEY='keynlock-game-v1';
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const initial=()=>({milestones:{},settings:{}});
const codec=createVillageSaveCodec({format:'keynlock-player',version:1,
 validate:data=>record(data.milestones)&&record(data.settings)});
const clone=value=>JSON.parse(JSON.stringify(value));

/** Common player service. The legacy stores remain authoritative for inventory. */
export function createGameSession({storage,now=Date.now}={}){
 if(storage===undefined)try{storage=globalThis.localStorage;}catch{storage=null;}
 const read=()=>{try{return codec.decode(storage?.getItem(GAME_KEY));}catch{return {status:'unavailable',data:null};}};
 const listeners=new Set();
 const legacy=(key,fallback)=>{try{return JSON.parse(storage?.getItem(key)??'null')??fallback;}catch{return fallback;}};
 function change(update){
  const saved=read();
  if(!['empty','ready','migrated'].includes(saved.status)||!storage)return false;
  const data=saved.data??initial();
  if(!update(data))return false;
  try{if(storage.setItem(GAME_KEY,codec.encode(data))===false)return false;}catch{return false;}
  for(const listener of listeners)listener(clone(data));
  return true;
 }
 return {
  get status(){return read().status;},
  snapshot:()=>clone(read().data??initial()),
  inventory:()=>({resources:legacy('keynlockResources',{}),paintings:legacy('keynlockOwnedPaintings',[])}),
  campaign:()=>legacy('keynlockFirstChapter',{}),
  /** A milestone is also its reward receipt; repeat callbacks cannot duplicate it. */
  complete(scene,id,details={}){
   if(!/^[a-z0-9-]+$/.test(scene)||typeof id!=='string'||!id||id.length>180)return false;
   const key=scene+':'+id;
   return change(data=>{if(Object.hasOwn(data.milestones,key))return false;
    data.milestones[key]={scene,id,at:now(),details:clone(details)};return true;});
  },
  setLanguage(language){
   if(!['ru','en'].includes(language)||!storage)return false;
   try{storage.setItem('keynlock-language',language);storage.setItem('keynlock-art-language',language);}catch{return false;}
   return change(data=>{data.settings.language=language;return true;});
  },
  subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
 };
}
