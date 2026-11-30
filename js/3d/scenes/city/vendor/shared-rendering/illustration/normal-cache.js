// Geometry-aware caching used by the static workbench only.
export function createGeometryNormalCache(THREE, scene, camera) {
 const cachedNormals = new Map();
 const cachedCameraWorld = new THREE.Matrix4(), cachedCameraProjection = new THREE.Matrix4();
 let normalCacheValid = false, normalScan = 0;
 function scan() {
 const hidden = [];
    let dirty = !normalCacheValid ||
      !cachedCameraWorld.equals(camera.matrixWorld) ||
      !cachedCameraProjection.equals(camera.projectionMatrix);
    cachedCameraWorld.copy(camera.matrixWorld);
    cachedCameraProjection.copy(camera.projectionMatrix);
    const scan = ++normalScan;
    // Only visible geometry participates. A cached world matrix and attribute
    // revision tell us if rerendering the normal target would change a pixel.
    scene.traverseVisible(object => {
      // Atmospheric sprites belong only to the color pass, never the metal outline.
      if (object.isPoints && object.userData.atmosphere) {
        hidden.push(object);
        return;
      }
      if (!object.isMesh) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      if (materials.some(material => material?.transparent && material.opacity < 1)) {
        hidden.push(object);
        return;
      }
      const geometry=object.geometry;
      const positionVersion=geometry?.attributes?.position?.version??0;
      const normalVersion=geometry?.attributes?.normal?.version??0;
      const indexVersion=geometry?.index?.version??0;
      const instanceVersion=object.instanceMatrix?.version??0;
      let record=cachedNormals.get(object);
      if(!record){
        dirty=true;
        record={world:object.matrixWorld.clone()};
        cachedNormals.set(object,record);
      }else if(!record.world.equals(object.matrixWorld) ||
        record.geometry!==geometry || record.positionVersion!==positionVersion ||
        record.normalVersion!==normalVersion || record.indexVersion!==indexVersion ||
        record.instanceVersion!==instanceVersion){
        dirty=true;
        record.world.copy(object.matrixWorld);
      }
      if(object.isSkinnedMesh||object.morphTargetInfluences?.length)dirty=true;
      Object.assign(record,{geometry,positionVersion,normalVersion,indexVersion,
        instanceVersion,seen:scan});
    });
    for(const [object,record] of cachedNormals){
      if(record.seen!==scan){cachedNormals.delete(object);dirty=true;}
    }

 return {dirty,hidden};
 }
 return {scan,validate(){normalCacheValid=true;},invalidate(){normalCacheValid=false;cachedNormals.clear();}};
}
