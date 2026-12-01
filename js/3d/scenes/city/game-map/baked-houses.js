import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {bakedHouseTemplates} from './baked-house-templates.js';

// Version the generated shape and its palette together. Unmatched or edited
// definitions still use the procedural LOD until they are baked again.
export function houseBakeSignature(config,partyWalls,taperTopFloor){
  const input=JSON.stringify([partyWalls,taperTopFloor,Object.entries(config).sort(([a],[b])=>a<b?-1:a>b?1:0)]);
  let hash=2166136261;
  for(let i=0;i<input.length;i++)hash=Math.imul(hash^input.charCodeAt(i),16777619);
  return (hash>>>0).toString(16).padStart(8,'0');
}

const folder=new URL('../assets/game-map-house-lod/',import.meta.url);

export function loadBakedHouses(T){
  return loadBakedSurfaces(T,folder,'houses.glb',bakedHouseTemplates);
}

export async function loadBakedSurfaces(T,folder,modelFile,templates){
  const geometryUrl=new URL(modelFile,folder);
  const colorUrl=new URL('paint.webp',folder);
  if(typeof document==='undefined')return null;
  const [model,image]=await Promise.allSettled([
    new GLTFLoader().loadAsync(geometryUrl.href),
    new T.TextureLoader().loadAsync(colorUrl.href),
  ]);
  const meshes=new Map(),geometries=new Set(),originalMaterials=new Set();
  if(model.status==='fulfilled')model.value.scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    geometries.add(mesh.geometry);
    originalMaterials.add(mesh.material);
    if(Object.hasOwn(templates,mesh.name))meshes.set(mesh.name,mesh);
  });
  for(const material of originalMaterials)material.dispose();
  if(image.status!=='fulfilled'||model.status!=='fulfilled'||meshes.size!==Object.keys(templates).length){
    for(const geometry of geometries)geometry.dispose();
    if(image.status==='fulfilled')image.value.dispose();
    return null;
  }
  const map=image.value;
  map.flipY=false;
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const material=new T.MeshStandardMaterial({map,roughness:.92});
  model.value.scene.updateMatrixWorld(true);
  return {
    surface(id,signature){
      const mesh=meshes.get(id);
      const expected=templates[id]?.signature;
      if(expected!=null&&expected!==signature)return null;
      return mesh?{mesh,material}:null;
    },
    dispose(){
      for(const geometry of geometries)geometry.dispose();
      material.dispose();map.dispose();
      meshes.clear();
    },
  };
}
