/** Optional same-origin Lair integration; standalone mounts keep their renderer. */
export function workbenchRendererHost(){
 try{return typeof window!=='undefined'&&window.parent!==window?window.parent.__keynlockRendererHost:null;}
 catch{return null;}
}
