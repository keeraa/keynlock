import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {bankZAt,freightCanal,northBank,southBank,toWorld,WATER_LEVEL} from './plan.js';
import {fadeMapSurface,horizonWidth} from './horizon.js';

const riverBanks=[northBank,southBank].map(bank=>bank.map(toWorld));
const berthX=438;
const exitX=horizonWidth/2+95;

// Bounds in the SIKISI models' coordinates, measured from the waterline
// origin. Include the bowsprit, flagstaff, oars and paddle wheels.
const skiff={id:'skiff',halfLength:2.77,halfBeam:1.92,height:.88};
export const riverVessels=[
  {id:'cutter',name:'Седьмая печать',scale:1.29,halfLength:7.77,halfBeam:1.67,height:10.59,direction:1,phase:.34},
  {id:'ferry',name:'Через туман',scale:1.55,halfLength:4.57,halfBeam:1.82,height:3.41,direction:1,phase:.585},
  {id:'tug',name:'Медный жук',scale:1.4,halfLength:5.57,halfBeam:2.59,height:4.80,direction:-1,phase:.274},
  {...skiff,name:'Соль и вереск',scale:1.52,direction:-1,phase:.535},
];
export const canalVessels=[
  {...skiff,name:'Рыбацкая лодка · Канал',scale:1.23,phase:.454,waterway:'canal'},
  {...skiff,name:'Лодка у складов · Канал',scale:1.12,phase:.71,waterway:'canal'},
];
const schooner={id:'schooner',name:'Дальний свет',scale:1.82,halfLength:10.56,halfBeam:2.58,height:11.69};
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
    const portLane=T.MathUtils.smoothstep(shoreX,397,413)*(1-T.MathUtils.smoothstep(shoreX,465,515));
    return new T.Vector3(x,0,T.MathUtils.lerp(near,far,direction===1?.257+.085*portLane:.743));
  });
  const route=new T.CatmullRomCurve3(points);
  route.arcLengthDivisions=800;
  return route;
}

