import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {VESSEL_SMOKE_OUTLET} from '../shipyard/vessel-anchors.js';
import {bankZAt,freightCanal,northBank,southBank,toWorld,WATER_LEVEL} from './plan.js';
import {fadeMapSurface,horizonWidth} from './horizon.js';
import {createEastHarbor,planHarborVisits,sampleHarborVisit} from './harbor.js';
import {createVesselCrews} from './vessel-crew.js';
import {createVesselBatches} from './vessel-batches.js';
import {overviewThreshold} from './baked-city-life.js';

const riverBanks=[northBank,southBank].map(bank=>bank.map(toWorld));
const exitX=horizonWidth/2+95;

// Bounds in the SIKISI models' coordinates, measured from the waterline
// origin. Include the bowsprit, flagstaff, oars and paddle wheels.
const skiff={id:'skiff',halfLength:2.77,halfBeam:2.38,height:1.12};
const cutter={id:'cutter',halfLength:7.77,halfBeam:1.67,height:10.59};
const ferry={id:'ferry',halfLength:4.57,halfBeam:1.82,height:3.41,scale:1.55};
const tug={id:'tug',halfLength:5.57,halfBeam:2.59,height:4.80};
export const riverVessels=[
  {...ferry,name:'Речной омнибус',direction:1,phase:.224},
  {...cutter,name:'Седьмая печать',scale:1.29,direction:1,phase:.35},
  {...skiff,name:'Горькая мята',scale:1.32,direction:1,phase:.47},
  {...ferry,name:'Через туман',direction:1,phase:.59},
  {...tug,name:'Веретено',scale:1.26,direction:1,phase:.745},
  {...cutter,name:'Печать на воде',scale:1.16,direction:-1,phase:.218},
  {...tug,name:'Медный жук',scale:1.4,direction:-1,phase:.35},
  {...ferry,name:'Кленовый берег',scale:1.37,direction:-1,phase:.463},
  {...skiff,name:'Соль и вереск',scale:1.52,direction:-1,phase:.565},
  {...cutter,name:'Западный дозор',scale:1.17,direction:-1,phase:.723},
];
export const canalVessels=[
  {...skiff,name:'Рыбацкая лодка · Канал',halfBeam:2.15,scale:1.12,phase:.454,waterway:'canal'},
  {...skiff,name:'Лодка у складов · Канал',halfBeam:2.15,scale:1.03,phase:.71,waterway:'canal'},
];
export const harborVessels=[
  {id:'schooner',name:'Дальний свет',scale:1.5,halfLength:10.56,halfBeam:2.58,height:11.69,dwell:15},
  {...ferry,name:'На разгрузку',dwell:11},
  {...skiff,name:'У лодочного причала',halfBeam:2.15,scale:1.3,dwell:10},
];
export const riverBoatClearance={
  length:2*Math.max(...riverVessels.map(({scale,halfLength})=>scale*halfLength)),
  halfBeam:Math.max(...riverVessels.map(({scale,halfBeam})=>scale*halfBeam))+.4,
  height:Math.max(...riverVessels.map(({scale,height})=>scale*height))+.52,
};

export function createRiverRoute(T,direction=1){
  const [north,south]=riverBanks;
  const points=Array.from({length:115},(_,i)=>{
    const x=direction*exitX*(2*i/114-1);
    const shoreX=T.MathUtils.clamp(x,north[0][0],north.at(-1)[0]-.001);
    const near=bankZAt(north,shoreX),far=bankZAt(south,shoreX);
    // Leave the bridge on its original headings before moving away from the quays.
    const harbor=T.MathUtils.smoothstep(shoreX,383,410);
    const lane=direction===1?T.MathUtils.lerp(.257,.76,harbor):T.MathUtils.lerp(.743,.91,harbor);
    return new T.Vector3(x,0,T.MathUtils.lerp(near,far,lane));
  });
  const route=new T.CatmullRomCurve3(points);
  route.arcLengthDivisions=800;
  return route;
}

