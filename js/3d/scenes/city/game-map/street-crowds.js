import {mergeGeometries} from '../vendor/utils/BufferGeometryUtils.js';
import {planCrowdRoutes} from './crowd-routes.js';
import {fadeMapSurface} from './horizon.js';
import {seeded,tileKey} from './plan.js';

export const crowdLayer=3;
const palette=['#62536a','#9a6252','#536e65','#83684d','#76634f','#536176','#8b7373','#6d7775'];

function walkerGeometry(T,overview=false){
  const parts=[];
  function piece(geometry,x,y,z,shade,bend=0,skin=0){
    if(geometry.index){
      const unfolded=geometry.toNonIndexed();
      geometry.dispose();
      geometry=unfolded;
    }
    geometry.translate(x,y,z);
    const vertices=geometry.attributes.position.count;
    geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(vertices*3).fill(shade),3));
    geometry.setAttribute('legBend',new T.Float32BufferAttribute(new Float32Array(vertices).fill(bend),1));
    geometry.setAttribute('headTint',new T.Float32BufferAttribute(new Float32Array(vertices).fill(skin),1));
    parts.push(geometry);
  }
  piece(new T.CylinderGeometry(.14,.216,.82,overview?4:5,1,overview),0,.84,0,1);
  piece(new T.OctahedronGeometry(.135),0,1.39,0,1,0,1);
  for(const side of [-1,1]){
    const leg=overview?new T.CylinderGeometry(.064,.092,.47,3,1,true):new T.BoxGeometry(.13,.47,.14);
    piece(leg,side*.098,.23,0,.53,side);
    if(!overview)piece(new T.BoxGeometry(.10,.31,.10),side*.19,.84,0,.9,-side*.34);
  }
  const geometry=mergeGeometries(parts);
  for(const part of parts)part.dispose();
  return geometry;
}