export function createCanalRoute(T){
  const bank=freightCanal.map(point=>{
    const [x,z]=toWorld(point);
    // The upstream bridge crosses the canal at a skew.
    const archOffset=1.38*Math.exp(-(((x-414)/30)**2));
    return new T.Vector3(x,0,z+archOffset);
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

export function schoonerBerth(){
  const [north]=riverBanks;
  const shoreZ=bankZAt(north,berthX);
  const angle=Math.atan2(bankZAt(north,berthX+22)-bankZAt(north,berthX-22),44);
  const offset=9.35;
  return {x:berthX-offset*Math.sin(angle),z:shoreZ+offset*Math.cos(angle),shoreX:berthX,shoreZ,yaw:-angle,
    halfLength:schooner.halfLength*schooner.scale,halfBeam:schooner.halfBeam*schooner.scale,offset};
}

function createWharf(T,group,{shoreX,shoreZ,yaw,offset}){
  const dock=new T.Group();
  dock.name='Восточный причал';
  dock.position.set(shoreX,WATER_LEVEL,shoreZ);
  dock.rotation.y=yaw;
  group.add(dock);
  const box=new T.BoxGeometry(1,1,1);
  const posts=new T.CylinderGeometry(.32,.42,2.8,7);
  const timber=new T.MeshLambertMaterial({color:'#715845'});
  const planks=new T.MeshLambertMaterial();
  const parts=new T.InstancedMesh(box,planks,30);
  parts.castShadow=parts.receiveShadow=true;
  const dummy=new T.Object3D(),tone=new T.Color();
  for(let i=0;i<parts.count;i++){
    dummy.position.set((i-14.5)*1.42,1.32,.45);
    dummy.scale.set(1.4,.23,6.25);
    dummy.updateMatrix();
    parts.setMatrixAt(i,dummy.matrix);
    tone.set(['#9d7c57','#957150','#8c6c50','#a1835f'][i%4]);
    parts.setColorAt(i,tone);
  }
  dock.add(parts);
  function add(geometry,x,y,z,w,h,d){
    const mesh=new T.Mesh(geometry,timber);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    mesh.castShadow=mesh.receiveShadow=true;
    dock.add(mesh);
  }
  for(const z of [-1.85,3.21])add(box,0,1.06,z,42.6,.34,.45);
  for(const x of [-18,-9,0,9,18]){
    add(posts,x,.96,3.41,1,1,1);
    add(posts,x,.40,-1.78,1,1,1);
  }
  const ropes=[];
  for(const side of [-1,1]){
    const curve=new T.QuadraticBezierCurve3(new T.Vector3(side*9,1.89,3.47),
      new T.Vector3(side*10,.93,4.85),new T.Vector3(side*11,1.63,offset-3.15));
    const rope=new T.TubeGeometry(curve,6,.065,4,false);
    ropes.push(rope);
    dock.add(new T.Mesh(rope,timber));
  }
  for(const material of [timber,planks])fadeMapSurface(T,material);
  return ()=>{
    parts.dispose();
    box.dispose();posts.dispose();timber.dispose();planks.dispose();
    for(const rope of ropes)rope.dispose();
  };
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

export function createRiverTraffic(T,scene,invalidateReflection){
  const group=new T.Group();
  group.name='Суда на реке';
  const routes=new Map([1,-1].map(direction=>{
    const route=createRiverRoute(T,direction);
    return [direction,{route,period:route.getLength()/5.1}];
  }));
  const canal=createCanalRoute(T);
  const canalTraffic={route:canal,period:canal.getLength()/4.65};
  const berth=schoonerBerth();
  const disposeWharf=createWharf(T,group,berth);
  const alphaMap=wakeTexture(T);
  const wakeMaterial=new T.MeshBasicMaterial({color:'#c3e2d0',alphaMap,transparent:true,opacity:.34,depthWrite:false});
  fadeMapSurface(T,wakeMaterial);
  let disposed=false;
  const boats=[...riverVessels,...canalVessels,schooner].map(spec=>{
    const {name,direction,scale,halfLength,halfBeam,height}=spec;
    const inCanal=spec.waterway==='canal';
    const route=inCanal?canalTraffic:routes.get(direction);
    const root=new T.Group(),hull=new T.Group();
    root.name=name;root.visible=false;
    root.add(hull);group.add(root);
    let wake=null;
    if(route){
      const geometry=new T.PlaneGeometry(halfLength*(inCanal?1.35:2.25)*scale,halfBeam*(inCanal?2.6:3.9)*scale);
      geometry.rotateX(-Math.PI/2);
      geometry.rotateY(Math.PI);
      wake=new T.Mesh(geometry,wakeMaterial);
      wake.position.set(-halfLength*(inCanal?1.56:1.95)*scale,.11,0);
      root.add(wake);
    }else{
      root.position.set(berth.x,WATER_LEVEL,berth.z);
      root.rotation.y=berth.yaw;
    }
    const radius=scale*Math.hypot(halfLength,halfBeam,height/2)+1.5;
    return {...spec,...route,root,hull,wake,model:null,mixer:null,phase:spec.phase??.8,
      reflection:new T.Sphere(new T.Vector3(),radius)};
  });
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
  void loadVessels();

  const point=new T.Vector3(),tangent=new T.Vector3();
  function update(time,delta){
    for(const {root,hull,model,mixer,phase,scale,halfLength,height,route,period,reflection} of boats){
      if(route){
        const t=(phase+time/period)%1;
        route.getPointAt(t,point);route.getTangentAt(t,tangent);
        root.position.set(point.x,WATER_LEVEL,point.z);
        root.rotation.y=Math.atan2(-tangent.z,tangent.x);
      }
      root.visible=Boolean(model)&&Math.abs(root.position.x)<horizonWidth/2+halfLength*scale;
      if(!root.visible)continue;
      const sway=route?1:.42;
      hull.position.y=Math.sin(time*1.56+phase*8)*.14*sway;
      hull.rotation.x=Math.sin(time*.98+phase*6)*.047*sway;
      hull.rotation.z=Math.sin(time*1.21+phase*9)*.022*sway;
      mixer?.update(delta);
      reflection.center.set(root.position.x,WATER_LEVEL-height*scale/2,root.position.z);
    }
    group.updateMatrixWorld();
  }
  update(0,0);
  return {update,hasReflection:frustum=>boats.some(({root,reflection})=>root.visible&&frustum.intersectsSphere(reflection)),dispose(){
    disposed=true;
    group.removeFromParent();
    for(const {model,mixer,wake} of boats){
      mixer?.stopAllAction();
      mixer?.uncacheRoot(model);
      wake?.geometry.dispose();
    }
    for(const model of assets)disposeVessel(model);
    disposeWharf();
    wakeMaterial.dispose();alphaMap.dispose();
  }};
}
