import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three-core.js';
import {KEY_BOTTOM_Y,cutLayout} from '../public/js/logic.js';
import {fileStoppedAtContour,fileTouchesContour,FILE_BODY_SCALE,FILE_CONTACT_CLEARANCE,
  FILE_CONTACT_DEPTH_FRONT,FILE_CONTACT_DEPTH_BACK} from '../public/js/filing-effects.js';
import {createScenePicking} from '../public/js/scene-picking.js';

test('the enlarged file follows the pointer above the smooth edge without filing through the key',()=>{
  assert.ok(Math.abs(FILE_BODY_SCALE-.7*1.5)<1e-12);
  for(const edge of [.17,.02,-.2]){
    for(const distance of [.3,.8,2,6]){
      const requested=KEY_BOTTOM_Y-distance;
      assert.equal(fileStoppedAtContour(requested,edge),requested);
      assert.equal(fileTouchesContour(requested,edge),false);
    }
    const near=KEY_BOTTOM_Y-.01;
    assert.equal(fileStoppedAtContour(near,edge),KEY_BOTTOM_Y-FILE_CONTACT_CLEARANCE);
    assert.equal(fileTouchesContour(near,edge),false);
    assert.equal(fileStoppedAtContour(edge,edge),edge+FILE_CONTACT_CLEARANCE);
    assert.equal(fileTouchesContour(edge,edge),true);
  }
});

test('tool-plane projection keeps the steel centre under the cursor on both sides and orientations',()=>{
  for(const vertical of [.5,-.5])for(const cameraSide of [-1,1]){
    const camera=new THREE.PerspectiveCamera(40,640/480,.04,100);
    camera.position.set(.7,.3,cameraSide*5);camera.lookAt(0,0,0);camera.updateMatrixWorld();
    const blankRoot=new THREE.Group();blankRoot.position.set(.2,.4,-.3);
    blankRoot.scale.set(.5,vertical,.5);
    const picker=createScenePicking({THREE,camera,blankRoot,keyRoot:new THREE.Group(),
      assemblyRoot:new THREE.Group(),hitObjects:[],getLayout:()=>cutLayout(4),
      getCuts:()=>[0,0,0,0],canvas:{getBoundingClientRect:()=>({left:0,top:0,width:640,height:480})}});
    for(const [x,y] of [[100,30],[320,240],[540,440]]){
      const projection=picker.keyPointer(x,y,
        {front:FILE_CONTACT_DEPTH_FRONT,back:FILE_CONTACT_DEPTH_BACK});
      assert.ok(projection);
      assert.ok(Math.abs(projection.point.z-
        (projection.back?FILE_CONTACT_DEPTH_BACK:FILE_CONTACT_DEPTH_FRONT))<1e-12);
      const screen=blankRoot.localToWorld(projection.point.clone()).project(camera);
      assert.ok(Math.abs((screen.x+1)*320-x)<1e-8);
      assert.ok(Math.abs((1-screen.y)*240-y)<1e-8);
    }
  }
});
