import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {closestPointOnPath,convexOverlap,orientedRect,pathLength,pointOnPath} from '../js/street/road-geometry.js';
import {fadeMapSurface} from './horizon.js';
import {cropFields} from './fields.js';
import {mainStreets} from './places.js';
import {isDryLand,rail,seeded,tileKey,toWorld} from './plan.js';
import {mapTerrainLayer} from './terrain.js';

const bushAsset=new URL('../vendor/sikisi/model/qnature-bush-common/Bush_Common.gltf',import.meta.url);
const palette=['#7d9260','#85966b','#96a473','#6d855b'];

function planPlantings(fabric){
  const streets=[...mainStreets,...fabric.streets];
  const corridors=[...streets,{path:rail.map(toWorld),width:6}];
  const plots=[...fabric.footprints,...fabric.squares.flatMap(({area,building})=>[area,building]),
    ...fabric.courts.map(({area})=>area),...cropFields.map(field=>field.bounds)];
  const routes=streets.map(street=>({...street,length:pathLength(street.path)})).filter(({length})=>length>28);
  const random=seeded(138493),bushes=[];

  function place(x,z,width,height,yaw){
    const radius=width*.64;
    if(!isDryLand(x,z,radius+.8)||
      bushes.some(plant=>(plant.x-x)**2+(plant.z-z)**2<13**2)||
      fabric.lamps.some(lamp=>(lamp.x-x)**2+(lamp.z-z)**2<(radius+.85)**2)||
      corridors.some(({path,width=2.7})=>closestPointOnPath(path,x,z).dist2<(width/2+radius+.72)**2))return;
    const shape=orientedRect(x,z,[1,0],[0,1],2*radius,2*radius);
    if(plots.some(plot=>convexOverlap(plot,shape,.25)))return;
    bushes.push({x,z,width,height,yaw,tint:random()});
  }

  for(let i=0;i<220&&bushes.length<42;i++){
    const {path,width=2.7,length}=routes[Math.floor(random()*routes.length)];
    const {x,z,tangent:[dx,dz]}=pointOnPath(path,(.05+random()*.90)*length);
    const side=random()<.5?-1:1;
    const offset=(width/2+4.3+random()*6)*side;
    place(x-dz*offset,z+dx*offset,3.1+random()*2,1.7+random()*.9,random()*Math.PI*2);
  }
  return bushes;
}

export function createMapVegetation(T,scene,fabric,surfaceHeight,invalidate){
  const bushes=planPlantings(fabric);
  const root=new T.Group();
  root.name='Кусты';
  scene.add(root);
  const overview=new T.Group(),detail=new T.Group();
  detail.visible=false;
  root.add(overview,detail);
  let assets,disposed=false;

  new GLTFLoader().loadAsync(bushAsset.href).then(({scene:model})=>{
    const source=model.children[0];
    const {geometry,material:original}=source;
    const map=original.map;
    original.dispose();
    if(disposed){geometry.dispose();map.dispose();return;}
    geometry.computeBoundingBox();
    const bounds=geometry.boundingBox,center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
    geometry.translate(-center.x,-bounds.min.y,-center.z);
    const material=new T.MeshLambertMaterial({map,side:original.side,
      alphaTest:original.alphaTest,vertexColors:geometry.hasAttribute('color')});
    fadeMapSurface(T,material);
    const applyHorizon=material.onBeforeCompile;
    material.customProgramCacheKey=()=> 'city-map-vegetation';
    material.onBeforeCompile=shader=>{
      applyHorizon(shader);
      // Preserve the painted silhouette and tint the leaves with the city's palette.
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 leaves=texture2D(map,vMapUv);
        diffuseColor.rgb*=.78+.22*max(max(leaves.r,leaves.g),leaves.b);
        diffuseColor.a*=leaves.a;
      `);
    };
    assets={geometry,material,map};
    const dummy=new T.Object3D(),color=new T.Color();
    function batch(parent,plants){
      const mesh=new T.InstancedMesh(geometry,material,plants.length);
      mesh.name='Quaternius · Куст';
      mesh.layers.set(mapTerrainLayer);
      mesh.castShadow=mesh.receiveShadow=true;
      for(const [i,{x,z,width,height,yaw,tint}] of plants.entries()){
        const scale=width/Math.max(size.x,size.z);
        dummy.position.set(x,surfaceHeight(x,z)-.045,z);
        dummy.scale.set(scale,height/size.y,scale);
        dummy.rotation.y=yaw;
        dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix);
        mesh.setColorAt(i,color.set(palette[Math.floor(tint*palette.length)]));
      }
      mesh.computeBoundingSphere();
      parent.add(mesh);
    }
    const tiles=new Map();
    for(const plant of bushes){
      const key=tileKey(plant.x,plant.z,112);
      if(!tiles.has(key))tiles.set(key,[]);
      tiles.get(key).push(plant);
    }
    batch(overview,bushes);
    for(const tile of tiles.values())batch(detail,tile);
    invalidate();
  }).catch(error=>console.warn('City vegetation could not load:',error));
  return {
    setSpatial(value){overview.visible=!value;detail.visible=value;},
    dispose(){
      disposed=true;
      root.removeFromParent();
      if(assets){
        for(const mesh of [...overview.children,...detail.children])mesh.dispose();
        assets.geometry.dispose();assets.map.dispose();assets.material.dispose();
      }
    },
  };
}
