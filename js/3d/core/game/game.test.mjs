import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameSession,GAME_KEY} from './session.js';
import {createSaveBackup} from './backup.js';
import {createSceneLifecycle} from './lifecycle.js';
import {encodeSurface,decodeSurface} from './surfaces.js';
import {modules} from './sync.mjs';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const memory=entries=>{const map=new Map(entries);return {get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,String(value)),removeItem:key=>map.delete(key)};};

test('legacy inventory and campaign remain authoritative; receipts survive reload and another scene',()=>{
 const storage=memory([['keynlockResources','{"oil":3}'],['keynlockOwnedPaintings','["P1"]'],['keynlockFirstChapter','{"completed":["wharf"]}']]);
 const a=createGameSession({storage,now:()=>10}),b=createGameSession({storage});
 assert.equal(a.complete('atelier','P1'),true);assert.equal(b.complete('atelier','P1'),false);
 assert.equal(b.complete('art-archive','nature'),true);
 assert.equal(Object.keys(a.snapshot().milestones).length,2);
 assert.deepEqual(a.inventory(),{resources:{oil:3},paintings:['P1']});
 assert.deepEqual(a.campaign().completed,['wharf']);
 assert.equal(storage.getItem('keynlockOwnedPaintings'),'["P1"]');
});

test('newer, corrupted and unavailable player saves cannot be automatically overwritten',()=>{
 for(const value of ['broken',JSON.stringify({format:'keynlock-player',version:99,data:{}})]){
  const storage=memory([[GAME_KEY,value]]);assert.equal(createGameSession({storage}).complete('atelier','P1'),false);assert.equal(storage.getItem(GAME_KEY),value);
 }
 const storage=memory();storage.setItem=()=>{throw Error('full');};
 const game=createGameSession({storage});assert.equal(game.complete('atelier','P1'),false);assert.deepEqual(game.snapshot().milestones,{});
});

test('backup roundtrip restores removed curation and all modes while preserving unrelated origin data',async()=>{
 const storage=memory([['other-app','keep'],['keynlock-painting-archive-1500-v1','{"excluded":["ART-1"]}'],['keynlock-art-hanging-v1-free','{"ART-2":{"y":2}}']]);
 const backup=createSaveBackup({storage}),raw=await backup.export();
 storage.setItem('keynlock-painting-archive-1500-v1','{}');storage.setItem('keynlock-art-hanging-v1','new');
 await backup.import(raw);
 assert.equal(storage.getItem('other-app'),'keep');assert.equal(storage.getItem('keynlock-art-hanging-v1'),null);
 assert.equal(storage.getItem('keynlock-painting-archive-1500-v1'),'{"excluded":["ART-1"]}');
 const newer=JSON.parse(raw);newer.version=20;
 await assert.rejects(backup.import(JSON.stringify(newer)),/Unsupported/);
 const invalid=JSON.parse(raw);invalid.data.values['other-app']='erase';
 await assert.rejects(backup.import(JSON.stringify(invalid)),/Unsupported/);
});

test('a failed import rolls back earlier successful writes instead of leaving a mixed save',async()=>{
 const storage=memory([['keynlock-art-hanging-v1','old'],['keynlockResources','{"oil":2}']]);
 const raw=await createSaveBackup({storage}).export();storage.setItem('keynlock-art-hanging-v1','current');storage.setItem('keynlockResources','{"oil":5}');
 const set=storage.setItem;let failed=false;
 storage.setItem=(key,value)=>{if(key==='keynlockResources'&&!failed){failed=true;throw Error('quota');}set(key,value);};
 await assert.rejects(createSaveBackup({storage}).import(raw),AggregateError);
 assert.equal(storage.getItem('keynlock-art-hanging-v1'),'current');assert.equal(storage.getItem('keynlockResources'),'{"oil":5}');
});

test('PNG restoration layers survive portable JSON serialization byte-for-byte',async()=>{
 const original={layers:{dust:new Blob([Uint8Array.of(0,20,255)],{type:'image/png'})},revision:5};
 const restored=decodeSurface(JSON.parse(JSON.stringify(await encodeSurface(original))));
 assert.deepEqual(new Uint8Array(await restored.layers.dust.arrayBuffer()),Uint8Array.of(0,20,255));assert.equal(restored.revision,5);
});

test('scene exit saves before teardown and dispose remains idempotent after a throwing cleanup',()=>{
 const calls=[];const life=createSceneLifecycle({enter:()=>calls.push('enter'),pause:()=>calls.push('pause'),save:()=>calls.push('save'),exit:()=>calls.push('exit'),dispose:()=>{calls.push('dispose');throw Error('cleanup');}});
 life.enter();life.enter();life.pause();life.enter();
 assert.throws(()=>life.dispose(),/cleanup/);assert.equal(life.state,'disposed');assert.equal(life.dispose(),false);
 assert.deepEqual(calls,['enter','pause','save','enter','pause','save','exit','dispose']);
});

test('static consumers ship identical shared game modules and integrity manifests',async()=>{
 for(const target of ['../../../../art-archive/vendor/shared-game/','../../scenes/workbench/public/vendor/shared-game/']){
  const root=new URL(target,import.meta.url),manifest=JSON.parse(await readFile(new URL('manifest.json',root),'utf8'));
  for(const name of modules){const canonical=await readFile(new URL(name,import.meta.url));assert.deepEqual(await readFile(new URL(name,root)),canonical,name);assert.equal(manifest.integrity[name],createHash('sha256').update(canonical).digest('hex'));}
 }
});
