// Views are separate from gameplay saves. Existing scene storage keys stay intact.
const prefix='keynlock.location-view.';
export function saveLocationView(storage,id,view){
 try{storage?.setItem(prefix+id,JSON.stringify({version:1,view}));return Boolean(storage);}catch{return false;}
}
export function readLocationView(storage,id){
 try{const saved=JSON.parse(storage?.getItem(prefix+id)??'null');return saved?.version===1?saved.view:null;}catch{return null;}
}
export const finiteVector=(value,size=3)=>Array.isArray(value)&&value.length===size&&value.every(n=>Number.isFinite(n)&&Math.abs(n)<10000);
export function resolveLocationUrl(value,base){
 if(!value)return null;
 try{const url=new URL(value,base),current=new URL(base);return /^https?:$/.test(url.protocol)&&url.origin===current.origin?url:null;}catch{return null;}
}
export function locationDestination(document,location,name,fallback=''){
 const url=resolveLocationUrl(document.querySelector(`meta[name="keynlock-${name}-url"]`)?.content||fallback,location.href);
 if(url&&new URL(location.href).searchParams.get('playtest')==='qa')url.searchParams.set('playtest','qa');
 return url;
}
// Pagehide disposes GPU resources. A browser Back restored from BFCache must
// create a fresh scene rather than resume a disposed renderer.
export function bindLocationHistory(window){
 window.addEventListener('pageshow',event=>{if(event.persisted)window.location.reload();});
}
