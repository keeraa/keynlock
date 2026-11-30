// @ts-check
import * as T from '../vendor/three.js';
import {createVessel,VESSEL_DETAILS} from './models.js';
import {shareLODGeometry} from './lod-geometry-pool.js';
import {createVillageLODSelector} from './vendor/village-performance-budget.js';

export const LOD_LEVELS=Object.freeze(['high','medium','low']);
export const LOD_PIXELS=Object.freeze({high:400,low:150,hysteresis:.12});
const selector=createVillageLODSelector({distances:[1/LOD_PIXELS.high,1/LOD_PIXELS.low],hysteresis:LOD_PIXELS.hysteresis});
const center=new T.Vector3(),scale=new T.Vector3();

/** Pixel footprint works for both perspective distance and orthographic map zoom. */
export function projectedDiameter(camera,object,sphere,viewportHeight){
  object.updateWorldMatrix(true,false);camera.updateMatrixWorld();
  center.copy(sphere.center).applyMatrix4(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
  object.getWorldScale(scale);
  const diameter=sphere.radius*2*Math.max(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z));
  const depth=camera.isPerspectiveCamera?Math.max(camera.near,-center.z):1;
  return diameter*Math.abs(camera.projectionMatrix.elements[5])*viewportHeight/(2*depth);
}

export function selectDetail(pixels,previous=null){
  const old=previous===null?null:LOD_LEVELS.indexOf(previous);
  if(old===-1)throw new Error(`Unknown previous LOD: ${previous}`);
  return LOD_LEVELS[selector.select(1/Math.max(.001,pixels),old)];
}

/** All levels are prepared together; runtime switches only visibility. */
export function createVesselLOD(id,options={}){
  const initial=createVessel(id,{...options,detail:'high'}),group=new T.Group();
  group.name=initial.data.name;group.userData.hudGroup=initial.data.type;group.userData.vesselId=id;
  const sphere=new T.Box3().setFromObject(initial.group).getBoundingSphere(new T.Sphere());
  const models=new Map([['high',initial]]);
  for(const detail of LOD_LEVELS.slice(1))models.set(detail,createVessel(id,{...options,detail}));
  const memory=shareLODGeometry([...models.values()]),counts={};
  for(const [detail,model] of models){
    model.group.visible=detail==='high';group.add(model.group);counts[detail]=0;
    model.group.traverse(o=>{if(o.isMesh)counts[detail]+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;});
  }
  let current='high',override=null,lastTime=0,disposed=false,pixels=Infinity,initialized=false;
  function setDetail(detail){
    if(!VESSEL_DETAILS[detail])throw new Error(`Unknown LOD: ${detail}`);
    if(current===detail)return false;
    models.get(current).group.visible=false;current=detail;
    const active=models.get(current);active.group.visible=true;active.update(lastTime);return true;
  }
  return {group,data:initial.data,
    update(time){lastTime=time;models.get(current).update(time);},
    updateLOD(camera,height){
      pixels=projectedDiameter(camera,group,sphere,height);
      const desired=override||selectDetail(pixels,initialized?current:null);initialized=true;return setDetail(desired);
    },
    setOverride(detail){if(detail!==null&&!VESSEL_DETAILS[detail])throw new Error(`Unknown LOD override: ${detail}`);override=detail;},
    showDetail:setDetail,
    getLODStats(){
      return {level:current,pixels:Number.isFinite(pixels)?Math.round(pixels):null,triangles:counts[current],cached:[...models.keys()],override,memory};
    },
    dispose(){if(disposed)return;disposed=true;for(const model of models.values())model.dispose();models.clear();group.removeFromParent();},
  };
}
