// Immutable LODs share exact vertex tuples and identical index buffers. No quantization.
import * as T from '../vendor/three.js';

export function geometryBytes(models){
  const arrays=new Set(),attributes=new Set();
  for(const model of models)model.group.traverse(o=>{if(o.isMesh){
    for(const a of [...Object.values(o.geometry.attributes),o.geometry.index].filter(Boolean)){
      arrays.add(a.array.buffer);attributes.add(a);
    }
  }});
  return {cpu:[...arrays].reduce((n,a)=>n+a.byteLength,0),gpu:[...attributes].reduce((n,a)=>n+a.array.byteLength,0)};
}

export function shareLODGeometry(models){
  const before=geometryBytes(models),entries=[],vertices=[],lookup=new Map(),indexPool=new Map();
  const scratch=new Float32Array(8),bits=new Uint32Array(scratch.buffer);
  for(const model of models)model.group.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const geo=mesh.geometry,{position,normal,uv}=geo.attributes,remap=[];
    if(Object.keys(geo.attributes).length!==3||Object.keys(geo.morphAttributes).length||
      ![position,normal,uv].every(a=>a?.array instanceof Float32Array&&!a.normalized)||
      position.itemSize!==3||normal.itemSize!==3||uv.itemSize!==2){
      throw new Error('LOD pool requires immutable Float32 position/normal/uv geometry');
    }
    for(let i=0;i<position.count;i++){
      scratch.set(position.array.subarray(i*3,i*3+3),0);
      scratch.set(normal.array.subarray(i*3,i*3+3),3);
      scratch.set(uv.array.subarray(i*2,i*2+2),6);
      const key=bits.join(',');let index=lookup.get(key);
      if(index===undefined){index=lookup.size;lookup.set(key,index);vertices.push(...scratch);}
      remap.push(index);
    }
    const indices=Array.from(geo.index?.array||remap.keys(),i=>remap[i]);
    entries.push({model,mesh,geo,indices});
  });
  const position=new Float32Array(lookup.size*3),normal=new Float32Array(lookup.size*3),uv=new Float32Array(lookup.size*2);
  for(let i=0;i<lookup.size;i++){
    position.set(vertices.slice(i*8,i*8+3),i*3);normal.set(vertices.slice(i*8+3,i*8+6),i*3);uv.set(vertices.slice(i*8+6,i*8+8),i*2);
  }
  const attributes={position:new T.BufferAttribute(position,3),normal:new T.BufferAttribute(normal,3),uv:new T.BufferAttribute(uv,2)};
  for(const {model,mesh,geo,indices} of entries){
    const next=new T.BufferGeometry();for(const [name,attribute] of Object.entries(attributes))next.setAttribute(name,attribute);
    const key=indices.join(',');let index=indexPool.get(key);
    if(!index){index=new T.BufferAttribute(lookup.size>65535?new Uint32Array(indices):new Uint16Array(indices),1);indexPool.set(key,index);}
    next.setIndex(index);next.name=geo.name;next.userData=geo.userData;
    next.drawRange={...geo.drawRange};for(const g of geo.groups)next.addGroup(g.start,g.count,g.materialIndex);
    // Bounds belong to this mesh, not the shared whole-vessel attribute pool.
    geo.computeBoundingBox();geo.computeBoundingSphere();
    next.boundingBox=geo.boundingBox.clone();next.boundingSphere=geo.boundingSphere.clone();
    model.replaceGeometry(mesh,next);
  }
  const after=geometryBytes(models);
  return Object.freeze({beforeBytes:before.gpu,bytes:after.gpu,cpuBytes:after.cpu,savedBytes:before.gpu-after.gpu});
}
