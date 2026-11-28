import test from 'node:test';
import assert from 'node:assert/strict';
import {saveLocationView,readLocationView,resolveLocationUrl,finiteVector} from './navigation.js';
test('location views round-trip without touching painting progress or curation',()=>{
 const data=new Map([['keynlock-art-hanging-v1','mounted'],['keynlock-art-selection','curated']]);
 const storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
 const view={position:[1,2,3],walking:true};
 assert(saveLocationView(storage,'lair',view));assert.deepEqual(readLocationView(storage,'lair'),view);
 assert.equal(data.get('keynlock-art-hanging-v1'),'mounted');assert.equal(data.get('keynlock-art-selection'),'curated');
 storage.setItem('keynlock.location-view.lair','broken');assert.equal(readLocationView(storage,'lair'),null);
 assert.equal(saveLocationView({setItem(){throw Error('blocked');}},'lair',view),false);
});
test('connected routes stay on the current origin',()=>{
 assert.equal(resolveLocationUrl('../','https://game.test/lair/').href,'https://game.test/');
 assert.equal(resolveLocationUrl('./lair/','https://game.test/?entry=lair').pathname,'/lair/');
 for(const href of ['https://other.test/','javascript:alert(1)','//other.test/'])assert.equal(resolveLocationUrl(href,'https://game.test/'),null);
 assert(finiteVector([1,2,3]));assert(!finiteVector([1,NaN,3]));assert(!finiteVector([1,2]));
});
