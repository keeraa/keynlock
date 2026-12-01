import {closestPointOnPath,convexOverlap,orientedRect,pathLength,pointOnPath} from '../js/street/road-geometry.js';
import {DISTRICT_PROFILES} from '../js/street/district-profiles.js';
import {districts,isDryLand,rail,railSiding,tileKey,toWorld} from './plan.js';
import {fadeMapSurface} from './horizon.js';
import {mainStreets} from './places.js';
import {createScreenLod} from './screen-lod.js';

const areas=districts.map(([id,u,v])=>({id,center:toWorld([u,v])}));
const tracks=[rail,railSiding].map(path=>path.map(toWorld));
const distance2=(x,z,a,b)=>(x-a)**2+(z-b)**2;

function districtAt(x,z){
  return areas.reduce((nearest,area)=>
    distance2(x,z,...area.center)<distance2(x,z,...nearest.center)?area:nearest).id;
}

export function planStreetLamps(streets,occupied,courts,bridges){
  const paths=[...mainStreets,...streets];
  const lamps=bridges.slice();
  const blocked=[...occupied,...courts.map(court=>court.area)];
  function fits(x,z,road){
    if(!isDryLand(x,z,1.8)||lamps.some(lamp=>distance2(x,z,lamp.x,lamp.z)<9.5**2)||
      tracks.some(track=>closestPointOnPath(track,x,z).dist2<3.6**2))return false;
    const base=orientedRect(x,z,[1,0],[0,1],1.1,1.1);
    return !blocked.some(plot=>convexOverlap(base,plot,.4))&&
      !paths.some(other=>other!==road&&closestPointOnPath(other.path,x,z).dist2<
        ((other.width??3)/2+.45)**2);
  }
  for(const [index,road] of paths.entries()){
    const {path,width=3}=road,length=pathLength(path);
    if(length<7.8||road.surface==='alley')continue;
    const main=index<mainStreets.length;
    const mid=pointOnPath(path,length/2);
    const profile=DISTRICT_PROFILES[road.district??districtAt(mid.x,mid.z)];
    const interval=Math.max(15,profile.lampSpacing*(main?1.50:1.34));
    const count=Math.max(1,Math.round(length/interval));
    for(let i=0;i<count;i++){
      const {x,z,tangent:[dx,dz]}=pointOnPath(path,(i+.5)*length/count);
      const side=(i+index)%2===0?1:-1;
      const offset=width/2+(main?1.05:.62);
      for(const sign of [side,-side]){
        const lx=x-dz*offset*sign,lz=z+dx*offset*sign;
        if(!fits(lx,lz,road))continue;
        const district=road.district??districtAt(lx,lz);
        lamps.push({x:lx,z:lz,district,style:DISTRICT_PROFILES[district].lampStyle,
          yaw:Math.atan2(dx*sign,dz*sign),lightDirection:[dz*sign,-dx*sign]});
        break;
      }
    }
  }
  return lamps;
}