export function createCanalRoute(T){
  const bank=freightCanal.map(point=>{
    const [x,z]=toWorld(point);
    return new T.Vector3(x,0,z);
  });
  const inlet=bank[0],upper=bank[1],outer=inlet.clone();
  outer.z+=(exitX-inlet.x)*(inlet.z-upper.z)/(inlet.x-upper.x);
  outer.x=exitX;

  // Turn in open water just past the mouth, clear of the main river lane.
  const end=bank.pop(),turn=bank.at(-1).clone().lerp(end,.32);
  const center=[outer,...bank,turn];
  const normals=center.map((point,i)=>{
    const previous=center[Math.max(0,i-1)],next=center[Math.min(center.length-1,i+1)];
    return new T.Vector3(next.z-previous.z,0,previous.x-next.x).normalize();
  });
  const radius=3.65;
  const inbound=center.map((point,i)=>point.clone().addScaledVector(normals[i],radius));
  const outbound=center.map((point,i)=>point.clone().addScaledVector(normals[i],-radius)).reverse();
  const across=normals.at(-1),forward=new T.Vector3(-across.z,0,across.x);
  const turnaround=Array.from({length:7},(_,i)=>{
    const angle=(i+1)*Math.PI/8;
    return turn.clone().addScaledVector(across,radius*Math.cos(angle)).addScaledVector(forward,radius*Math.sin(angle));
  });
  const route=new T.CatmullRomCurve3([...inbound,...turnaround,...outbound]);
  route.arcLengthDivisions=1100;
  return route;
}

function wakeTexture(T){
  const width=96,height=40,bytes=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const trail=x/(width-1),side=Math.abs(2*y/(height-1)-1);
    const foam=Math.exp(-((side-.13-trail*.62)**2)/.015);
    const wash=Math.exp(-(side**2)/.11)*.19;
    const opacity=Math.round(255*(1-trail)**1.65*(foam+wash)*(.93+.07*Math.sin(trail*21)**2));
    bytes.fill(Math.min(255,opacity),(y*width+x)*4,(y*width+x)*4+4);
  }
  const map=new T.DataTexture(bytes,width,height);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

function disposeVessel(model){
  const materials=new Set(),textures=new Set(),geometries=new Set(),images=new Set();
  model.traverse(mesh=>{
    if(!mesh.isMesh)return;
    geometries.add(mesh.geometry);
    for(const material of [].concat(mesh.material))materials.add(material);
  });
  for(const material of materials){
    for(const value of Object.values(material))if(value?.isTexture)textures.add(value);
    material.dispose();
  }
  for(const texture of textures){
    if(texture.image?.close)images.add(texture.image);
    texture.dispose();
  }
  for(const image of images)image.close();
  for(const geometry of geometries)geometry.dispose();
}

