import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createDrawingFragmentShader} from './illustration/drawing-shader.js';
import {drawingFragmentShader as atelier} from './atelier/drawing-shader.js';
import {syncMaterials} from '../../shared/materials/sync.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const root=new URL('../../../../',import.meta.url);
test('consolidated shaders preserve the exact approved GPU programs',()=>{
 assert.equal(sha(createDrawingFragmentShader('city')),'8001815fced7be623f0c3f105149699f6e6aafd3f6b67800620d6c81eba8a8d5');
 for(const profile of ['locks','workbench'])assert.equal(sha(createDrawingFragmentShader(profile)),'8e42b67c179c52e3ca384fc232828ead474413550beff9e2491e5a891154e95f');
 // The Atelier uses the same depth blur GLSL as the Lair's laboratory.
 assert.equal(sha(atelier),'2bf7bda2d4b342b69e209fee4e7ffd99d35462f810af18102b3c9a6a38fe84ad');
});
test('standalone rendering mirrors are exact and have no missing local imports',async()=>{
 for(const target of ['js/3d/scenes/city/vendor/shared-rendering/','js/3d/scenes/workbench/public/vendor/shared-rendering/']){
  const vendor=new URL(target,root),manifest=JSON.parse(await readFile(new URL('manifest.json',vendor)));
  for(const [path,expected] of Object.entries(manifest.integrity)){
   const original=await readFile(new URL(path,import.meta.url));
   const file=new URL(path,vendor),bytes=await readFile(file);
   assert.equal(sha(original),expected);assert.deepEqual(bytes,original,path);
   for(const match of bytes.toString().matchAll(/(?:from\s+|import\s*)['"](\.[^'"]+)['"]/g))await readFile(new URL(match[1],file));
  }
 }
});
test('texture catalog has one canonical file per exact image and all mirrors match',async()=>{
 const manifest=JSON.parse(await readFile(new URL('js/3d/shared/materials/manifest.json',root)));
 const ids=new Set(),images=new Set();
 for(const entry of manifest.materials){
  assert(!ids.has(entry.id),entry.id);ids.add(entry.id);
  const hash=sha(await readFile(new URL(entry.path,root)));
  assert.equal(hash,entry.sha256,entry.id);
  assert(!images.has(hash),'duplicate canonical image: '+entry.id);images.add(hash);
 }
 assert.equal((await syncMaterials()).changed,0);
});

test('workshop texture imports all resolve to existing images',async()=>{
 const {readdir,access}=await import('node:fs/promises');
 async function walk(url){
  for(const entry of await readdir(url,{withFileTypes:true})){
   const file=new URL(entry.name+(entry.isDirectory()?'/':''),url);
   if(entry.isDirectory()){await walk(file);continue;}
   if(!/\.(js|css)$/.test(entry.name))continue;
   const source=await readFile(file,'utf8');
   for(const match of source.matchAll(/(?:new URL\(\s*['"]|url\(\s*['"])([^'"\n]+\.(?:webp|png|jpg|jpeg))['"]/g)){
    if(match[1].startsWith('.'))await access(new URL(match[1],file));
   }
  }
 }
 for(const directory of ['js/3d/workshops/alchemy/src/','js/3d/workshops/atelier/src/','js/3d/scenes/lair/src/room/'])await walk(new URL(directory,root));
});

test('maintained effects have one authored implementation per exact source',async()=>{
 const {readdir}=await import('node:fs/promises'),sources=new Map();
 async function walk(url){
  for(const entry of await readdir(url,{withFileTypes:true})){
   const file=new URL(entry.name+(entry.isDirectory()?'/':''),url);
   if(entry.isDirectory()){await walk(file);continue;}
   if(!entry.name.endsWith('.js'))continue;
   const bytes=await readFile(file);if(bytes.length<400)continue;
   const hash=sha(bytes);assert(!sources.has(hash),`${file.pathname} duplicates ${sources.get(hash)}`);sources.set(hash,file.pathname);
  }
 }
 for(const directory of ['js/3d/core/rendering/','js/3d/scenes/city/js/effects/','js/3d/scenes/locks/src/js/effects/','js/3d/scenes/workbench/public/js/lab/effects/','js/3d/workshops/atelier/src/effects/','art-archive/src/rendering/'])await walk(new URL(directory,root));
});
