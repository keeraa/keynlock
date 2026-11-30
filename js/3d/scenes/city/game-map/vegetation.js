import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {closestPointOnPath,convexOverlap,orientedRect,pathLength,pointOnPath} from '../js/street/road-geometry.js';
import {fadeMapSurface} from './horizon.js';
import {cropFields} from './fields.js';
import {mainStreets} from './places.js';
import {isDryLand,rail,seeded,toWorld} from './plan.js';
import {mapTerrainLayer} from './terrain.js';

const grassAsset=new URL('../vendor/sikisi/model/qnature-grass-common-short/Grass_Common_Short.gltf',import.meta.url);
const bushAsset=new URL('../vendor/sikisi/model/qnature-bush-common/Bush_Common.gltf',import.meta.url);

function planPlantings(fabric){
  const streets=[...mainStreets,...fabric.streets];
  const corridors=[...streets,{path:rail.map(toWorld),width:6}];
  const plots=[...fabric.footprints,...fabric.squares.flatMap(({area,building})=>[area,building]),
    ...fabric.courts.map(({area})=>area),...cropFields.map(field=>field.bounds)];
  const routes=streets.map(street=>({...street,length:pathLength(street.path)})).filter(({length})=>length>28);
  const random=seeded(138493),bushes=[],grass=[];

  function place(list,x,z,width,height,yaw,spacing){
    const radius=width*.64;
    if(!isDryLand(x,z,radius+.8)||
      list.some(plant=>(plant.x-x)**2+(plant.z-z)**2<spacing**2)||
      fabric.lamps.some(lamp=>(lamp.x-x)**2+(lamp.z-z)**2<(radius+.85)**2)||
      corridors.some(({path,width=2.7})=>closestPointOnPath(path,x,z).dist2<(width/2+radius+.72)**2))return;
    const shape=orientedRect(x,z,[1,0],[0,1],2*radius,2*radius);
    if(plots.some(plot=>convexOverlap(plot,shape,.25)))return;
    list.push({x,z,width,height,yaw,tint:random()});
  }

  for(let i=0;i<650&&(bushes.length<42||grass.length<136);i++){
    const {path,width=2.7,length}=routes[Math.floor(random()*routes.length)];
    const {x,z,tangent:[dx,dz]}=pointOnPath(path,(.05+random()*.90)*length);
    const side=random()<.5?-1:1;
    if(i%3===0&&bushes.length<42){
      const offset=(width/2+4.3+random()*6)*side;
      place(bushes,x-dz*offset,z+dx*offset,3.1+random()*2,1.7+random()*.9,random()*Math.PI*2,13);
    }else if(grass.length<136){
      const offset=(width/2+2.3+random()*2.8)*side;
      for(let j=0;j<3&&grass.length<136;j++){
        const shift=(j-1)*(2.6+random()*1.1);
        place(grass,x-dz*offset+dx*shift,z+dx*offset+dz*shift,
          1.45+random()*.95,.50+random()*.52,random()*Math.PI*2,2.25);
      }
    }
  }
  return {grass,bushes};
}

export function createMapVegetation(T,scene,fabric,surfaceHeight,invalidate){
  const {grass,bushes}=planPlantings(fabric);
  const root=new T.Group(),loader=new GLTFLoader();
  root.name='Кусты и низкая трава';
  scene.add(root);
  const batches=[];
  let detail=false,disposed=false;

  function addBatch(asset,placements,isGrass,palette){
    return loader.loadAsync(asset.href).then(({scene:model})=>{
      const source=model.children[0];
      const {geometry,material:original}=source;
      const map=original.map;
      original.dispose();
      if(disposed){geometry.dispose();map.dispose();return;}
      geometry.computeBoundingBox();
      const bounds=geometry.boundingBox,center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
      geometry.translate(-center.x,-bounds.min.y,-center.z);
      const colors=geometry.getAttribute('color');
      if(isGrass&&colors)for(let i=0;i<colors.count;i++){
        const shade=.48+.52*colors.getX(i);
        colors.setXYZ(i,shade,shade,shade);
      }
      const material=new T.MeshLambertMaterial({map,side:original.side,
        alphaTest:original.alphaTest,vertexColors:Boolean(colors)});
      fadeMapSurface(T,material);
      const applyHorizon=material.onBeforeCompile;
      material.customProgramCacheKey=()=> 'city-map-vegetation';
      material.onBeforeCompile=shader=>{
        applyHorizon(shader);
        // Preserve the painted silhouettes and tint both models with the city's palette.
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          vec4 leaves=texture2D(map,vMapUv);
          diffuseColor.rgb*=.78+.22*max(max(leaves.r,leaves.g),leaves.b);
          diffuseColor.a*=leaves.a;
        `);
      };
      const mesh=new T.InstancedMesh(geometry,material,placements.length);
      mesh.name=isGrass?'Quaternius · Трава Short':'Quaternius · Куст';
      mesh.layers.set(mapTerrainLayer);
      mesh.castShadow=!isGrass;
      mesh.receiveShadow=true;
      mesh.visible=!isGrass||detail;
      const dummy=new T.Object3D(),color=new T.Color();
      for(const [i,{x,z,width,height,yaw,tint}] of placements.entries()){
        const scale=width/Math.max(size.x,size.z);
        dummy.position.set(x,surfaceHeight(x,z)-.045,z);
        dummy.scale.set(scale,height/size.y,scale);
        dummy.rotation.y=yaw;
        dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix);
        color.set(palette[Math.floor(tint*palette.length)]);
        mesh.setColorAt(i,color);
      }
      mesh.computeBoundingSphere();
      root.add(mesh);
      batches.push({mesh,isGrass});
      invalidate();
    }).catch(error=>console.warn('City vegetation could not load:',error));
  }

  addBatch(bushAsset,bushes,false,['#7d9260','#85966b','#96a473','#6d855b']);
  addBatch(grassAsset,grass,true,['#a3a573','#939a62','#829564','#b0a876']);
  return {
    setDetail(enabled){
      detail=enabled;
      for(const {mesh,isGrass} of batches)if(isGrass)mesh.visible=enabled;
    },
    dispose(){
      disposed=true;
      root.removeFromParent();
      for(const {mesh} of batches){
        mesh.dispose();mesh.geometry.dispose();mesh.material.map.dispose();mesh.material.dispose();
      }
    },
  };
}
