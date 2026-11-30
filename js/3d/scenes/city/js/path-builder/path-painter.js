import {createPavingSurface} from './paving-art.js';
import {createPavingMaterials} from './paving-shader.js';
import {createTerrainMeshUpdater,TERRAIN_CHUNK_CELLS} from './terrain-mesh.js';

function roadRegions(paths,plazas){
  const regions=[];
  for(const path of paths){
    // Include kerbs, painted wear and the widest selectable paving style.
    const r=Math.max(12,(path.width||0)/2+9);
    for(let i=1;i<path.p.length;i++){
      const [x,z]=path.p[i-1],[nextX,nextZ]=path.p[i];
      regions.push({minX:Math.min(x,nextX)-r,maxX:Math.max(x,nextX)+r,
        minZ:Math.min(z,nextZ)-r,maxZ:Math.max(z,nextZ)+r});
    }
  }
  for(const {x,z,width,depth} of plazas){
    const r=Math.hypot(width,depth)+4;
    regions.push({minX:x-r,maxX:x+r,minZ:z-r,maxZ:z+r});
  }
  return regions;
}

// World-aligned chunks share one atlas, so cobbles still meet at their edges. The final
// mosaic is uploaded once per edit. One auxiliary RGBA atlas carries both
// animation arrival (red) and antialiased stone-interior coverage (green).
// Neither atlas needs uploads during a frame of animation.
export function createPathPainter(THREE,scene,{waterMaskCanvas=null,waterMaskTexture=null}={}){
  const pavement=createPavingSurface({waterMaskCanvas});
  const texture=new THREE.CanvasTexture(pavement.finalCanvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=8;
  const beforeTexture=new THREE.CanvasTexture(pavement.beforeCanvas);
  beforeTexture.colorSpace=THREE.SRGBColorSpace;
  const revealTexture=new THREE.CanvasTexture(pavement.progressCanvas);
  revealTexture.minFilter=THREE.LinearFilter;revealTexture.magFilter=THREE.LinearFilter;
  revealTexture.generateMipmaps=false;
  const stoneTexture=new THREE.CanvasTexture(pavement.stoneCanvas);
  stoneTexture.colorSpace=THREE.SRGBColorSpace;
  stoneTexture.wrapS=THREE.RepeatWrapping;stoneTexture.wrapT=THREE.RepeatWrapping;
  stoneTexture.anisotropy=8;
  const {material,animationMaterial}=createPavingMaterials(THREE,{
    finalTexture:texture,beforeTexture,revealTexture,stoneTexture,waterMaskTexture});
  const terrainMesh=createTerrainMeshUpdater(THREE,{chunkCells:TERRAIN_CHUNK_CELLS});
  const mesh=new THREE.Group();mesh.name='city-paving';scene.add(mesh);
  const tiles=new Map();
  let terrain={heightAt:()=>0,landscape:{},terrainContacts:[],subdivision:null},coverage=[];
  const updateTiles=()=>{
    const {heightAt,landscape,terrainContacts,subdivision}=terrain;
    terrainMesh.update(landscape,heightAt,terrainContacts,{coverage,subdivision});
    for(const chunk of terrainMesh.chunks){
      const previous=tiles.get(chunk);
      if(!chunk.geometry){
        if(previous){mesh.remove(previous);tiles.delete(chunk);}
        continue;
      }
      if(previous){previous.geometry=chunk.geometry;continue;}
      const tile=new THREE.Mesh(chunk.geometry,material);
      tile.rotation.x=-Math.PI/2;tile.position.y=.065;
      tile.renderOrder=2;tile.userData.noOutline=true;
      mesh.add(tile);tiles.set(chunk,tile);
    }
  };
  const setMaterial=next=>{for(const tile of tiles.values())tile.material=next;};
  const setTerrain=(heightAt,landscape,terrainContacts,subdivision)=>{
    terrain={heightAt,landscape,terrainContacts,subdivision};
    updateTiles();
  };
  const setPaths=(paths,options)=>{
    const change=pavement.setPaths(paths,options);
    if(change.finalChanged)texture.needsUpdate=true;
    if(change.beforeChanged)beforeTexture.needsUpdate=true;
    // The green coverage channel changes whenever the street geometry does,
    // including instant placement and deletion without a reveal animation.
    if(change.progressChanged)revealTexture.needsUpdate=true;
    if(change.finalChanged){coverage=roadRegions(paths,options?.forecourts||[]);updateTiles();}
    animationMaterial.uniforms.uProgress.value=pavement.getProgress();
    setMaterial(pavement.isAnimating()?animationMaterial:material);
  };
  const setPavingStyle=mode=>{
    if(pavement.setStyle(mode)){
      texture.needsUpdate=true;
      revealTexture.needsUpdate=true;
      setMaterial(material);
    }
  };
  const refreshWaterMask=()=>{
    const change=pavement.refreshWaterMask();
    texture.needsUpdate=true;
    if(change.beforeChanged)beforeTexture.needsUpdate=true;
  };
  const update=time=>{
    if(!pavement.update(time))return;
    animationMaterial.uniforms.uProgress.value=pavement.getProgress();
    if(!pavement.isAnimating())setMaterial(material);
  };
  function dispose(){
    scene.remove(mesh);terrainMesh.dispose();material.dispose();animationMaterial.dispose();
    texture.dispose();beforeTexture.dispose();revealTexture.dispose();stoneTexture.dispose();
    pavement.dispose();
  }
  return {setPaths,setTerrain,setPavingStyle,refreshWaterMask,update,dispose,
    mesh,stoneTexture};
}
