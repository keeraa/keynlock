import {bankZAt,canalMouth,canalWidth,freightCanal,northBank,southBank,toWorld,WATER_LEVEL} from './plan.js';
import {mapHouseViewLayer} from './wall-visibility.js';

const staticCategories=new Set(['buildings','scenery','lamps']);

export function createRiverVisibility(T){
  const north=northBank.map(toWorld),south=southBank.map(toWorld);
  const cuts=[...new Set([...north,...south].map(([x])=>x))].sort((a,b)=>a-b);
  const canal=freightCanal.map(toWorld),water=[];
  // The water mesh underlays the land cutout. Bound the holes, including
  // the rasterized round joins, rather than testing the full water plane.
  const box=(x0,x1,z0,z1,pad)=>new T.Box3(
    new T.Vector3(x0-pad,WATER_LEVEL,z0-pad),new T.Vector3(x1+pad,WATER_LEVEL,z1+pad));
  for(let i=1;i<cuts.length;i++){
    const x0=cuts[i-1],x1=Math.min(cuts[i],cuts.at(-1)-.0001);
    water.push(box(x0,x1,Math.min(bankZAt(north,x0),bankZAt(north,x1)),
      Math.max(bankZAt(south,x0),bankZAt(south,x1)),1.2));
  }
  for(let i=1;i<canal.length;i++){
    const [a,b]=canal[i-1],[c,d]=canal[i];
    water.push(box(Math.min(a,c),Math.max(a,c),Math.min(b,d),Math.max(b,d),canalWidth/2+1.2));
  }
  for(const {bounds:[x0,x1,z0,z1]} of canalMouth)water.push(box(x0,x1,z0,z1,1.2));
  const matrix=new T.Matrix4(),point=new T.Vector3();
  let worldBounds=new WeakMap();
  let clipped=[],cachedCapture;
  const planes=[[0,-1,1],[0,1,-1],[1,-1,1],[1,1,-1]];

  function clip(polygon,axis,edge,sign){
    const output=[];
    for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length];
      const inside=(a[axis]-edge)*sign>=0,endsInside=(b[axis]-edge)*sign>=0;
      if(inside)output.push(a);
      if(inside!==endsInside){
        const t=(edge-a[axis])/(b[axis]-a[axis]);
        output.push(a.map((value,index)=>value+t*(b[index]-value)));
      }
    }
    return output;
  }

  function inView(camera){
    cachedCapture=undefined;
    clipped=[];
    if(!camera.isOrthographicCamera)return true;
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    for(const {min,max} of water){
      let polygon=[[min.x,min.z],[max.x,min.z],[max.x,max.z],[min.x,max.z]].map(([x,z])=>{
        point.set(x,WATER_LEVEL,z).applyMatrix4(matrix);
        return [point.x,point.y,x,z];
      });
      for(const [axis,edge,sign] of planes)polygon=clip(polygon,axis,edge,sign);
      if(polygon.length)clipped.push(polygon);
    }
    return clipped.length>0;
  }

  function boundsOf(mesh){
    if(worldBounds.has(mesh))return worldBounds.get(mesh);
    if(mesh.isInstancedMesh&&mesh.boundingBox===null)mesh.computeBoundingBox();
    if(mesh.geometry.boundingBox===null)mesh.geometry.computeBoundingBox();
    const bounds=(mesh.boundingBox??mesh.geometry.boundingBox).clone().applyMatrix4(mesh.matrixWorld);
    worldBounds.set(mesh,bounds);
    return bounds;
  }

  function reflectionCapture(camera,textureMatrix,target,distortion){
    if(cachedCapture!==undefined)return cachedCapture;
    if(!clipped.length)return null;
    // Offset from the animated normal map, plus the linear-filter footprint.
    const radius=distortion*(.001+1/Math.max(1,Math.abs(camera.position.y-WATER_LEVEL)));
    const range=(low,high,size)=>{
      const start=T.MathUtils.clamp(Math.floor((low-radius)*size)-2,0,size-1);
      const end=T.MathUtils.clamp(Math.ceil((high+radius)*size)+2,start+1,size);
      return [start,end-start];
    };
    // Clamp each end independently: with an off-centre camera, visible water
    // can sample the outermost reflection texel for an entire strip.
    const regions=clipped.map(polygon=>{
      let u0=Infinity,v0=Infinity,u1=-Infinity,v1=-Infinity;
      for(const [,,x,z] of polygon){
        point.set(x,WATER_LEVEL,z).applyMatrix4(textureMatrix);
        u0=Math.min(u0,point.x);u1=Math.max(u1,point.x);
        v0=Math.min(v0,point.y);v1=Math.max(v1,point.y);
      }
      const [x,width]=range(u0,u1,target.width),[y,height]=range(v0,v1,target.height);
      return {x0:x,y0:y,x1:x+width,y1:y+height};
    });
    const x=Math.min(...regions.map(r=>r.x0)),y=Math.min(...regions.map(r=>r.y0));
    const width=Math.max(...regions.map(r=>r.x1))-x,height=Math.max(...regions.map(r=>r.y1))-y;
    const viewport=width===target.width&&height===target.height?null:{x,y,width,height};
    cachedCapture={viewport,draw(scene,render){
      const hidden=[],p=textureMatrix.elements;
      function axis(bounds,i,size){
        const {min,max}=bounds;
        const a=p[i]*min.x,b=p[i]*max.x,c=p[i+4]*min.y,d=p[i+4]*max.y,e=p[i+8]*min.z,f=p[i+8]*max.z;
        return [(p[i+12]+Math.min(a,b)+Math.min(c,d)+Math.min(e,f))*size-1,
          (p[i+12]+Math.max(a,b)+Math.max(c,d)+Math.max(e,f))*size+1];
      }
      scene.traverseVisible(mesh=>{
        // Buildings, trees and lamps have static world bounds. Keep bridges,
        // the animated boats and the shared terrain in the existing pass.
        if(!mesh.isMesh||mesh.layers.isEnabled(mapHouseViewLayer)||!staticCategories.has(mesh.userData.mapCategory))return;
        const bounds=boundsOf(mesh);
        const [x0,x1]=axis(bounds,0,target.width),[y0,y1]=axis(bounds,1,target.height);
        if(regions.some(r=>x0<=r.x1&&x1>=r.x0&&y0<=r.y1&&y1>=r.y0))return;
        mesh.visible=false;
        hidden.push(mesh);
      });
      try{render();}
      finally{for(const mesh of hidden)mesh.visible=true;}
    }};
    return cachedCapture;
  }
  return {inView,reflectionCapture,invalidate(){
    cachedCapture=undefined;
    worldBounds=new WeakMap();
  }};
}
