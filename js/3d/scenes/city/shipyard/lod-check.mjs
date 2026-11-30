import assert from 'node:assert/strict';
import * as T from '../vendor/three.js';
import {VESSELS,createVessel} from './models.js';
import {createVesselLOD,projectedDiameter,selectDetail} from './lod.js';
import {removeEmptyTriangles,removeCollinearPoints} from './geometry-cleanup.js';

assert.equal(selectDetail(800),'high');assert.equal(selectDetail(260),'medium');assert.equal(selectDetail(100),'low');
for(const pixels of [390,400,410]){assert.equal(selectDetail(pixels,'high'),'high');assert.equal(selectDetail(pixels,'medium'),'medium');}
assert.equal(selectDetail(350,'high'),'medium');assert.equal(selectDetail(460,'medium'),'high');
assert.equal(selectDetail(130,'medium'),'low');assert.equal(selectDetail(175,'low'),'medium');
assert.equal(selectDetail(50,'high'),'low');assert.equal(selectDetail(1000,'low'),'high');
assert.throws(()=>selectDetail(100,'unknown'),/Unknown/);

const camera=new T.OrthographicCamera(-10,10,10,-10,.1,1000);camera.position.z=20;camera.lookAt(0,0,0);
const object=new T.Group(),sphere=new T.Sphere(new T.Vector3(),1);
assert.ok(Math.abs(projectedDiameter(camera,object,sphere,1000)-100)<1e-6);
camera.position.z=200;assert.ok(Math.abs(projectedDiameter(camera,object,sphere,1000)-100)<1e-6,'Orthographic distance alone must not reduce detail');
camera.zoom=2;camera.updateProjectionMatrix();assert.ok(Math.abs(projectedDiameter(camera,object,sphere,1000)-200)<1e-6);
const perspective=new T.PerspectiveCamera(60,1,.1,1000);perspective.position.z=10;perspective.lookAt(0,0,0);
const near=projectedDiameter(perspective,object,sphere,1000);perspective.position.z=20;
assert.ok(Math.abs(projectedDiameter(perspective,object,sphere,1000)*2-near)<1e-6,'Perspective distance changes footprint');
object.scale.setScalar(2);assert.ok(Math.abs(projectedDiameter(perspective,object,sphere,1000)-near)<1e-6,'World scale participates in LOD');

const mesh=new T.BufferGeometry();mesh.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0,.5,0,0],3));mesh.setIndex([0,1,2,0,1,3,1,2,0]);
const positions=mesh.attributes.position.array.slice();removeEmptyTriangles(mesh);assert.equal(mesh.index.count,3);assert.deepEqual(mesh.attributes.position.array,positions);mesh.dispose();
assert.equal(removeCollinearPoints([[0,0,0],[.5,0,0],[1,0,0],[1,0,1],[0,0,1]]).length,4);

for(const data of VESSELS){
  const model=createVesselLOD(data.id,{textures:false}),scene=new T.Scene();scene.add(model.group);
  const memory=model.getLODStats().memory;
  assert.ok(memory.bytes<memory.beforeBytes*.8,`${data.id}: full LOD cache saves at least 20%`);
  assert.ok(memory.bytes<460000,`${data.id}: shared geometry budget`);
  const positionAttributes=new Set(),indexAttributes=new Set();
  for(const detail of ['high','medium','low']){
    const reference=createVessel(data.id,{textures:false,detail}),packed=model.group.children.find(g=>g.userData.detail===detail);
    const a=[],b=[];reference.group.traverse(o=>{if(o.isMesh)a.push(o.geometry);});packed.traverse(o=>{if(o.isMesh)b.push(o.geometry);});
    assert.equal(a.length,b.length);
    for(let mesh=0;mesh<a.length;mesh++){
      const original=a[mesh],shared=b[mesh];positionAttributes.add(shared.attributes.position);indexAttributes.add(shared.index);
      assert.equal(original.index.count,shared.index.count);
      for(const name of ['position','normal','uv']){
        const source=original.attributes[name],target=shared.attributes[name];
        const sourceBits=new Uint32Array(source.array.buffer,source.array.byteOffset,source.array.length),targetBits=new Uint32Array(target.array.buffer,target.array.byteOffset,target.array.length);
        for(let i=0;i<original.index.count;i++)for(let c=0;c<source.itemSize;c++)assert.equal(targetBits[shared.index.array[i]*source.itemSize+c],sourceBits[original.index.array[i]*source.itemSize+c],`${detail}/${mesh}/${name}: exact float bits and triangle order`);
      }
      original.computeBoundingBox();original.computeBoundingSphere();
      assert.ok(shared.boundingBox.equals(original.boundingBox),'Mesh retains its own bounding box');
      assert.ok(shared.boundingSphere.equals(original.boundingSphere),'Mesh retains its own bounding sphere');
    }
    reference.dispose();
  }
  assert.equal(positionAttributes.size,1,'All LOD meshes reuse one actual BufferAttribute/VBO');
  assert.ok(indexAttributes.size<model.group.children.reduce((n,g)=>{g.traverse(o=>{if(o.isMesh)n++;});return n;},0),'Identical index buffers are shared too');
  const bounds=new T.Box3().setFromObject(model.group).getBoundingSphere(new T.Sphere());
  camera.position.set(0,0,30);camera.lookAt(0,0,0);camera.zoom=1;camera.updateProjectionMatrix();
  const one=projectedDiameter(camera,model.group,bounds,1000),counts=[];
  for(const [level,pixels] of [['high',800],['medium',260],['low',100]]){
    camera.zoom=pixels/one;camera.updateProjectionMatrix();model.update(3.5);model.updateLOD(camera,1000);
    const stats=model.getLODStats();assert.equal(stats.level,level);counts.push(stats.triangles);
    assert.equal(model.group.children.filter(o=>o.visible).length,1,'Only one LOD is rendered');
    if(data.id==='tug'){
      const active=model.group.children.find(o=>o.visible),wheels=active.children.filter(o=>o.userData.dynamic);
      assert.equal(wheels.length,2);for(const wheel of wheels)assert.equal(wheel.rotation.z,-2.4499999999999997,'Paddle wheel phase survives LOD switch');
    }
  }
  assert.ok(counts[0]>counts[1]&&counts[1]>counts[2],`${data.id}: levels reduce actual geometry`);
  const cached=model.getLODStats().cached;assert.equal(cached.length,3);
  model.setOverride('high');model.updateLOD(camera,1000);assert.equal(model.getLODStats().level,'high');
  model.setOverride(null);model.updateLOD(camera,1000);assert.equal(model.getLODStats().level,'low');assert.deepEqual(model.getLODStats().cached,cached,'Prepared levels are reused');
  model.dispose();model.dispose();assert.equal(model.group.parent,null);assert.equal(model.group.children.length,0,'All cached levels are released');
  console.log(`${data.id}: high / medium / low = ${counts.join(' / ')}`);
}
assert.throws(()=>createVessel('skiff',{detail:'unknown'}),/Unknown vessel detail/);
console.log('Exact shared vertex/index buffers, memory budget, bounds, LOD hysteresis, projection, wheel phase and cleanup: passed.');
