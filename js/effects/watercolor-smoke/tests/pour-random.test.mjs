import test from 'node:test';
import assert from 'node:assert/strict';
import {resolvePourSeed,createPourRandom} from '../pour-random.js';
test('explicit seed replays a pour and another seed changes it',()=>{
 const samples=seed=>{const random=createPourRandom(seed);return Array.from({length:96},()=>random());};
 assert.deepEqual(samples(123456),samples(123456));assert.notDeepEqual(samples(123456),samples(987654));
 assert.ok(samples(0).every(x=>x>=0&&x<1));
});
test('automatic pours cannot repeat the previous automatic seed',()=>{
 let previous=resolvePourSeed();for(let i=0;i<32;i++){const next=resolvePourSeed();assert.notEqual(next,previous);previous=next;}
});
test('invalid replay seeds are rejected',()=>{for(const value of [-1,1.5,NaN,Infinity,0x100000000,'123',null])assert.throws(()=>resolvePourSeed(value),RangeError);});