export function createRiverTraffic(T,scene,invalidateReflection,cityLife){
  const group=new T.Group();
  group.name='Суда на реке';
  const routes=new Map([1,-1].map(direction=>{
    const route=createRiverRoute(T,direction);
    return [direction,{route,period:route.getLength()/5.1}];
  }));
  const canal=createCanalRoute(T);
  const canalTraffic={route:canal,period:canal.getLength()/4.65};
  const harbor=planHarborVisits(T,harborVessels);
  const docks=createEastHarbor(T,group,harborVessels);
  const crews=createVesselCrews(T);
  const batches=createVesselBatches(T,group);
  const showOverview=overviewThreshold(20,25,32);
  let bakedMaterial;
  const alphaMap=wakeTexture(T);
  const wakeMaterial=new T.MeshBasicMaterial({color:'#c3e2d0',alphaMap,transparent:true,opacity:.34,depthWrite:false});
  fadeMapSurface(T,wakeMaterial);
  let disposed=false;
  const specs=[...riverVessels,...canalVessels,...harborVessels.map((vessel,berthIndex)=>
    ({...vessel,berthIndex,visit:harbor.visits[berthIndex]}))];
  const boats=specs.map(spec=>{
    const {name,direction,scale,halfLength,halfBeam,height}=spec;
    const inCanal=spec.waterway==='canal';
    const route=inCanal?canalTraffic:routes.get(direction);
    const root=new T.Group(),hull=new T.Group();
    root.name=name;root.visible=false;
    root.add(hull);group.add(root);
    const geometry=new T.PlaneGeometry(halfLength*(inCanal?1.35:2.25)*scale,halfBeam*(inCanal?2.6:3.9)*scale);
    geometry.rotateX(-Math.PI/2);
    geometry.rotateY(Math.PI);
    const wake=new T.Mesh(geometry,wakeMaterial);
    wake.position.set(-halfLength*(inCanal?1.56:1.95)*scale,.11,0);
    root.add(wake);
    const radius=scale*Math.hypot(halfLength,halfBeam,height/2)+1.5;
    return {...spec,...route,root,hull,wake,model:null,mixer:null,row:null,phase:spec.phase??.8,
      smoke:spec.id==='tug'?{position:new T.Vector3(),size:.29*scale,moving:true,active:false}:null,
      reflection:new T.Sphere(new T.Vector3(),radius)};
  });
  group.userData.reflectionMotion=true;
  scene.add(group);

  const loader=new GLTFLoader(),assets=[];
  const slots=new Map();
  for(const boat of boats){
    if(!slots.has(boat.id))slots.set(boat.id,[]);
    slots.get(boat.id).push(boat);
  }
  const pending=slots.entries();
  async function loadVessels(){
    for(const [id,owners] of pending){
      if(disposed)return;
      const url=new URL(`../assets/map/vessels/${id}.glb`,import.meta.url);
      try{
        const {scene:model,animations}=await loader.loadAsync(url.href);
        const baked=(await cityLife)?.surface('vessel-'+id);
        if(disposed){disposeVessel(model);return;}
        const materials=new Set();
        model.traverse(mesh=>{
          if(!mesh.isMesh)return;
          mesh.castShadow=false;
          mesh.receiveShadow=true;
          for(const material of [].concat(mesh.material))materials.add(material);
        });
        for(const material of materials)fadeMapSurface(T,material);
        assets.push(model);
        for(const boat of owners){
          const vessel=model.clone();
          vessel.scale.setScalar(boat.scale);
          boat.model=vessel;
          boat.hull.add(vessel);
        }
        if(baked&&!bakedMaterial){
          bakedMaterial=baked.material.clone();
          fadeMapSurface(T,bakedMaterial);
        }
        batches.add(owners,animations,baked&&{mesh:baked.mesh,material:bakedMaterial});
        for(const boat of owners){
          const vessel=boat.model;
          if(boat.smoke)boat.smokePipe=vessel.getObjectByName(VESSEL_SMOKE_OUTLET);
          const confined=boat.waterway==='canal'||Boolean(boat.visit);
          boat.row=crews.attach(vessel,id,confined?.36:1);
          if(animations.length){
            boat.mixer=new T.AnimationMixer(vessel);
            for(const clip of animations)boat.mixer.clipAction(clip).play();
          }
        }
        invalidateReflection();
      }catch(error){
        console.warn(`City vessel could not load: ${id}`,error);
      }
    }
  }
  void loadVessels();

  const point=new T.Vector3(),tangent=new T.Vector3();
  function update(time,delta){
    const harborTime=(time+harbor.initialTime)%harbor.duration;
    let docked=-1;
    for(const {root,hull,model,mixer,row,phase,scale,halfLength,height,route,period,visit,berthIndex,wake,reflection} of boats){
      let speed=1;
      if(visit){
        speed=sampleHarborVisit(visit,harborTime,point,tangent);
        if(speed<0){
          root.visible=false;
          continue;
        }
        if(model&&harborTime>=visit.arrive&&harborTime<visit.depart)docked=berthIndex;
        wake.visible=speed>.15;
        wake.scale.x=.55+.45*speed;
      }else{
        const t=(phase+time/period)%1;
        route.getPointAt(t,point);
        route.getTangentAt(t,tangent);
      }
      root.position.set(point.x,WATER_LEVEL,point.z);
      root.rotation.y=Math.atan2(-tangent.z,tangent.x);
      root.visible=Boolean(model)&&Math.abs(root.position.x)<horizonWidth/2+halfLength*scale;
      if(!root.visible)continue;
      const sway=.42+.58*speed;
      hull.position.y=Math.sin(time*1.56+phase*8)*.14*sway;
      hull.rotation.x=Math.sin(time*.98+phase*6)*.047*sway;
      hull.rotation.z=Math.sin(time*1.21+phase*9)*.022*sway;
      mixer?.update(delta);
      row?.(time+phase*3.4,speed);
      reflection.center.set(root.position.x,WATER_LEVEL-height*scale/2,root.position.z);
    }
    docks.setDocked(docked);
    group.updateMatrixWorld();
    batches.update();
    for(const {smoke,smokePipe,root} of boats){
      if(!smoke)continue;
      smoke.active=Boolean(smokePipe)&&root.visible;
      if(smoke.active)smoke.position.setFromMatrixPosition(smokePipe.matrixWorld);
    }
  }
  update(0,0);
  return {update,setView:pixels=>batches.setOverview(showOverview(pixels)),smokeSources:boats.flatMap(({smoke})=>smoke?[smoke]:[]),
    hasReflection:frustum=>boats.some(({root,reflection})=>root.visible&&frustum.intersectsSphere(reflection)),dispose(){
    disposed=true;
    group.removeFromParent();
    for(const {model,mixer,wake} of boats){
      mixer?.stopAllAction();
      mixer?.uncacheRoot(model);
      wake?.geometry.dispose();
    }
    batches.dispose();bakedMaterial?.dispose();
    for(const model of assets)disposeVessel(model);
    crews.dispose();
    docks.dispose();
    wakeMaterial.dispose();alphaMap.dispose();
  }};
}
