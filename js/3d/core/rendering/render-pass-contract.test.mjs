import * as THREE from 'three';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createCartoonFilter} from './illustration/cartoon-filter.js';
function exercise(create){
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(50,1,.1,100);
 const geometry=new THREE.BoxGeometry(),material=new THREE.MeshStandardMaterial();
 const mesh=new THREE.Mesh(geometry,material);mesh.name='solid';scene.add(mesh);
 const transparent=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({transparent:true,opacity:.4}));transparent.name='glass';scene.add(transparent);
 const dust=new THREE.Points(geometry,new THREE.PointsMaterial());dust.name='dust';dust.userData.atmosphere=true;scene.add(dust);
 const trace=[],targets=new Map();let target=null;
 const renderer={shadowMap:{enabled:true},info:{render:{}},getPixelRatio:()=>1,getRenderTarget:()=>target,setRenderTarget(t){target=t;},render(s,c){
  scene.updateMatrixWorld();camera.updateMatrixWorld();
  if(target&&!targets.has(target))targets.set(target,targets.size+1);
  const names=[];s.traverseVisible(o=>{if(o.isMesh||o.isPoints)names.push(o.name)});
  const kind=s===scene?(scene.overrideMaterial?'normal':'color'):'post';
  renderer.info.render={calls:1,triangles:names.length*12};
  trace.push({kind,target:target?targets.get(target):0,names,shadows:renderer.shadowMap.enabled});
 }};
 const filter=create({THREE,scene,camera,renderer});filter.resize(80,60);filter.setOptions({toon:true,outline:true});
 for(let i=0;i<3;i++)trace.push(filter.render());
 mesh.position.x=1;scene.updateMatrixWorld();trace.push(filter.render());
 geometry.attributes.position.needsUpdate=true;trace.push(filter.render());
 camera.position.z=2;camera.updateMatrixWorld();trace.push(filter.render());
 filter.resize(120,90);trace.push(filter.render());
 filter.setOptions({outline:false});trace.push(filter.render());
 filter.setOptions({toon:false});trace.push(filter.render());
 filter.dispose();assert.equal(scene.overrideMaterial,null);assert.equal(dust.visible,true);assert.equal(transparent.visible,true);assert.equal(renderer.shadowMap.enabled,true);
 scene.traverse(o=>o.material?.dispose());geometry.dispose();return trace;
}

test('approved render passes retain visibility, shadows, cache invalidation and counters',async()=>{
 const approved=JSON.parse(await readFile(new URL('./illustration/approved-pass-traces.json',import.meta.url)));
 for(const profile of ['city','locks','workbench'])assert.deepEqual(exercise(options=>createCartoonFilter({...options,profile})),approved[profile],profile);
});
