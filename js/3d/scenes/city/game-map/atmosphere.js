import {bankZAt,northBank,freightCanal,toWorld,WATER_LEVEL} from './plan.js';
import {createCityBirdFlocks} from './bird-flocks.js';

export const atmosphereLayer=1;
export function createCityAtmosphere(T,scene,cityLife){
  const drift={value:0},night={value:0},visibility={value:1};
  const geometry=new T.PlaneGeometry(1,1);
  geometry.rotateX(-Math.PI/2);
  const material=new T.ShaderMaterial({
    uniforms:{drift,night,visibility},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float drift;
      varying vec2 cloudUv;
      varying vec3 cloudWorld;
      void main(){
        cloudUv=uv;
        vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
        world.x+=sin(drift*.065+world.z*.009)*7.+sin(drift*.032)*10.;
        world.z+=sin(drift*.072+world.x*.011)*1.4;
        cloudWorld=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      uniform float drift;
      uniform float night;
      uniform float visibility;
      varying vec2 cloudUv;
      varying vec3 cloudWorld;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
          mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=cloudWorld.xz*vec2(.031,.08)+vec2(-.022,.008)*drift;
        float textureShape=noise(p)*.65+noise(p*2.27+4.)*.35;
        float edge=1.-smoothstep(.14,1.,length((cloudUv-.5)*2.));
        float alpha=edge*smoothstep(.12,.85,textureShape)*mix(.32,.17,night)*visibility;
        gl_FragColor=vec4(mix(vec3(.62,.70,.73),vec3(.13,.19,.29),night),alpha);
        #include <colorspace_fragment>
      }`,
  });
  const bank=northBank.map(toWorld);
  const wisps=[[-362,151,11],[-39,182,13],[467,153,11]].map(([x,length,depth])=>{
    const rise=bankZAt(bank,x+length/2)-bankZAt(bank,x-length/2);
    return {x,z:bankZAt(bank,x)+depth*.75,length,depth,yaw:-Math.atan2(rise,length)};
  });
  const [mouthX,mouthZ]=toWorld(freightCanal.at(-1));
  wisps.push({x:mouthX+9,z:mouthZ+2,length:104,depth:15,yaw:-.19});
  const haze=new T.InstancedMesh(geometry,material,wisps.length),dummy=new T.Object3D();
  haze.name='Дымка над рекой';
  haze.layers.set(atmosphereLayer);
  wisps.forEach(({x,z,length,depth,yaw},index)=>{
    dummy.position.set(x,WATER_LEVEL+1.6+index*.35,z);
    dummy.rotation.y=yaw;
    dummy.scale.set(length,1,depth);
    dummy.updateMatrix();
    haze.setMatrixAt(index,dummy.matrix);
  });
  haze.computeBoundingSphere();
  haze.boundingSphere.radius+=19;
  scene.add(haze);

  const flock=createCityBirdFlocks(T,scene,atmosphereLayer,cityLife);

  return {
    setView:flock.setView,
    setVisibility(value){visibility.value=value;haze.visible=value>0;},
    update(elapsed,dt,frustum){
      drift.value=elapsed;
      flock.update(elapsed,dt,frustum);
    },
    setNight(value){night.value=Number(value);flock.setVisible(!value);},
    dispose(){
      flock.dispose();
      scene.remove(haze);
      haze.dispose();geometry.dispose();material.dispose();
    },
  };
}
