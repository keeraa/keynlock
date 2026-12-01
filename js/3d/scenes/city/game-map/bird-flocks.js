import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {MeshoptSimplifier} from '../vendor/meshoptimizer/meshopt_simplifier.js';
import {smoothWingBeat} from '../vendor/sikisi/effect/bird-flock/bird-animation.js';
import {createBirdFlight} from '../vendor/sikisi/effect/bird-flock/bird-flight.js';
import {fadeMapSurface} from './horizon.js';
import {seeded} from './plan.js';
import {createScreenLod} from './screen-lod.js';

const birdAsset=new URL('../../../shared/models/birds/afk-bird.glb',import.meta.url);
const flockCenters=[
  [-440,-168,82],[-320,33,63],[-166,-174,96],[-81,112,66],[42,-88,78],
  [212,-169,113],[345,-29,80],[410,117,59],[-299,231,49],[240,236,52],
];
const flockSize=10,wingFrames=18,span=5.28;

function bakePoses(T,model,animations,mesh){
  const source=mesh.geometry,position=source.getAttribute('position'),uv=source.getAttribute('uv');
  // Simplify the same SIKISI rig in its bind pose, keeping its palette UVs.
  const [reduced]=MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(source.index.array),
    position.array,3,uv.array,2,[.16,.16],null,420*3,.025,['Permissive']);
  const index=new T.Uint16BufferAttribute(reduced,1);
  const center=new T.Vector3(),bounds=new T.Box3().setFromObject(model,true);
  bounds.getCenter(center);
  const scale=span/(bounds.max.x-bounds.min.x);
  const mixer=new T.AnimationMixer(model),point=new T.Vector3();
  const flap=smoothWingBeat(T,T.AnimationClip.findByName(animations,'Flap'));
  const glide=T.AnimationClip.findByName(animations,'Glide');

  function sample(clip,time){
    const action=mixer.clipAction(clip).play();
    action.time=time;
    mixer.update(0);
    model.updateMatrixWorld(true);
    const coords=new Float32Array(position.count*3);
    for(let i=0;i<position.count;i++){
      mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).sub(center).multiplyScalar(scale)
        .toArray(coords,i*3);
    }
    action.stop();
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(coords,3));
    geometry.setAttribute('uv',uv);
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  const frames=Array.from({length:wingFrames},(_,i)=>sample(flap,flap.duration*i/wingFrames));
  frames.push(sample(glide,glide.duration*.25));
  mixer.uncacheRoot(model);
  return {frames,wingDuration:flap.duration};
}

export function createCityBirdFlocks(T,scene,layer,cityLife){
  const root=new T.Group();
  root.name='bird-flock';
  scene.add(root);
  const random=seeded(708423),batches=[],distant=[];
  const flights=flockCenters.map(([x,z,height],i)=>({
    lead:createBirdFlight(T,i,{height:height/4,radius:42,center:{x:x/4,z:z/4}},random),
    birds:Array.from({length:flockSize},(_,j)=>({
      x:(j%4-1.5)*8.5+(random()-.5)*4.0,
      y:(random()-.5)*13,z:(1-Math.floor(j/4))*9+(random()-.5)*6,
      scale:.82+random()*.31,phase:random()*8,beat:1.38+random()*.32,
    })),
  }));
  const dummy=new T.Object3D(),bounds=new T.Sphere(new T.Vector3(),40);
  let disposed=false,material=null,bakedMaterial,wingDuration=1,pixelsPerUnit=0,lod;
  Promise.all([new GLTFLoader().loadAsync(birdAsset.href),MeshoptSimplifier.ready,cityLife]).then(([gltf,,library])=>{
    const model=gltf.scene,mesh=model.getObjectByName('BirdMesh');
    const sourceMaterial=mesh.material,map=sourceMaterial.map;
    if(!disposed){
      const poses=bakePoses(T,model,gltf.animations,mesh);
      wingDuration=poses.wingDuration;
      material=new T.MeshLambertMaterial({map,color:sourceMaterial.color});
      fadeMapSurface(T,material);
      for(const geometry of poses.frames){
        const batch=new T.InstancedMesh(geometry,material,flights.length*flockSize);
        batch.layers.set(layer);
        batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
        batch.frustumCulled=false;
        batch.count=0;
        batches.push(batch);
        root.add(batch);
      }
      const baked=poses.frames.map((_,index)=>library?.surface('bird-'+index));
      if(baked.every(Boolean)){
        bakedMaterial=new T.MeshLambertMaterial({map:baked[0].material.map});
        fadeMapSurface(T,bakedMaterial);
        for(const [i,{mesh}] of baked.entries()){
          const batch=new T.InstancedMesh(mesh.geometry,bakedMaterial,flights.length*flockSize);
          batch.name='Птицы BakeDown';
          batch.layers.set(layer);
          batch.instanceMatrix=batches[i].instanceMatrix;
          batch.frustumCulled=false;
          batch.count=0;
          distant.push(batch);
          root.add(batch);
        }
        lod=createScreenLod(batches,distant,span,15,21,pixelsPerUnit);
      }
      root.updateMatrixWorld(true);
    }else map.dispose();
    mesh.geometry.dispose();mesh.skeleton.dispose();sourceMaterial.dispose();
  }).catch(error=>console.warn('City birds could not load:',error));

  return {
    setView(pixels){pixelsPerUnit=pixels;lod?.setView(pixels);},
    update(time,dt,frustum){
      if(!batches.length||!root.visible)return;
      lod?.update(dt);
      for(const batch of batches)batch.count=0;
      for(const [i,{lead,birds}] of flights.entries()){
        const flying=lead.update(dt,(time+i*.93)%8<2.2);
        bounds.center.copy(flying.position).multiplyScalar(4);
        if(!frustum.intersectsSphere(bounds))continue;
        const sin=Math.sin(flying.heading),cos=Math.cos(flying.heading);
        for(const bird of birds){
          const age=time+bird.phase;
          const phase=age%7.9<2.1?wingFrames:Math.floor(age*bird.beat/wingDuration*wingFrames)%wingFrames;
          const batch=batches[phase];
          dummy.position.set(bounds.center.x+bird.x*cos+bird.z*sin,
            bounds.center.y+bird.y+Math.sin(age*.85)*1.7,bounds.center.z-bird.x*sin+bird.z*cos);
          dummy.rotation.set(-flying.pitch,flying.heading,flying.bank,'YXZ');
          dummy.scale.setScalar(bird.scale);
          dummy.updateMatrix();
          batch.setMatrixAt(batch.count++,dummy.matrix);
        }
      }
      for(const [index,batch] of batches.entries()){
        if(distant[index])distant[index].count=batch.count;
        if(batch.count)batch.instanceMatrix.needsUpdate=true;
      }
    },
    setVisible(value){root.visible=value;},
    dispose(){
      disposed=true;
      root.removeFromParent();
      for(const batch of batches){batch.geometry.dispose();batch.dispose();}
      for(const batch of distant)batch.dispose();
      bakedMaterial?.dispose();
      material?.map.dispose();material?.dispose();
    },
  };
}
