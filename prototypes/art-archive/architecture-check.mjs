import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {makeLayout} from './js/layout.mjs';
const c=JSON.parse(await fs.readFile(new URL('./config.json',import.meta.url)));
for(const count of [6,5,8]){
 const l=makeLayout({...c,halls:Array.from({length:count},(_,i)=>({...c.halls[i%c.halls.length],id:`hall-${i}`}))});
 for(const h of l.halls){
  for(let z=0;z<h.start+h.length-.4;z+=.15){const p=l.world(h,0,z);assert(l.walkable(p.x,p.z),`Blocked corridor ${h.id} ${z}`);}
  const outside=l.world(h,h.width/2+1,h.start+20);assert(!l.walkable(outside.x,outside.z));
  assert(l.walls.some(w=>w.hall===h.id));
 }
 for(const s of l.centerSegments){assert(!l.inWing((s.a.x+s.b.x)/2,(s.a.z+s.b.z)/2,-.19),'Entrance sealed');}
}
console.log('Architecture: open routes to 6 wings, solid exterior boundaries, octagonal entrances; configurations with 5 and 8 wings passed.');
