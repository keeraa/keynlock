/** Invalidate the stationary key light only when visible shadow casters change. */
export function cacheLockShadows(scene, light) {
  const shadow=light.shadow;
  shadow.autoUpdate=false;
  const casters=new Map();
  let frame=0;
  scene.onBeforeRender=(renderer,_,camera)=>{
    if(!renderer.shadowMap.enabled||scene.overrideMaterial)return;
    frame++;
    scene.traverseVisible(object=>{
      if(!object.castShadow||!object.geometry||!object.layers.test(camera.layers))return;
      const matrix=object.matrixWorld.elements;
      const weights=object.morphTargetInfluences;
      let previous=casters.get(object);
      if(!previous){
        previous={matrix:matrix.slice(),geometry:object.geometry,weights:weights?.slice(),frame};
        casters.set(object,previous);
        shadow.needsUpdate=true;
      }
      previous.frame=frame;
      const changedShape=weights?.length!==previous.weights?.length||
        weights?.some((value,i)=>Math.abs(value-previous.weights[i])>1e-5);
      if(previous.geometry!==object.geometry||changedShape||matrix.some((value,i)=>Math.abs(value-previous.matrix[i])>1e-5)){
        previous.geometry=object.geometry;
        previous.weights=weights?.slice();
        for(let i=0;i<16;i++)previous.matrix[i]=matrix[i];
        shadow.needsUpdate=true;
      }
    });
    for(const [object,previous] of casters){
      if(previous.frame===frame)continue;
      casters.delete(object);
      shadow.needsUpdate=true;
    }
  };
}
