// Game-owned rendering remains intact: this module schedules incremental work,
// selects stable LOD tiers and groups repeated static geometry/material pairs.
export function createVillageFrameBudget({now=()=>performance.now(),maxWorkMs=3,
 maxTasksPerFrame=8,onError=()=>{}}={}){
 if(typeof now!=='function'||typeof onError!=='function'||!(maxWorkMs>0)||
   !Number.isSafeInteger(maxTasksPerFrame)||maxTasksPerFrame<1)
  throw new Error('Invalid frame work budget');
 const queue=new Map();let serial=0;
 return Object.freeze({
  schedule(key,task,{priority=0}={}){
   if((typeof key!=='string'&&typeof key!=='number')||typeof task!=='function'||
      !Number.isFinite(priority))throw new Error('Invalid deferred task');
   queue.set(key,{key,task,priority,serial:serial++});
   return key;
  },
  cancel:key=>queue.delete(key),
  runFrame(){
   const begin=now();let processed=0;
   while(queue.size&&processed<maxTasksPerFrame&&
      (processed===0||now()-begin<maxWorkMs)){
    const task=[...queue.values()].sort((a,b)=>b.priority-a.priority||a.serial-b.serial)[0];
    queue.delete(task.key);
    try{task.task();}catch(error){onError(error,task.key);}
    processed++;
   }
   return {processed,remaining:queue.size,elapsed:Math.max(0,now()-begin)};
  },
  clear(){queue.clear();},
  get pending(){return queue.size;}
 });
}

export function createVillageLODSelector({distances,hysteresis=.12}={}){
 if(!Array.isArray(distances)||!distances.length||
   distances.some((d,i)=>!(d>0)||i>0&&d<=distances[i-1])||
   !(hysteresis>=0&&hysteresis<1))throw new Error('Invalid LOD thresholds');
 return Object.freeze({
  select(distance,previousLevel=null){
   if(!(distance>=0)||!Number.isFinite(distance))throw Error('Invalid LOD distance');
   if(previousLevel===null)return distances.filter(d=>distance>d).length;
   if(!Number.isSafeInteger(previousLevel)||previousLevel<0||previousLevel>distances.length)
    throw Error('Invalid previous LOD level');
   let level=previousLevel;
   while(level<distances.length&&distance>distances[level]*(1+hysteresis))level++;
   while(level>0&&distance<distances[level-1]*(1-hysteresis))level--;
   return level;
  },
  distances:Object.freeze([...distances])
 });
}

export function planVillageStaticInstances(objects,{maxPerBatch=512}={}){
 if(!Array.isArray(objects)||!Number.isSafeInteger(maxPerBatch)||maxPerBatch<1)
  throw new Error('Invalid village batching options');
 const buckets=new Map(),dynamic=[];
 for(const item of objects){
  if(!item?.static||typeof item.geometryKey!=='string'||!item.geometryKey||
    typeof item.materialKey!=='string'||!item.materialKey){
   dynamic.push(item);continue;
  }
  const key=JSON.stringify([item.geometryKey,item.materialKey,!!item.castShadow,
   !!item.receiveShadow,!!item.transparent]);
  let groups=buckets.get(key);
  if(!groups){groups=[];buckets.set(key,groups);}
  let batch=groups.at(-1);
  if(!batch||batch.instances.length>=maxPerBatch){
   batch={geometryKey:item.geometryKey,materialKey:item.materialKey,
    castShadow:!!item.castShadow,receiveShadow:!!item.receiveShadow,
    transparent:!!item.transparent,instances:[]};
   groups.push(batch);
  }
  batch.instances.push(item);
 }
 return {batches:[...buckets.values()].flat(),dynamic};
}

// Optional renderer adapter. Geometries/materials and instance transforms come
// from the game; the engine only creates homogeneous Three.js InstancedMeshes.
export function instantiateVillageStaticBatches(THREE,plan,{
 geometryFor,materialFor,matrixFor,colorFor=null
}={}){
 if(typeof THREE?.InstancedMesh!=='function'||!Array.isArray(plan?.batches)||
   [geometryFor,materialFor,matrixFor].some(fn=>typeof fn!=='function')||
   colorFor!==null&&typeof colorFor!=='function')
  throw new Error('Invalid Three.js instancing adapter');
 const meshes=[];
 for(const batch of plan.batches){
  if(!batch.instances.length)continue;
  const mesh=new THREE.InstancedMesh(geometryFor(batch.geometryKey),
   materialFor(batch.materialKey),batch.instances.length);
  mesh.castShadow=batch.castShadow;mesh.receiveShadow=batch.receiveShadow;
  for(let i=0;i<batch.instances.length;i++){
   const item=batch.instances[i];
   mesh.setMatrixAt(i,matrixFor(item));
   if(colorFor&&typeof mesh.setColorAt==='function'){
    const color=colorFor(item);
    if(color!==null&&color!==undefined)mesh.setColorAt(i,color);
   }
  }
  mesh.instanceMatrix.needsUpdate=true;
  if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  meshes.push(mesh);
 }
 return meshes;
}
