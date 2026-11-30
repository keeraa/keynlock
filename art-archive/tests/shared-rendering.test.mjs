import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as THREE from '../vendor/three.js';
import {createSceneOutlineUniforms,applySceneOutlineSettings} from '../../js/3d/core/rendering/archive/scene-outline.js';
import {createShadowHatch} from '../../js/3d/core/rendering/ink/shadow-hatch.js';
import {archiveRenderingModules} from '../scripts/sync-rendering.mjs';
import {buildInputs} from '../scripts/build.mjs';

import {createCartoonFilter as atelierAdapter} from '../../js/3d/workshops/atelier/src/effects/cartoon-filter.js';
import {createCartoonFilter} from '../../js/3d/core/rendering/atelier/cartoon-filter.js';

const canonical=new URL('../../js/3d/core/rendering/',import.meta.url);
test('archive ships exact shared rendering sources and tracks them for development and release',async()=>{
 const vendor=new URL('../vendor/shared-rendering/',import.meta.url);
 const manifest=JSON.parse(await readFile(new URL('manifest.json',vendor)));
 assert.deepEqual(Object.keys(manifest.integrity),archiveRenderingModules);
 for(const file of archiveRenderingModules){
  const original=await readFile(new URL(file,canonical));
  assert.deepEqual(await readFile(new URL(file,vendor)),original,file);
  assert.equal(createHash('sha256').update(original).digest('hex'),manifest.integrity[file]);
 }
 assert(buildInputs.includes('../js/3d/core/rendering'));
 const release=JSON.parse(await readFile(new URL('../config/release.json',import.meta.url)));
 assert(release.sourcePaths.some(path=>path==='js/3d/core/rendering'||'js/3d/core/rendering'.startsWith(path+'/')));
});
test('common rendering never imports an engine copy or a scene implementation',async()=>{
 async function walk(url){
  for(const entry of await readdir(url,{withFileTypes:true})){
   const file=new URL(entry.name+(entry.isDirectory()?'/':''),url);
   if(entry.isDirectory()){await walk(file);continue;}
   if(!entry.name.endsWith('.js'))continue;
   const source=await readFile(file,'utf8');
   for(const match of source.matchAll(/(?:from\s+|import\s*)['"]([^'"]+)['"]/g)){
    assert(!/three|vendor|scenes|workshops/.test(match[1]),`${file.pathname}: ${match[1]}`);
    await readFile(new URL(match[1],file));
   }
  }
 }
 for(const directory of ['archive/','atelier/','ink/'])await walk(new URL(directory,canonical));
});
test('outline presets stay local to each consumer',()=>{
 const a={ink:'#112233',radius:1.55,normalThreshold:.42,depthThreshold:.00036,opacity:.91};
 const b={...a,ink:'#aa5544',radius:3};
 const first=createSceneOutlineUniforms(THREE,a),second=createSceneOutlineUniforms(THREE,b);
 applySceneOutlineSettings(first,{outlineEnabled:true,outlineStrength:100,outlineSensitivity:50},2,a);
 assert.equal(first.uWidth.value,3.1);
 assert.equal(second.uWidth.value,3);
 assert.notEqual(first.uInkColor.value.getHex(),second.uInkColor.value.getHex());
});
test('shadow hatching has an independent toggle per scene',()=>{
 const a=createShadowHatch(),b=createShadowHatch();
 const ma=new THREE.MeshStandardMaterial(),mb=new THREE.MeshStandardMaterial();
 try{
  assert(a.patchShadowHatch(ma));assert(b.patchShadowHatch(mb));
  assert.equal(a.patchShadowHatch(ma),false);
  const shader=()=>({uniforms:{},vertexShader:'#include <common>\n#include <project_vertex>',fragmentShader:'#include <common>\n#include <opaque_fragment>'});
  const sa=shader(),sb=shader();ma.onBeforeCompile(sa,{});mb.onBeforeCompile(sb,{});
  a.setShadowHatch(true);
  assert.equal(sa.uniforms.uShadowHatch.value,1);
  assert.equal(sb.uniforms.uShadowHatch.value,0);
  assert.equal(b.shadowHatchEnabled(),false);
 }finally{ma.dispose();mb.dispose();}
});

test('Atelier and the Lair use the shared depth blur',async()=>{
 assert.equal(atelierAdapter,createCartoonFilter);
 const lair=new URL('../../js/3d/scenes/lair/src/rendering/scene-outline.js',import.meta.url);
 const atelier=new URL('atelier/cartoon-filter.js',canonical);
 for(const path of [lair,atelier]){
  const source=await readFile(path,'utf8');
  assert.match(source,/createDepthBlur\(\{ THREE, renderer \}\)/);
  const match=source.match(/import \{ createDepthBlur[^}]*\} from '([^']+)'/);
  assert.ok(match,`${path.pathname} must import the shared depth blur`);
  assert.equal(new URL(match[1],path).href,new URL('depth-blur.js',canonical).href);
 }
});