export function createStreetLamps(T,scene,lamps,groundHeight,bakedCityObjects,invalidate){
  const iron=new T.MeshStandardMaterial({color:'#626554',roughness:.82,metalness:.08});
  const amber=new T.MeshStandardMaterial({color:'#bfad86',roughness:.55,emissive:'#ffd891',emissiveIntensity:.045});
  const stone=new T.MeshLambertMaterial({color:'#9c9079'});
  const bronze=new T.MeshLambertMaterial({color:'#82765e'});
  fadeMapSurface(T,amber);
  const geos={
    base:new T.CylinderGeometry(.32,.53,.36,6),
    post:new T.CylinderGeometry(.123,.19,1,7),
    // The base and lamp head hide the ends at this scale. Keep the height,
    // thickness and original shade, simplifying just the shaft.
    farPost:new T.CylinderGeometry(.123,.19,1,4,1,true),
    arm:new T.BoxGeometry(1,.13,.14),
    pane:new T.CylinderGeometry(.32,.23,1,4),
    lid:new T.ConeGeometry(.47,.40,4),
  };
  const tiles=new Map();
  for(const lamp of lamps){
    const key=tileKey(lamp.x,lamp.z,240);
    if(!tiles.has(key))tiles.set(key,[]);
    tiles.get(key).push(lamp);
  }
  const dummy=new T.Object3D(),group=new T.Group(),overview=new T.Group(),detail=new T.Group();
  group.name='Уличные фонари';
  group.add(overview,detail);
  detail.visible=false;
  let pixelsPerUnit=0,disposed=false,lod;
  let materialCopies=[];
  function place(mesh,i,x,y,z,yaw,sy=1){
    dummy.position.set(x,y,z);
    dummy.rotation.y=yaw;
    dummy.scale.set(1,sy,1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
  }
  function addBatches(tile,root,near,far,materials,baked){
    const count=tile.length,arms=tile.filter(lamp=>lamp.style==='industrial').length;
    const base=new T.InstancedMesh(geos.base,materials.stone,count);
    const post=new T.InstancedMesh(geos.post,materials.iron,count);
    const pane=new T.InstancedMesh(geos.pane,amber,count);
    const lid=new T.InstancedMesh(geos.lid,materials.bronze,count);
    const arm=arms?new T.InstancedMesh(geos.arm,materials.iron,arms):null;
    const distant=[];
    if(baked){
      const styles=new Map();
      for(const lamp of tile){
        const style=baked.has(lamp.style)?lamp.style:'plain';
        if(!styles.has(style))styles.set(style,[]);
        styles.get(style).push(lamp);
      }
      for(const [style,items] of styles){
        const mesh=new T.InstancedMesh(baked.get(style).mesh.geometry,materials.baked,items.length);
        mesh.name='Фонари BakeDown';
        for(const [i,{x,z,yaw,level}] of items.entries())place(mesh,i,x,level??groundHeight(x,z),z,yaw);
        distant.push(mesh);
      }
      near.push(base,post,lid);
      if(arm)near.push(arm);
    }else{
      const distantPost=new T.InstancedMesh(geos.farPost,materials.farPost,count);
      distantPost.instanceMatrix=post.instanceMatrix;
      distant.push(distantPost);
      near.push(post);
    }
    far.push(...distant);
    let armIndex=0;
    for(const [i,{x,z,yaw,style,level}] of tile.entries()){
      const y=level??groundHeight(x,z);
      const height=style==='ornate'?5.2:style==='industrial'?4.9:4.45;
      place(base,i,x,y+.11,z,yaw);
      place(post,i,x,y+height/2,z,yaw,height);
      let headX=x,headZ=z;
      if(style==='industrial'){
        const dx=Math.cos(yaw),dz=-Math.sin(yaw);
        place(arm,armIndex++,x+dx*.44,y+height-.06,z+dz*.44,yaw);
        headX+=dx*.84;headZ+=dz*.84;
      }
      place(pane,i,headX,y+height+.21,headZ,yaw,.62);
      place(lid,i,headX,y+height+.62,headZ,yaw);
    }
    for(const mesh of [base,post,pane,lid,arm,...distant]){
      if(!mesh)continue;
      mesh.computeBoundingSphere();
      mesh.userData.mapCategory='lamps';
      mesh.receiveShadow=true;
      mesh.castShadow=mesh===base||mesh===post||mesh===lid;
      root.add(mesh);
    }
  }
  function clearBatches(){
    for(const root of [overview,detail]){
      for(const mesh of root.children)mesh.dispose();
      root.clear();
    }
    for(const material of materialCopies)material.dispose();
  }
  function build(baked){
    clearBatches();
    const near=[],far=[];
    const materials={iron:iron.clone(),stone:stone.clone(),bronze:bronze.clone()};
    if(baked)materials.baked=baked.get('plain').material.clone();
    else materials.farPost=iron.clone();
    materialCopies=Object.values(materials);
    for(const material of materialCopies)fadeMapSurface(T,material);
    addBatches(lamps,overview,near,far,materials,baked);
    for(const tile of tiles.values())addBatches(tile,detail,near,far,materials,baked);
    lod=createScreenLod(near,far,5.2,baked?14:11,baked?19:17,pixelsPerUnit);
  }
  build(null);
  scene.add(group);
  bakedCityObjects?.then(library=>{
    if(disposed||!library)return;
    const styles=['plain','ornate','industrial'];
    const baked=new Map(styles.map(style=>[style,library.surface('lamp-'+style)]));
    if(styles.some(style=>!baked.get(style)))return;
    build(baked);
    invalidate();
  });
  return {setSpatial(enabled){overview.visible=!enabled;detail.visible=enabled;},
    setLodView(pixels){pixelsPerUnit=pixels;lod.setView(pixels);},
    updateLod(dt){return lod.update(dt);},
    setNight(value){amber.emissiveIntensity=value?1.4:.045;},dispose(){
    disposed=true;
    group.removeFromParent();
    clearBatches();
    for(const geometry of Object.values(geos))geometry.dispose();
    iron.dispose();amber.dispose();stone.dispose();bronze.dispose();
  }};
}
