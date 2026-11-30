import {createOverviewHouses} from '../js/path-builder/overview-houses.js';
import {fadeEase} from '../js/street/street-lod-fade.js';
import {tileKey} from './plan.js';

export const houseFacadeLayer=4;
const octant=Math.PI/4;
const faces=[{side:0,turn:0},{side:-1,turn:-Math.PI/2},{side:1,turn:Math.PI/2}];

export function createHouseFacadeLod(T,scene){
  const root=new T.Group(),cells=new Map(),templates=new Map(),cache=new Map();
  root.name='Ближние детали фасадов';
  scene.add(root);
  const min=new T.Vector3(),max=new T.Vector3(),center=new T.Vector3();
  let wanted=[],opacity=0,shaderWarmup;

  function warmShaders(renderer,camera){
    if(shaderWarmup)return;
    // Keep both programs alive even when all the facade tiles are evicted.
    const group=new T.Group(),geometry=new T.BoxGeometry();
    const map=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
    map.colorSpace=T.SRGBColorSpace;
    map.needsUpdate=true;
    const position=geometry.attributes.position;
    geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(position.count*3),3));
    for(const texture of [null,map]){
      const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({map:texture,vertexColors:true,alphaHash:true}));
      mesh.receiveShadow=true;
      mesh.frustumCulled=false;
      group.add(mesh);
    }
    const target=new T.WebGLRenderTarget(1,1),previous=renderer.getRenderTarget();
    shaderWarmup={group,geometry,map,target};
    renderer.setRenderTarget(target);
    try{
      // A linked program can still incur a driver stall on its first draw.
      void renderer.compileAsync(group,camera,scene).then(()=>{
        if(shaderWarmup?.group!==group)return;
        const previous=renderer.getRenderTarget();
        const updateShadows=renderer.shadowMap.needsUpdate;
        const hidden=scene.children.filter(child=>child.visible&&!child.isLight);
        for(const child of hidden)child.visible=false;
        group.position.set(0,0,0).unproject(camera);
        group.updateMatrixWorld(true);
        scene.add(group);
        try{
          renderer.shadowMap.needsUpdate=false;
          renderer.setRenderTarget(target);
          renderer.render(scene,camera);
        }finally{
          renderer.shadowMap.needsUpdate=updateShadows;
          renderer.setRenderTarget(previous);
          group.removeFromParent();
          for(const child of hidden)child.visible=true;
        }
      });
    }
    finally{renderer.setRenderTarget(previous);}
  }

  function add(entry,{x,z,w,d,yaw,level,height},matrix){
    const sideMargin=Math.hypot(w,d)*.55;
    for(const face of faces){
      const direction=Math.round((yaw+face.turn)/octant);
      const bin=(direction%8+8)%8;
      const key=tileKey(x,z,72)+':'+bin;
      if(!cells.has(key))cells.set(key,{bin,bounds:new T.Box3(),records:[]});
      const {bounds,records}=cells.get(key);
      bounds.expandByPoint(min.set(x-sideMargin,level,z-sideMargin));
      bounds.expandByPoint(max.set(x+sideMargin,level+height,z+sideMargin));
      records.push({entry,matrix,side:face.side});
    }
  }

  function detailFor(model,side){
    if(!templates.has(model))templates.set(model,new Map());
    const sides=templates.get(model);
    if(!sides.has(side)){
      const root=model.createWindowDetails(side),surfaces=[];
      root.updateMatrixWorld(true);
      root.traverse(mesh=>{if(mesh.isMesh)surfaces.push({mesh,material:mesh.material});});
      sides.set(side,surfaces);
    }
    return sides.get(side);
  }

  function build(key){
    const {records}=cells.get(key);
    const surfaces=new Map(records.map(({entry,matrix,side},index)=>[index,{overviewSurfaces:
      detailFor(entry.model,side).map(surface=>({...surface,
        matrixWorld:new T.Matrix4().multiplyMatrices(matrix,surface.mesh.matrixWorld),
      }))}]));
    const batch=createOverviewHouses(T,{requireLoadedTextures:true});
    batch.rebuild(surfaces,null);
    batch.group.name='Фасады · '+key;
    for(const mesh of batch.group.children){
      mesh.layers.set(houseFacadeLayer);
      mesh.castShadow=false;
      mesh.material.alphaHash=true;
      mesh.material.opacity=0;
    }
    root.add(batch.group);
    cache.set(key,{batch,amount:0});
  }

  function setView(zoom,frustum,camera,yaw,overhead){
    opacity=fadeEase((zoom-2.8)/3.9);
    wanted=[];
    for(const [key,{bin,bounds}] of cells){
      if(opacity===0&&!(cache.get(key)?.amount>0))continue;
      // Keep a full half-octant margin on either side so an oblique facade
      // is never culled just because its bucket still faces away.
      if(!overhead&&Math.cos(yaw-bin*octant)<-Math.sin(octant/2))continue;
      if(!frustum.intersectsBox(bounds))continue;
      bounds.getCenter(center).project(camera);
      wanted.push({key,distance:center.x**2+center.y**2});
    }
    wanted.sort((a,b)=>a.distance-b.distance);
    const active=new Set(wanted.map(({key})=>key));
    for(const [key,item] of cache){
      item.batch.group.visible=active.has(key);
      if(!item.batch.group.visible)item.amount=0;
    }
  }

  function update(dt){
    const next=opacity>0&&wanted.find(({key})=>!cache.has(key));
    if(next)build(next.key);
    for(const {key} of wanted){
      const item=cache.get(key);
      if(!item)continue;
      item.amount+=Math.max(-dt*6,Math.min(dt*6,opacity-item.amount));
      item.batch.group.visible=item.amount>.002;
      for(const mesh of item.batch.group.children)mesh.material.opacity=item.amount;
    }
    if(cache.size<60)return;
    const active=new Set(wanted.map(({key})=>key));
    for(const [key,{batch}] of cache){
      if(active.has(key))continue;
      batch.group.removeFromParent();
      batch.dispose();
      cache.delete(key);
      if(cache.size<60)break;
    }
  }

  return {add,setView,update,warmShaders,dispose(){
    root.removeFromParent();
    for(const {batch} of cache.values())batch.dispose();
    for(const sides of templates.values())for(const surfaces of sides.values()){
      for(const {mesh} of surfaces)mesh.geometry.dispose();
    }
    if(shaderWarmup){
      const {group,geometry,map,target}=shaderWarmup;
      for(const {material} of group.children)material.dispose();
      geometry.dispose();map.dispose();target.dispose();
      shaderWarmup=null;
    }
    cache.clear();templates.clear();cells.clear();
  }};
}
