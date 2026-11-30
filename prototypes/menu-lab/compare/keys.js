import * as T from 'three';
import {createKeyModel,disposeKeyModel} from '../collection/js/key-geometry.js';
import {defaultDesign,KEY_TEMPLATES} from '../collection/js/key-data.js';
import {setKeyHatching} from '../collection/js/key-materials.js';

// The display and fluid mask use the very same collection meshes and camera.
export function createSmokeKeys(){
 const scene=new T.Scene(),camera=new T.OrthographicCamera();camera.position.z=1000;camera.near=.1;camera.far=2000;
 scene.add(new T.HemisphereLight(0xfff8e5,0x514659,2.3));const sun=new T.DirectionalLight(0xffe2b1,3.2);sun.position.set(-300,450,800);scene.add(sun);setKeyHatching(false);
 const layouts=[{index:0,dx:-165,dy:0,angle:1.35,length:142},{index:2,dx:165,dy:0,angle:1.82,length:155},{index:6,dx:-12,dy:-145,angle:.14,length:150},{index:8,dx:22,dy:145,angle:-.18,length:145}];
 const entries=layouts.map(spec=>{const key=createKeyModel(defaultDesign(spec.index),{materialCache:new Map()});const bounds=new T.Box3().setFromObject(key),center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());key.position.sub(center);const pivot=new T.Group();pivot.add(key);pivot.rotation.z=spec.angle;scene.add(pivot);return {spec,key,pivot,height:Math.max(size.x,size.y),name:KEY_TEMPLATES[spec.index].name};});
 function resize(){const w=innerWidth,h=innerHeight,f=Math.min(1,w/900);camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2;camera.updateProjectionMatrix();for(const {spec,pivot,height} of entries){pivot.position.set(-w*.2+spec.dx*f,h*.07-spec.dy*f,0);pivot.scale.setScalar(spec.length*f/height);}scene.updateMatrixWorld(true);}
 resize();return {scene,camera,names:entries.map(e=>e.name),resize,dispose(){entries.forEach(e=>disposeKeyModel(e.key));scene.clear();}};
}
