/** Stable storage ownership. Scene-specific schemas remain owned by each scene. */
export const SAVE_REGISTRY=Object.freeze([
 {id:'game',version:1,owns:key=>key==='keynlock-game-v1'},
 {id:'art-archive',version:1,owns:key=>/^(keynlock-art-|keynlock-painting-archive-)/.test(key)},
 {id:'atelier',version:1,owns:key=>key.startsWith('atelier-restoration:')},
 {id:'workbench',version:3,owns:key=>key==='keynlock-workbench-v3'},
 {id:'locations',version:1,owns:key=>key.startsWith('keynlock.location-view.')},
 {id:'key-archive',version:2,owns:key=>key.startsWith('keynlock-key-archive-')},
 {id:'campaign',version:2,owns:key=>/^(keynlock|lockpick)/.test(key)},
]);
export function saveOwner(key){
 if(typeof key!=='string'||/playtest|outbox|token|credential/i.test(key))return null;
 return SAVE_REGISTRY.find(entry=>entry.owns(key))??null;
}
