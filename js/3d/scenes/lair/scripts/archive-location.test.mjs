import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {mountArchiveLocation} from '../src/navigation/archive-location.js';

test('an overview saved before the update does not restore into the new default walking mode',()=>{
 const view={position:[.25,8.35,9],target:[0,4.7,-1],quaternion:[0,0,0,1],fov:47,walking:false};
 let mode='walk',updates=0;
 const camera=new THREE.PerspectiveCamera(),controls={target:new THREE.Vector3(),update(){updates++;}};
 const window={localStorage:{getItem(){return JSON.stringify({version:1,view});}},location:{href:'https://game.test/lair/'},addEventListener(){}};
 mountArchiveLocation({window,document:{querySelector(){return null;}},camera,controls,
  cameraInput:{setMode(value){mode=value;},isWalking:()=>mode==='walk',canPickZone:()=>true},
  roomWalk:{restoreView(){throw Error('overview cannot restore as a walk');}},zoneTransitions:{stopApproach(){}}});
 assert.equal(mode,'room');assert.deepEqual(camera.position.toArray(),view.position);assert.deepEqual(controls.target.toArray(),view.target);assert.equal(updates,1);
});
