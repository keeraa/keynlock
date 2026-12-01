// GlTF parts usually have distinct materials on the same ship. At city scale
// share each rigid part across copies of that ship, preserving its UVs and paint.
export function createVesselBatches(T,parent){
  const root=new T.Group(),sets=[];
  root.name='Корпуса судов общего плана';
  parent.add(root);
  let enabled=true;

  function add(vessels,animations,baked){
    if(!baked&&vessels.length<2)return;
    const parts=[],hidden=[];
    const animated=new Set(animations.flatMap(clip=>clip.tracks.map(track=>T.PropertyBinding.parseTrackName(track.name).nodeName)));
    function collect(nodes){
      const [source]=nodes;
      if(!source.visible||source.userData.dynamic||source.userData.rowlock||animated.has(source.name))return;
      if(source.isMesh&&!source.children.length&&!source.isSkinnedMesh&&!source.morphTargetInfluences&&
        !Array.isArray(source.material)&&!source.material.transparent){
        hidden.push(...nodes);
        if(!baked)batchPart(source,nodes);
      }
      for(let i=0;i<source.children.length;i++)collect(nodes.map(node=>node.children[i]));
    }
    function batchPart(source,nodes,material=source.material){
      const batch=new T.InstancedMesh(source.geometry,material,vessels.length);
      batch.receiveShadow=source.receiveShadow;
      batch.castShadow=source.castShadow;
      batch.renderOrder=source.renderOrder;
      batch.frustumCulled=false;
      batch.count=0;
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      root.add(batch);
      parts.push({batch,nodes});
      return batch;
    }
    const models=vessels.map(boat=>boat.model);
    collect(models);
    if(baked&&hidden.length){
      const batch=batchPart(baked.mesh,models,baked.material);
      batch.name='Судно BakeDown';
      batch.receiveShadow=true;
    }
    sets.push({vessels,parts,hidden});
    for(const mesh of hidden)mesh.visible=!enabled;
  }

  function setOverview(value){
    if(enabled===value)return;
    enabled=value;
    root.visible=value;
    for(const {hidden} of sets)for(const mesh of hidden)mesh.visible=!value;
  }

  function update(){
    if(!enabled)return;
    for(const {vessels,parts} of sets){
      const active=[];
      for(let i=0;i<vessels.length;i++)if(vessels[i].root.visible)active.push(i);
      for(const {batch,nodes} of parts){
        batch.count=active.length;
        for(let i=0;i<active.length;i++)batch.setMatrixAt(i,nodes[active[i]].matrixWorld);
        batch.instanceMatrix.needsUpdate=true;
      }
    }
  }

  return {add,setOverview,update,dispose(){
    root.removeFromParent();
    for(const {parts} of sets)for(const {batch} of parts)batch.dispose();
    sets.length=0;
  }};
}
