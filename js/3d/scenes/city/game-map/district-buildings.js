import {createBuildingModel} from '../modules/building-models.js';
import {getHouseDimensions} from '../modules/house-builder/index.js';
import {houseChimneyOutlet} from '../modules/house-builder/core/house-atmosphere.js';
import {createOverviewHouses} from '../js/path-builder/overview-houses.js';
import {DISTRICT_PROFILES} from '../js/street/district-profiles.js';
import {generateDistrictHouseConfig} from '../js/street/street-generator.js';
import {BUILDING_SCALE,seeded,tileKey} from './plan.js';
import {fadeMapSurface} from './horizon.js';
import {visibleHouseSurfaces} from './house-surfaces.js';
import {worldRoofUvScale} from './roof-uv.js';
import {fitEntranceStairs} from './house-entrances.js';
import {createHouseFacadeLod} from './house-facade-lod.js';
import {createWallVisibility} from './wall-visibility.js';
import {createScreenLod} from './screen-lod.js';
import {houseBakeSignature,loadBakedHouses} from './baked-houses.js';

// House silhouettes have to read from the full-city view as well as up close.
const types={
  upper:[
    {floors:2,roofType:'hip',roofHeight:3,balcony:true},
    {floors:2,roofType:'gable',roofHeight:2.7,balcony:false},
    {floors:1,roofType:'hip',roofHeight:2.6,balcony:false},
  ],
  palace:[
    {floors:2,roofType:'hip',roofHeight:2.6,balcony:true},
    {floors:1,roofType:'hip',roofHeight:2.2,balcony:false},
    {floors:2,roofType:'gable',roofHeight:2.2,balcony:true},
  ],
  arts:[
    {floors:3,roofType:'hip',roofHeight:1.6,plasterColor:'#e6d2ad',roofColor:'#4f7771',balcony:true},
    {floors:3,roofType:'flat',plasterColor:'#ddd5be',roofColor:'#6b817d',balcony:true},
    {floors:2,roofType:'hip',roofHeight:1.6,plasterColor:'#dbccae',roofColor:'#587777',balcony:false},
  ],
  bohemian:[
    {floors:3,roofType:'gable',plasterColor:'#d6a397',roofColor:'#784e63',balcony:true},
    {floors:2,roofType:'hip',roofHeight:2.4,plasterColor:'#a9b9a3',roofColor:'#9e5948',balcony:true},
    {floors:3,roofType:'gable',plasterColor:'#d4ba8b',roofColor:'#876b83',balcony:true},
    {floors:2,roofType:'flat',plasterColor:'#beb3ca',roofColor:'#705f7a',balcony:true},
  ],
  old:[
    {floors:3,roofType:'gable',roofHeight:3.7,roofColor:'#a25d4a',timberFrame:true,chimney:true,balcony:false},
    {floors:2,roofType:'gable',roofHeight:2.9,roofColor:'#b77d55',timberFrame:true,balcony:false},
    {floors:4,roofType:'gable',roofHeight:3.25,roofColor:'#76544d',timberFrame:true,chimney:true,balcony:false},
    {floors:2,roofType:'hip',roofHeight:2.4,roofColor:'#65726c',plasterColor:'#a9aa91',timberFrame:false,balcony:false},
    {floors:1,roofType:'gable',roofHeight:2.7,roofColor:'#9e624a',plasterColor:'#b49f88',timberFrame:true,balcony:false},
  ],
  industrial:[
    {floors:2,roofType:'flat',plasterColor:'#a16c56',roofColor:'#4c5052',doorStyle:'cargo'},
    {floors:2,roofType:'gable',roofHeight:1.2,plasterColor:'#a97c61',roofColor:'#555b60',doorStyle:'cargo'},
    {floors:3,roofType:'flat',plasterColor:'#8f6354',roofColor:'#5b5c5c',chimney:true},
  ],
  port:[
    {floors:1,roofType:'gable',roofHeight:2.6,plasterColor:'#a68667',roofColor:'#4d646a',doorStyle:'cargo',timberFrame:true},
    {floors:2,roofType:'gable',roofHeight:2.35,plasterColor:'#ac8c70',roofColor:'#635c51',doorStyle:'cargo'},
    {floors:2,roofType:'hip',roofHeight:1.9,plasterColor:'#c0a58b',roofColor:'#5c7475'},
  ],
};

export const lotSizes={
  upper:{width:[10,16.6],depth:[10,14.7],gap:1.35},
  palace:{width:[12,17],depth:[10,14],gap:2.4},
  arts:{width:[10.5,16],depth:[9,13],gap:1.65},
  bohemian:{width:[8,12],depth:[8,11.5],gap:1.0},
  industrial:{width:[13,20],depth:[9,15],gap:1.8},
  port:{width:[12,19],depth:[9,14],gap:1.5},
};

