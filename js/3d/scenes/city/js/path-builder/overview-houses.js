// At the city scale, retain the painted geometry of roofs and facades in
// shared draws. Close-up details and per-building interaction use the same
// individual models the editor already owns.
const indexCount=({mesh,triangleIndices})=>triangleIndices?.length??
  mesh.geometry.index?.count??mesh.geometry.getAttribute('position').count;

function mergeSurfaces(THREE,surfaces){
  const vertices=surfaces.reduce((total,{mesh})=>total+mesh.geometry.getAttribute('position').count,0);
  const indices=surfaces.reduce((total,surface)=>total+indexCount(surface),0);
  const positions=new Float32Array(vertices*3),normals=new Float32Array(vertices*3);
  const uvs=new Float32Array(vertices*2),colors=new Float32Array(vertices*3);
  const index=new (vertices>65535?Uint32Array:Uint16Array)(indices);
  const point=new THREE.Vector3(),normalMatrix=new THREE.Matrix3();
  let vertexOffset=0,indexOffset=0;
  for(const {mesh,material,triangleIndices,uvScale,matrixWorld=mesh.matrixWorld} of surfaces){
    const geometry=mesh.geometry;
    const srcPosition=geometry.getAttribute('position'),srcNormal=geometry.getAttribute('normal');
    const srcUV=geometry.getAttribute('uv'),srcIndex=geometry.index;
    normalMatrix.getNormalMatrix(matrixWorld);
    for(let i=0;i<srcPosition.count;i++){
      const vertex=vertexOffset+i;
      point.fromBufferAttribute(srcPosition,i).applyMatrix4(matrixWorld).toArray(positions,vertex*3);
      point.fromBufferAttribute(srcNormal,i).applyNormalMatrix(normalMatrix).toArray(normals,vertex*3);
      material.color.toArray(colors,vertex*3);
      if(srcUV){
        uvs[vertex*2]=srcUV.getX(i)*(uvScale?.[0]??1);
        uvs[vertex*2+1]=srcUV.getY(i)*(uvScale?.[1]??1);
      }
    }
    const count=triangleIndices?.length??srcIndex?.count??srcPosition.count;
    for(let i=0;i<count;i++)index[indexOffset++]=vertexOffset+(triangleIndices?.[i]??srcIndex?.getX(i)??i);
    vertexOffset+=srcPosition.count;
  }
  const merged=new THREE.BufferGeometry();
  merged.setAttribute('position',new THREE.BufferAttribute(positions,3));
  merged.setAttribute('normal',new THREE.BufferAttribute(normals,3));
  merged.setAttribute('uv',new THREE.BufferAttribute(uvs,2));
  merged.setAttribute('color',new THREE.BufferAttribute(colors,3));
  merged.setIndex(new THREE.BufferAttribute(index,1));
  merged.computeBoundingSphere();
  return merged;
}

function surfaceMaterial(THREE,source,map){
  return new THREE.MeshStandardMaterial({
    map,side:source.side,roughness:source.roughness,vertexColors:true,
  });
}

function surfaceMesh(THREE,geometry,material){
  const mesh=new THREE.Mesh(geometry,material);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  return mesh;
}

export function createOverviewHouses(THREE,{spatial=false,requireLoadedTextures=false,mapForSurface=surface=>surface.material.map,onBatch}={}){
  const group=new THREE.Group();
  group.name='Кийенлок · фасады и крыши общего вида';
  const detail=spatial?new THREE.Group():null;
  const overview=spatial?new THREE.Group():group;
  if(spatial)group.add(overview,detail);
  function setSpatial(enabled){
    if(!spatial)return;
    overview.visible=!enabled;
    detail.visible=enabled;
  }
  setSpatial(false);

  function clear(){
    const materials=new Set();
    for(const root of spatial?[overview,detail]:[overview]){
      for(const mesh of root.children){
        mesh.geometry.dispose();
        materials.add(mesh.material);
      }
      root.clear();
    }
    for(const material of materials)material.dispose();
  }
  function addSpatialMeshes(geometry,material,cells){
    // Both views share the uploaded attributes and indices. Only ranges and
    // bounds differ, so switching views does not regenerate or duplicate them.
    const p=geometry.getAttribute('position'),probe=new THREE.Vector3();
    const meshes=[];
    let vertex=0,index=0;
    for(const cell of cells.values()){
      const bounds=new THREE.Box3();
      const startVertex=vertex;
      let count=0;
      for(const surface of cell){
        const vertices=surface.mesh.geometry.getAttribute('position').count;
        for(let i=0;i<vertices;i++)bounds.expandByPoint(probe.fromBufferAttribute(p,vertex+i));
        vertex+=vertices;
        count+=indexCount(surface);
      }
      const range=new THREE.BufferGeometry();
      range.attributes=geometry.attributes;
      range.setIndex(geometry.index);
      range.setDrawRange(index,count);
      range.boundingBox=bounds;
      const center=bounds.getCenter(new THREE.Vector3());
      let radius2=0;
      for(let i=startVertex;i<vertex;i++){
        radius2=Math.max(radius2,center.distanceToSquared(probe.fromBufferAttribute(p,i)));
      }
      range.boundingSphere=new THREE.Sphere(center,Math.sqrt(radius2));
      const mesh=surfaceMesh(THREE,range,material);
      detail.add(mesh);
      meshes.push(mesh);
      index+=count;
    }
    return meshes;
  }
  function rebuild(records,selected){
    clear();
    const batches=new Map();
    const textureFor=surface=>{
      const map=mapForSurface(surface);
      return requireLoadedTextures&&!map?.image?null:map;
    };
    for(const [id,record] of records){
      if(id===selected)continue;
      for(const surface of record.overviewSurfaces){
        const material=surface.material;
        const key=`${textureFor(surface)?.uuid??''}:${material.side}:${material.roughness}`;
        if(!batches.has(key))batches.set(key,new Map());
        const cells=batches.get(key);
        if(!cells.has(record.tile))cells.set(record.tile,[]);
        cells.get(record.tile).push(surface);
      }
    }
    for(const cells of batches.values()){
      const surfaces=[...cells.values()].flat();
      const geometry=mergeSurfaces(THREE,surfaces);
      const source=surfaces[0].material;
      const material=surfaceMaterial(THREE,source,textureFor(surfaces[0]));
      const full=surfaceMesh(THREE,geometry,material);
      overview.add(full);
      if(spatial){
        const meshes=addSpatialMeshes(geometry,material,cells);
        onBatch?.(full,meshes);
      }
    }
  }
  return {group,rebuild,setSpatial,dispose:clear};
}
