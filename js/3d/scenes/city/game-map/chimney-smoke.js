import {atmosphereLayer} from './atmosphere.js';
import {mapCoverageShader} from './horizon.js';
import {seeded} from './plan.js';
import {acquireHouseAtmosphereResources,BUILDING_SMOKE_RATE,BUILDING_SMOKE_RISE,buildingSmokeFade}
  from '../modules/house-builder/core/house-atmosphere.js';

// The map uses the path editor's painted puff textures. Instancing projects
// them in world units and keeps exhaust trails independent of their vessels.
const puffsPerSource=17;

export function createChimneySmoke(T,scene,sources){
  const random=seeded(84067);
  const paint=acquireHouseAtmosphereResources(T);
  const geometry=new T.PlaneGeometry(1,1);
  const style=new T.InstancedBufferAttribute(new Float32Array(sources.length*puffsPerSource*2),2);
  style.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('smokeStyle',style);
  const material=new T.ShaderMaterial({
    fog:true,transparent:true,depthWrite:false,
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),puffMap:{value:paint.smokeMaps[1]}},
    vertexShader:`
      attribute vec2 smokeStyle;
      varying vec2 patchUV;
      varying float opacity;
      ${mapCoverageShader}
      #include <fog_pars_vertex>
      void main(){
        vec4 world=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        vec4 mvPosition=viewMatrix*world;
        mvPosition.xy+=position.xy*smokeStyle.y;
        gl_Position=projectionMatrix*mvPosition;
        patchUV=uv;
        opacity=smokeStyle.x*cityMapCoverage(world.xz);
        #include <fog_vertex>
      }`,
    fragmentShader:`
      uniform sampler2D puffMap;
      varying vec2 patchUV;
      varying float opacity;
      #include <fog_pars_fragment>
      void main(){
        vec4 pigment=texture2D(puffMap,patchUV);
        float alpha=pigment.a*opacity;
        if(alpha<.005)discard;
        gl_FragColor=vec4(pigment.rgb*vec3(.033,.030,.030),alpha);
        #include <fog_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new T.InstancedMesh(geometry,material,style.count);
  mesh.name='Чёрный дым из труб';
  mesh.frustumCulled=false;
  mesh.layers.set(atmosphereLayer);
  mesh.renderOrder=2;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count=0;
  scene.add(mesh);
  const plumes=sources.map(source=>{
    const lifespan=(source.moving?.42:1)/BUILDING_SMOKE_RATE;
    return {source,lifespan,interval:lifespan/puffsPerSource,puffs:[],next:0};
  });
  const pose=new T.Matrix4();
  let enabled=true,density=.76,drift=.72;
  function spawn({source,puffs},time){
    puffs.push({time,origin:source.position.clone(),seed:random()*Math.PI*2,size:.87+random()*.26});
  }
  function update(time){
    if(!enabled)return;
    let index=0;
    for(const plume of plumes){
      const {source,puffs,lifespan,interval}=plume;
      while(puffs.length&&time-puffs[0].time>=lifespan)puffs.shift();
      if(source.active&&time>=plume.next){
        if(!puffs.length&&!source.moving){
          for(let i=puffsPerSource-1;i>0;i--)spawn(plume,time-i*interval);
        }
        if(puffs.length===puffsPerSource)puffs.shift();
        spawn(plume,time);
        plume.next=time+interval;
      }
      for(const puff of puffs){
        const age=time-puff.time,t=age/lifespan,{x,y,z}=puff.origin;
        const scale=source.size*3.4;
        const travel=drift*t*t*6.6;
        const wobble=Math.sin(puff.seed+t*6)*t*.8;
        const size=(.70+t*3.25)*puff.size*scale;
        pose.makeTranslation(x+(travel+wobble)*scale,y+(t*BUILDING_SMOKE_RISE+.11)*scale,
          z+(travel*.36+Math.cos(puff.seed+t*5)*t*.7)*scale);
        mesh.setMatrixAt(index,pose);
        const opacity=Math.min(1,Math.min(1,.78+age)*buildingSmokeFade(t)*density*1.26);
        style.setXY(index++,opacity,size);
      }
    }
    mesh.count=index;
    mesh.instanceMatrix.needsUpdate=true;
    style.needsUpdate=true;
  }
  return {
    configure(settings){
      enabled=settings.smokeEnabled&&settings.smokeDensity>0;
      density=settings.smokeDensity/100;
      drift=settings.smokeWind/100;
      material.uniforms.puffMap.value=paint.smokeMaps[settings.smokeOutline?1:0];
      mesh.visible=enabled;
      if(!enabled){
        mesh.count=0;
        for(const plume of plumes){plume.puffs.length=0;plume.next=0;}
      }
    },
    update,
    dispose(){mesh.removeFromParent();mesh.dispose();geometry.dispose();material.dispose();paint.release();},
  };
}