export function createDistrictArchitecture(T,scene,invalidate,terrainHeight,placeStair,bakedCityObjects){
  const models=new Map(),tiles=new Map(),pending=new Map(),picks=seeded(20619);
  const repeatingRoofs=new Map(),windowBatches=new Map();
  const lods=[],placements=[],bakedBatches=new Map();
  let pixelsPerUnit=0,spatial=false,baked=null;
  const smokeSources=[];
  const facades=createHouseFacadeLod(T,scene);
  const size=new T.Vector3(),center=new T.Vector3(),pose=new T.Object3D();
  let disposed=false;

  function template(id,definition,detail='low',partyWalls=false,taperTopFloor=false,distantWindows=false){
    if(!models.has(id)){
      const model=createBuildingModel(T,definition,{detail,partyWalls,taperTopFloor});
      model.group.updateMatrixWorld(true);
      let surfaces=visibleHouseSurfaces(T,model.group);
      let windows=null;
      if(distantWindows){
        const isWindow=({mesh})=>Boolean(mesh.parent?.userData.windowStyle);
        const near=surfaces.filter(isWindow);
        surfaces=surfaces.filter(surface=>!isWindow(surface));
        const distant=model.createDistantWindows();
        model.group.add(distant);
        distant.updateMatrixWorld(true);
        const far=visibleHouseSurfaces(T,model.group).filter(({mesh})=>mesh.parent?.parent===distant);
        distant.removeFromParent();
        windows={near,far,distant};
      }
      const steps=surfaces.filter(({mesh})=>mesh.userData.entranceStep!==undefined);
      const entrance=steps.length?{
        face:model.group.userData.config.depth/2,
        bounds:steps.reduce((bounds,{mesh})=>bounds.union(new T.Box3().setFromObject(mesh)),new T.Box3()),
      }:null;
      const config=model.group.userData.config;
      const signature=config&&houseBakeSignature(config,partyWalls,taperTopFloor);
      models.set(id,{model,entrance,windows,id,signature,
        surfaces:entrance?surfaces.filter(({mesh})=>mesh.userData.entranceStep===undefined):surfaces,
        bounds:new T.Box3().setFromObject(model.group)});
    }
    return models.get(id);
  }

  function add(entry,{x,z,w,d,height,yaw=0,level},outskirts=false){
    const key=outskirts?'edge':'core';
    if(!pending.has(key))pending.set(key,new Map());
    const records=pending.get(key);
    const {bounds}=entry;
    bounds.getSize(size);
    bounds.getCenter(center);
    pose.scale.set(w/size.x,height/size.y,d/size.z);
    pose.rotation.y=yaw;
    center.multiply(pose.scale).applyQuaternion(pose.quaternion);
    pose.position.set(x-center.x,level-.24-bounds.min.y*pose.scale.y,z-center.z);
    pose.updateMatrix();
    if(entry.entrance){
      const {face,bounds:steps}=entry.entrance;
      const start=new T.Vector3(0,steps.max.y,face+.04).applyMatrix4(pose.matrix);
      for(const step of fitEntranceStairs({x:start.x,z:start.z,top:start.y,yaw,
        width:(steps.max.x-steps.min.x)*pose.scale.x,run:(steps.max.z-face-.04)*pose.scale.z},terrainHeight)){
        placeStair(step);
      }
    }
    const tile=tileKey(x,z,192);
    function placeSurface(surface){
      const matrixWorld=new T.Matrix4().multiplyMatrices(pose.matrix,surface.mesh.matrixWorld);
      const uvScale=surface.mesh.userData.roofSurface?worldRoofUvScale(T,surface.mesh,matrixWorld):null;
      return {...surface,matrixWorld,uvScale};
    }
    const body={tile,overviewSurfaces:entry.surfaces.map(placeSurface)};
    const bodyIndex=records.size;
    records.set(bodyIndex,body);
    let windowPlacement;
    if(entry.windows){
      // A conservative window span in world units, rounded up to share
      // material batches. In an orthographic view it scales with CSS zoom.
      const span=Math.ceil(3.8*Math.max(pose.scale.x,pose.scale.y,pose.scale.z))/2;
      const bucket=key+':'+span;
      if(!windowBatches.has(bucket))windowBatches.set(bucket,{key,span,near:new Map(),far:new Map()});
      const windows=windowBatches.get(bucket),windowIndex=windows.near.size;
      const near={tile,overviewSurfaces:entry.windows.near.map(placeSurface)};
      windows.near.set(windowIndex,near);
      windows.far.set(windowIndex,{tile,overviewSurfaces:entry.windows.far.map(placeSurface)});
      windowPlacement={windows,windowIndex,near};
    }
    // Group similar house sizes so the screen-space switch can share draws.
    const span=Math.ceil(Math.max(w,d,height)/6)*6;
    placements.push({entry,key,span,body,bodyIndex,windowPlacement,matrix:pose.matrix.clone()});
    return level+height-.24;
  }

  function house(district,plot,{outskirts=false,partyWalls=false}={}){
    const style=types[district];
    const index=Math.floor(picks()*style.length);
    const wide=plot.w>10.4;
    const id=(outskirts?'outskirts-':partyWalls?'row-':'')+district+'-'+index+(wide?'-wide':'');
    let entry=models.get(id);
    if(!entry){
      const profile=DISTRICT_PROFILES[district];
      const facade=generateDistrictHouseConfig(seeded(83+index*368+profile.id.length*150),profile);
      const workshop=district==='industrial'||district==='port';
      const config={
        ...facade,roofColor:profile.roofsPalette[index%profile.roofsPalette.length],
        plasterColor:profile.walls[index%profile.walls.length],...style[index],
        width:wide?Math.max(10,facade.width):facade.width,
        frontWindows:wide?(index%2?4:5):[2,3,3,2,3][index],sideWindows:workshop?1:1+index%3,
        plasterDamage:false,windowStyle:workshop||index%3===1?'straight':'arched',
        ...(workshop?{shutters:false,balcony:false}:{}),
        ...(outskirts?{frontWindows:2,sideWindows:0,balcony:false}:{}),
        ...(partyWalls?{roofType:'gable',floors:Math.max(2,style[index].floors),chimney:true}:{}),
      };
      entry=template(id,{type:'house',config},'low',partyWalls,index%2===0,true);
      entry.height=getHouseDimensions(config).totalHeight*(district==='industrial'?1.12:1);
      if(district==='industrial'&&!outskirts)entry.chimney=houseChimneyOutlet(config);
    }
    const placed={...plot,height:entry.height*BUILDING_SCALE};
    const roof=add(entry,placed,outskirts);
    if(!outskirts)facades.add(entry,placed,pose.matrix.clone());
    if(entry.chimney&&smokeSources.length<6){
      const {x,y,z}=entry.chimney;
      const position=new T.Vector3(x,y,z).applyMatrix4(pose.matrix);
      if(smokeSources.every(source=>source.position.distanceToSquared(position)>36**2)){
        smokeSources.push({position,size:.38,active:true});
      }
    }
    return roof;
  }

  function makeBatch(key,records){
    const walls=createWallVisibility(T);
    const batch=createOverviewHouses(T,{spatial:true,requireLoadedTextures:true,onBatch:walls.addBatch,mapForSurface({material,uvScale}){
      const source=material.map;
      if(!uvScale||!source?.image)return source;
      if(!repeatingRoofs.has(source)){
        const tiled=source.clone();
        tiled.wrapS=tiled.wrapT=T.RepeatWrapping;
        tiled.repeat.set(1,1);
        tiled.needsUpdate=true;
        repeatingRoofs.set(source,tiled);
      }
      return repeatingRoofs.get(source);
    }});
    batch.rebuild(records,null);
    batch.setSpatial(spatial||key==='edge');
    batch.group.userData.mapCategory='buildings';
    const materials=new Set();
    batch.group.traverse(mesh=>{
      if(!mesh.isMesh)return;
      mesh.userData.mapCategory='buildings';
      materials.add(mesh.material);
    });
    if(key==='edge')for(const material of materials)fadeMapSurface(T,material);
    return {...batch,walls,key};
  }
  function collectBakedBatches(cityObjects){
    for(const {entry,key,span,body,bodyIndex,windowPlacement,matrix} of placements){
      const special=!windowPlacement;
      const library=special?cityObjects:baked;
      const surface=library?.surface(entry.id,entry.signature);
      if(!surface)continue;
      const id=key+':'+span+(special?':landmark':'');
      if(!bakedBatches.has(id))bakedBatches.set(id,{key,span,special,near:new Map(),far:new Map()});
      const pair=bakedBatches.get(id),index=pair.near.size;
      const nearSurfaces=windowPlacement
        ?[...body.overviewSurfaces,...windowPlacement.near.overviewSurfaces]
        :body.overviewSurfaces;
      pair.near.set(index,{tile:body.tile,overviewSurfaces:nearSurfaces});
      const matrixWorld=new T.Matrix4().multiplyMatrices(matrix,surface.mesh.matrixWorld);
      pair.far.set(index,{tile:body.tile,overviewSurfaces:[{...surface,matrixWorld}]});
      pending.get(key).delete(bodyIndex);
      if(windowPlacement){
        const {windows,windowIndex}=windowPlacement;
        windows.near.delete(windowIndex);
        windows.far.delete(windowIndex);
      }
    }
  }

  function addLod(id,{key,span,near,far},labels,farBelow,nearAbove){
    if(!near.size)return;
    const detailed=makeBatch(key,near),distant=makeBatch(key,far);
    detailed.group.name=labels[0]+' '+id;
    distant.group.name=labels[1]+' '+id;
    scene.add(detailed.group,distant.group);
    tiles.set(labels[0]+id,detailed);
    tiles.set(labels[1]+id,distant);
    lods.push(createScreenLod(detailed.group,distant.group,span,farBelow,nearAbove,pixelsPerUnit));
  }

  let wallSector=0;
  function clearBatches(){
    for(const {group,dispose} of tiles.values()){
      group.removeFromParent();
      dispose();
    }
    tiles.clear();
    lods.length=0;
  }
  function build(){
    clearBatches();
    // Use the painted base colors until every shared paint map has pixels.
    // The second build replaces only the buffers, and keeps the current view.
    for(const [key,records] of pending){
      const batch=makeBatch(key,records);
      batch.group.name='Здания '+key;
      scene.add(batch.group);
      tiles.set(key,batch);
    }
    for(const [id,pair] of windowBatches)addLod(id,pair,['Исходные окна','Дальние окна'],3.3,4.6);
    for(const [id,pair] of bakedBatches){
      if(pair.special){
        // Return small landmarks to their original meshes earlier than palaces.
        const nearAbove=Math.min(262,pair.span*11);
        addLod(id,pair,['Исходные особые здания','Особые здания BakeDown'],nearAbove*.8,nearAbove);
      }else addLod(id,pair,['Исходные дома','Дома BakeDown'],30,42);
    }
    for(const {walls} of tiles.values())walls.setSector(wallSector);
  }

  return {
    house,smokeSources,facades,
    setWallSector(sector){
      wallSector=sector;
      for(const {walls} of tiles.values())walls.setSector(sector);
    },
    setSpatial(enabled){
      spatial=enabled;
      // The outskirts extend past the opening view. Cull them by tile even at overview zoom.
      for(const batch of tiles.values())batch.setSpatial(enabled||batch.key==='edge');
    },
    setLodView(pixels){
      pixelsPerUnit=pixels;
      for(const lod of lods)lod.setView(pixels);
    },
    updateLod(dt){
      let settled=false;
      for(const lod of lods)settled=lod.update(dt)||settled;
      return settled;
    },
    landmark(id,plot,scale){
      const entry=template(id,{type:'landmark',id},'medium');
      entry.bounds.getSize(size);
      const w=size.x*scale,d=size.z*scale,height=size.y*scale;
      const y=add(entry,{...plot,w,d,height});
      const localMount=entry.model.group.userData.flagMount;
      const flagMount=localMount&&new T.Vector3(...localMount).applyMatrix4(pose.matrix);
      return {w,d,y,flagMount};
    },
    specialHouse(id,config,plot,detail='low'){
      return add(template(id,{type:'house',config},detail),plot);
    },
    finish(){
      build();
      const painted=Promise.all([...models.values()].map(({model})=>model.ready));
      Promise.all([painted,loadBakedHouses(T),bakedCityObjects]).then(([,library,cityObjects])=>{
        if(disposed){library?.dispose();return;}
        baked=library;
        collectBakedBatches(cityObjects);
        build();
        pending.clear();
        windowBatches.clear();
        bakedBatches.clear();
        placements.length=0;
        // Only the merged buffers reach the GPU. Keep model leases for their paint maps.
        for(const entry of models.values()){
          const {model,surfaces,windows}=entry;
          const geometries=new Set();
          const collect=mesh=>{if(mesh.isMesh)geometries.add(mesh.geometry);};
          model.group.traverse(collect);
          windows?.distant.traverse(collect);
          for(const geometry of geometries)geometry.dispose();
          model.group.clear();
          surfaces.length=0;
          entry.windows=null;
        }
        invalidate();
      });
    },
    dispose(){
      disposed=true;
      facades.dispose();
      clearBatches();
      for(const {model,windows} of models.values()){
        windows?.distant.traverse(mesh=>{if(mesh.isMesh)mesh.geometry.dispose();});
        model.dispose();
      }
      for(const texture of repeatingRoofs.values())texture.dispose();
      repeatingRoofs.clear();
      baked?.dispose();
      baked=null;
      pending.clear();
      windowBatches.clear();
      bakedBatches.clear();
      placements.length=0;
    },
  };
}
