import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three-core.js';
import { createCartoonFilter } from '../src/js/effects/cartoon-filter.js';
import {setInspectionWindowOpacity} from '../src/js/effects/inspection-window.js';

test('SIKISI ink and toon share a composite and keep transparent objects out of normals',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(39,1,.08,100);
  const wall=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
  setInspectionWindowOpacity(wall.material,.42);
  scene.add(wall);
  const snow=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial());
  snow.userData.atmosphere=true;
  scene.add(snow);
  const passes=[];
  const size=new THREE.Vector2(960,720);
  let target=null;
  const renderer={
    info:{render:{calls:0,triangles:0}},shadowMap:{autoUpdate:true},
    extensions:{has:()=>false},
    getPixelRatio:()=>1.5,getDrawingBufferSize:out=>out.copy(size),
    getClearColor:out=>out.set(0),getClearAlpha:()=>0,setClearColor(){},clear(){},
    getRenderTarget:()=>target,setRenderTarget(value){target=value;},
    render(input){
      passes.push({input,target,override:scene.overrideMaterial,wall:wall.visible,snow:snow.visible,
        shadows:this.shadowMap.autoUpdate});
      this.info.render=input===scene?{calls:8,triangles:600}:{calls:1,triangles:2};
    },
  };
  const filter=createCartoonFilter({THREE,renderer,scene,camera,inspectionWindow:wall.material});
  assert.deepEqual(filter.render(),{calls:8,triangles:600});
  assert.equal(passes.length,1);
  filter.setOptions({toon:true,toonStrength:.85,bands:5});
  assert.deepEqual(filter.render(),{calls:9,triangles:602,sceneTriangles:600});
  const material=passes.at(-1).input.children[0].material;
  const uniforms=material.uniforms;
  assert.equal(uniforms.uToon.value,.85);
  assert.equal(uniforms.uBands.value,5);
  assert.equal(uniforms.uInk.value,0);
  assert.match(material.fragmentShader,/float paintedBand\(/);
  assert.match(material.fragmentShader,/float planeGap/);
  assert.match(material.fragmentShader,/max\(color.a,/);
  assert.doesNotMatch(material.fragmentShader,/\bfloat\s+luminance\s*\(|paperNoise|discard/);

  filter.setOptions({outline:true,outlineStrength:.7,outlineWidth:4});
  assert.deepEqual(filter.render(),{calls:25,triangles:1802,sceneTriangles:600});
  const normal=passes.find(pass=>pass.override?.isMeshNormalMaterial);
  assert.equal(normal.wall,false);
  assert.equal(normal.snow,false);
  assert.equal(normal.shadows,false);
  assert.equal(scene.overrideMaterial,null);
  assert.equal(wall.layers.mask,1);
  assert.equal(camera.layers.mask,1);
  assert.equal(target,null);
  assert.equal(uniforms.uWidth.value,6);
  assert.equal(uniforms.uInk.value,.7);

  setInspectionWindowOpacity(wall.material,1);
  size.set(640,400);
  assert.deepEqual(filter.render(),{calls:17,triangles:1202,sceneTriangles:600});
  assert.equal(passes.at(-2).wall,true,'opaque glass participates in the normal buffer immediately');
  assert.equal(passes.at(-2).target.width,640);
  filter.setOptions({toon:false,outline:false});
  assert.equal(uniforms.tNormal.value,null);
  assert.deepEqual(filter.render(),{calls:8,triangles:600});
  filter.dispose();
});
