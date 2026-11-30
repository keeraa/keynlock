import {createOverviewHouses} from './overview-houses.js';

const DETAIL_LIMIT=144;
const DETAIL_WORK_MS=4;

export function createHouseDisplay(THREE,{scene,camera,canvas,records,createDetail,disposeDetail,onChange}){
  const overviewBatch=createOverviewHouses(THREE);
  overviewBatch.group.visible=false;
  scene.add(overviewBatch.group);
  const visible=new Map(),details=new Map();
  const matrix=new THREE.Matrix4(),frustum=new THREE.Frustum();
  let desired=new Map(),pending=[],overview=false,dirty=true,batchDirty=true,selected=null;

  function setVisible(id,group){
    if(visible.get(id)===group)return false;
    visible.get(id)?.removeFromParent();
    if(group){
      scene.add(group);
      visible.set(id,group);
    }else visible.delete(id);
    return true;
  }
  function lookupDetail(id){
    const detail=details.get(id);
    if(detail){
      details.delete(id);
      details.set(id,detail);
    }
    return detail;
  }
  function invalidate(){
    dirty=true;
    batchDirty=true;
  }
  function remove(id){
    setVisible(id,null);
    const detail=details.get(id);
    if(detail){
      details.delete(id);
      disposeDetail(detail);
    }
    desired.delete(id);
    invalidate();
  }
  function update(nextSelected,cameraChanged,cameraMoving,zoomMoving,target,time){
    const pixelsPerMetre=camera.zoom*canvas.clientHeight/(camera.top-camera.bottom);
    // With an orthographic view, ~20–25 px per house still shows useful roof
    // shapes from the batch. Individual details here mostly add draw calls.
    const threshold=zoomMoving?(overview?4.8:4.25):(overview?3.25:2.7);
    const nextOverview=records.size>=350&&pixelsPerMetre<threshold;
    let changed=false;
    if(overview!==nextOverview){
      overview=nextOverview;
      overviewBatch.group.visible=overview;
      changed=true;
      dirty=true;
    }
    if(selected!==nextSelected){
      selected=nextSelected;
      invalidate();
    }
    if(dirty||(!overview&&cameraChanged)){
      camera.updateMatrixWorld();
      matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(matrix);
      desired=new Map();
      for(const [id,record] of records){
        if(record.kind!=='house')continue;
        if(id===selected||(!overview&&frustum.intersectsBox(record.bounds)))desired.set(id,record);
      }
      const byDistance=record=>record.group.position.distanceToSquared(target);
      const detailIds=new Set([...desired.keys()].sort((a,b)=>{
        const sa=a===selected,sb=b===selected;
        return Number(sb)-Number(sa)||byDistance(desired.get(a))-byDistance(desired.get(b));
      }).slice(0,DETAIL_LIMIT));
      for(const id of visible.keys())if(!desired.has(id))changed=setVisible(id,null)||changed;
      for(const [id,record] of desired){
        const detail=detailIds.has(id)?lookupDetail(id):null;
        changed=setVisible(id,detail?.group||record.group)||changed;
      }
      pending=[...detailIds].filter(id=>!details.has(id));
      dirty=false;
    }
    if(overview&&batchDirty){
      overviewBatch.rebuild(records,selected);
      batchDirty=false;
      changed=true;
    }
    const start=performance.now();
    while(pending.length&&(!cameraMoving||pending[0]===selected)&&performance.now()-start<DETAIL_WORK_MS){
      const id=pending.shift(),record=desired.get(id);
      const detail=createDetail(record);
      details.set(id,detail);
      changed=setVisible(id,detail.group)||changed;
    }
    for(const [id,detail] of details){
      if(details.size<=DETAIL_LIMIT)break;
      if(visible.get(id)===detail.group)continue;
      details.delete(id);
      disposeDetail(detail);
    }
    for(const [id,group] of visible){
      const detail=details.get(id);
      if(detail?.group===group)detail.atmosphere?.update(time);
    }
    if(changed)onChange();
  }
  return {
    invalidate,remove,update,
    detail:id=>details.get(id),
    pickGroup:(id,record)=>visible.get(id)||record.group,
    dispose(){
      for(const id of [...visible.keys()])setVisible(id,null);
      for(const detail of details.values())disposeDetail(detail);
      details.clear();
      overviewBatch.group.removeFromParent();
      overviewBatch.dispose();
    },
  };
}