export function createStreetCrowds(T,scene,surfaceHeight,streets,cityLife,invalidate){
  const root=new T.Group();
  root.name='Жители на улицах';
  scene.add(root);
  const material=new T.MeshLambertMaterial({vertexColors:true});
  fadeMapSurface(T,material);
  const applyHorizon=material.onBeforeCompile;
  material.onBeforeCompile=shader=>{
    applyHorizon(shader);
    shader.vertexShader=`attribute float legBend;
      attribute float headTint;
      attribute float stride;
      ${shader.vertexShader}`.replace('#include <color_vertex>',`
        #include <color_vertex>
        vColor.rgb=mix(vColor.rgb,vec3(.50,.32,.205),headTint);
      `).replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float swing=legBend*stride;
        transformed.z+=swing*(.58-transformed.y);
        transformed.y+=max(0.0,swing)*max(0.0,.44-transformed.y)*.22;
      `);
  };
  const baseGeometry=walkerGeometry(T);
  const distantGeometry=walkerGeometry(T,true);
  const random=seeded(90031);
  const tiles=new Map();
  for(const route of planCrowdRoutes(streets)){
    const {x,z,dx,dz,length,count}=route;
    const key=tileKey(x+dx*length/2,z+dz*length/2,90);
    if(!tiles.has(key))tiles.set(key,{routes:[],count:0});
    const tile=tiles.get(key);
    tile.routes.push(route);
    tile.count+=count;
  }
  const tint=new T.Color(),matrix=new T.Matrix4();
  const population=[...tiles.values()].reduce((sum,tile)=>sum+tile.count,0);
  // Both views sample the same positions, steps and colors. The distant
  // batch can draw the full map in one call without updating people twice.
  const poses=new Float32Array(population*16),steps=new Float32Array(population),colors=new Float32Array(population*3);
  const detail=new T.Group();
  detail.name='Участки улиц';
  let offset=0,close=false,disposed=false;

  function residentMesh(base,start,count){
    const geometry=new T.BufferGeometry();
    for(const [name,attribute] of Object.entries(base.attributes))geometry.setAttribute(name,attribute);
    geometry.setIndex(base.index);
    const end=start+count;
    const stride=new T.InstancedBufferAttribute(steps.subarray(start,end),1).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('stride',stride);
    const mesh=new T.InstancedMesh(geometry,material,count);
    mesh.instanceMatrix=new T.InstancedBufferAttribute(poses.subarray(start*16,end*16),16).setUsage(T.DynamicDrawUsage);
    mesh.instanceColor=new T.InstancedBufferAttribute(colors.subarray(start*3,end*3),3);
    mesh.layers.set(crowdLayer);
    mesh.receiveShadow=true;
    return {mesh,stride};
  }
  const overview=residentMesh(distantGeometry,0,population);
  overview.mesh.name='Жители общего плана';
  overview.mesh.frustumCulled=false;
  root.add(overview.mesh,detail);
  detail.visible=false;
  const batches=[...tiles.values()].map(({routes,count})=>{
    const {mesh,stride}=residentMesh(baseGeometry,offset,count);
    offset+=count;
    const bounds=new T.Box3(),point=new T.Vector3();
    const walkers=[];
    for(const {x,z,dx,dz,length,lane,count} of routes){
      for(const fraction of [0,.5,1]){
        const u=x+dx*length*fraction,v=z+dz*length*fraction;
        bounds.expandByPoint(point.set(u,surfaceHeight(u,v),v));
      }
      for(let i=0;i<count;i++){
        const index=walkers.length;
        mesh.setColorAt(index,tint.set(palette[Math.floor(random()*palette.length)]));
        const speed=.93+random()*.72,pause=.85+random()*1.65;
        const travel=length/speed,cycle=2*(travel+pause);
        walkers.push({x,z,dx,dz,length,travel,cycle,pause,
          offset:cycle*(i+.18+random()*.7)/count,
          scale:.95+random()*.24,lane:lane*(.48+.51*random()),phase:random()*Math.PI*2});
      }
    }
    bounds.expandByScalar(5);
    mesh.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
    detail.add(mesh);
    return {mesh,walkers,stride};
  });

  cityLife?.then(library=>{
    if(disposed)return;
    const surface=library?.surface('resident');
    if(!surface)return;
    const bakedGeometry=surface.mesh.geometry.clone();
    const position=bakedGeometry.attributes.position;
    const colors=new Float32Array(position.count*3),bend=new Float32Array(position.count),skin=new Float32Array(position.count);
    // The distant mesh retains the shader's stride and per-person coat tint.
    for(let i=0;i<position.count;i++){
      const y=position.getY(i);
      if(y<.43)bend[i]=Math.sign(position.getX(i));
      if(y>1.25)skin[i]=1;
      colors.fill(bend[i]===0?1:.53,i*3,i*3+3);
    }
    const stride=overview.mesh.geometry.attributes.stride;
    overview.mesh.geometry.dispose();
    const geometry=overview.mesh.geometry=bakedGeometry;
    geometry.setAttribute('stride',stride);
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    geometry.setAttribute('legBend',new T.BufferAttribute(bend,1));
    geometry.setAttribute('headTint',new T.BufferAttribute(skin,1));
    overview.mesh.name='Жители BakeDown';
    invalidate();
  });

  function update(time,frustum){
    for(const {mesh,walkers,stride} of batches){
      if(close&&frustum&&!frustum.intersectsSphere(mesh.boundingSphere))continue;
      for(let i=0;i<walkers.length;i++){
        const {x,z,dx,dz,length,travel,cycle,pause,offset,scale,lane,phase}=walkers[i];
        const elapsed=(time+offset)%cycle;
        const backwards=elapsed>=travel+pause;
        const leg=backwards?elapsed-travel-pause:elapsed;
        const progress=Math.min(1,leg/travel);
        const distance=length*(backwards?1-progress:progress);
        const sideSign=backwards?-1:1;
        let sine=dx*sideSign,cosine=dz*sideSign;
        if(leg>travel){
          const t=(leg-travel)/pause;
          const angle=Math.PI*t*t*(3-2*t);
          const sin=Math.sin(angle),cos=Math.cos(angle);
          [sine,cosine]=[sine*cos+cosine*sin,cosine*cos-sine*sin];
        }
        const edge=Math.min(distance,length-distance);
        const side=lane*sideSign*Math.min(1,edge*.67);
        const px=x+dx*distance-dz*side,pz=z+dz*distance+dx*side;
        const sway=Math.sin(phase+length*progress*8)*Math.min(1,edge*2)*.55;
        const y=surfaceHeight(px,pz)+Math.abs(sway)*.043;
        matrix.set(cosine*scale,0,sine*scale,px,0,scale,0,y,-sine*scale,0,cosine*scale,pz,0,0,0,1);
        mesh.setMatrixAt(i,matrix);
        stride.array[i]=sway;
      }
      if(close){
        mesh.instanceMatrix.needsUpdate=true;
        stride.needsUpdate=true;
      }
    }
    if(!close){
      overview.mesh.instanceMatrix.needsUpdate=true;
      overview.stride.needsUpdate=true;
    }
  }

  update(0);
  return {update,setView(pixelsPerUnit){
    close=pixelsPerUnit>(close?2.45:2.85);
    detail.visible=close;
    overview.mesh.visible=!close;
  },dispose(){
    disposed=true;
    root.removeFromParent();
    for(const {mesh} of batches){
      mesh.dispose();
      mesh.geometry.dispose();
    }
    overview.mesh.dispose();
    overview.mesh.geometry.dispose();
    baseGeometry.dispose();
    distantGeometry.dispose();
    material.dispose();
  }};
}
