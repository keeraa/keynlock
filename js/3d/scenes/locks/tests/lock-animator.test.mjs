import {PICK_REACH_X,PICK_TIP_Y,PICK_TIP_RADIUS,PICK_TRAVEL_Y,PICK_APPROACH_DISTANCE,pickPitchAt,pickContactHeight} from '../src/js/geometry/pick-travel.js';
import test from 'node:test';
import { createRotaryPuzzles } from '../src/js/gameplay/rotary-puzzle.js';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three-core.js';
import { createLockState } from '../src/js/state/lock-state.js';
import { createFreePickingController } from '../src/js/gameplay/free-picking.js';
import { createLockAnimator, EXPLODE_DISTANCE_MULTIPLIER } from '../src/js/runtime/lock-animator.js';
import { createLockSimulation } from '../src/js/runtime/lock-simulation.js';
import { createPinMotion, createDiscMotion, createCodeMotion } from '../src/js/runtime/motions.js';
import { createMechanismHandle, createMechanismRegistry } from '../src/js/mechanisms/registry.js';

function fixture({ oilStats = null, wrenchStats = null, renderSceneStats = null } = {}) {
  const group = () => new THREE.Group();
  const metal = () => new THREE.MeshStandardMaterial({ color: 0xbaa078 });
  const cylinder = () => new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .2), metal());
  const pinStacks = Array.from({ length: 6 }, (_, i) => ({
    i, lift: 0, restBottom: -.55, keyLength: .18, driverLength: .14,
    requiredLift: .19, pin: cylinder(), driver: cylinder(), spring: group(),
  }));
  let pinXs = [-.9, -.5, -.1, .3];
  let puzzle = null;
  let now = 0;
  const state = createLockState(pinXs,1);
  state.rotary = createRotaryPuzzles(() => .42);
  state.rotary.reset('disc');
  state.rotary.reset('code');
  state.pinSet = Array(6).fill(false);
  state.pinLifts = Array(6).fill(0);
  const counters = { frames: 0, telemetry: 0, physics: 0, oil: 0, atmosphere: 0, preview: 0,
    checks: 0, puzzleFrames: 0, released: 0, links: 0, rigidPose: 0 };
  const telemetry = [];
  const display = new Map();
  const $ = id => {
    if (!display.has(id)) display.set(id, { textContent: '' });
    return display.get(id);
  };
  const shackleBody = { released: false, shaking: 0 };
  const shacklePivot = group();
  const lockCam = group();
  const camEccentric = group();
  lockCam.add(camEccentric);
  const pinGroup = group();
  const pinGearDrive = group(), pinGearOutput = group();
  pinGearOutput.position.set(.73, -.42, 0);
  const symbolBeam = group(), symbolGrooves = Array.from({ length: 6 }, group);
  const pinKey = { rig: group() }, discKey = { rig: group() };
  const pinPlug = group(), pickRig = group(), handleRig = group();
  const tensionRig = group(), driveShaft = group();
  const detainerDiscs = Array.from({ length: 6 }, group);
  const codeDiscs = Array.from({ length: 3 }, group);
  const gearA = group(), gearB = group(), drive = group(), dialRig = group();
  const explodePart = group();
  const parts = [{ obj: explodePart, base: explodePart.position.clone(),
    dir: new THREE.Vector3(1, 0, 0), distance: .5 }];
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const renderer = {
    info: { render: { triangles: 123 }, memory: { geometries: 1 } },
    render() { counters.frames++; },
  };
  const setDynamicBase = (obj, x, y, z) => {
    if (!obj.userData.dynamicBase) obj.userData.dynamicBase = new THREE.Vector3();
    obj.userData.dynamicBase.set(x, y, z);
  };
  const sidebar=group(), fence=group(), pinSlider=group();
  const pinGearConnectingRod=group(), pinCamConnectingRod=group();
  const moveArticulatedRod=()=>{counters.links++;};
  const moveTelescopicRod=()=>{counters.links++;};
  const freePicking=createFreePickingController({state,getPinXs:()=>pinXs,getPinPuzzle:()=>puzzle,
    status(){},updateButtons(){}});
  let liftCompletions=0;
  function completePickLift(){
    if(freePicking.completePickLift())liftCompletions++;
  }
  const registry=createMechanismRegistry({
    pin:createMechanismHandle({name:'pin',group:group(),model:{},
      update:createPinMotion({THREE,state,pinPlug,pinKey,pickRig,handleRig,
        tensionRig,setDynamicBase,coreCenterY:-.43,coreCenterZ:-.05,
        symbolBeam,symbolGrooves,pinStacks,keySurfaceAt:()=>-.03,
        puzzlePinLift:st=>puzzle?.lifts?.[st.i]??.11,pinStackRise:0,beginQueuedPick:freePicking.beginQueuedPick,completePickLift,pinGearDrive,pinGearOutput,
        pinDriveTeeth:12,pinOutputTeeth:20,pinEccentricRadius:.1,pinSlider,
        moveArticulatedRod,pinGearConnectingRod,camEccentric,pinGroup,
        moveTelescopicRod,pinCamConnectingRod})}),
    disc:createMechanismHandle({name:'disc',group:group(),model:{},
      update:createDiscMotion({state,discKey,detainerDiscs,sidebar,setDynamicBase,coreCenterY:-.43,coreCenterZ:-.05})}),
    code:createMechanismHandle({name:'code',group:group(),model:{},
      update:createCodeMotion({state,codeDiscs,drive,dialRig,fence,gearA,gearB,
        teethA:12,teethB:20,setDynamicBase})}),
  });
  registry.activate('pin');
  const model = {
    THREE, state,
    tickPinPuzzle() { counters.puzzleFrames++; },
    pinsAtShear: () => true,
    mechanismRegistry:registry,driveShaft,
    getPinXs: () => pinXs, getPinPuzzle: () => puzzle,
    lockCam,
    updateLockingBalls() {},
    shackleBody, shacklePivot,
    releaseShackle() { counters.released++; shackleBody.released = true; },
    stepShacklePhysics() { counters.physics++; },
    applyRigidShackleTransform() { counters.rigidPose++; },
    parts,
  };
  const { animate } = createLockAnimator({
    ...model, performance: { now: () => (now += 16.67) },
    tickOil() { counters.oil++; },
    tickAtmosphere() { counters.atmosphere++; },
    plugSideReveal: { value: 0 },
    controls: { getAzimuthalAngle: () => .9, update() {} },
    mat: { glass: { opacity: 1 } }, $,
    updateButtons() { counters.checks++; },
    renderPinPuzzleUI() {},
    renderer, scene, camera,
    performanceMonitor: { record(now,stats) { counters.telemetry++; telemetry.push(stats); } },
    renderOilToolPreview() { counters.preview++; return oilStats; },
    renderWrenchPickerPreview() { return wrenchStats; },
    renderScene: renderSceneStats ? () => renderSceneStats : undefined,
    status() {},
  });
  return {
    animate, model, state, pinStacks, pinPlug, pinKey, pickRig, pinGearDrive, pinGearOutput,
    symbolBeam, symbolGrooves, detainerDiscs, codeDiscs, gearA, gearB,
    shackleBody, shacklePivot, explodePart, $, counters, telemetry,
    liftCompletions:()=>liftCompletions,attemptPick:freePicking.attemptPick,
    setXs: xs => { pinXs = xs; },
    setPuzzle: game => { puzzle = game; },
    setTension: index => { state.selectedTension = index; },
    activate: mode => registry.activate(mode),
  };
}

test('animator moves key pins and springs, gearing and scene on each frame', () => {
  const f = fixture();
  f.state.picking = false;
  f.state.insertTarget = 1;
  f.state.explodeTarget = 1;
  for (let i = 0; i < 15; i++) f.animate();
  assert.ok(f.state.insertP > 0);
  assert.ok(f.state.explodeP > 0);
  assert.ok(Number.isFinite(f.pinStacks[0].pin.position.y));
  assert.ok(f.pinStacks[0].spring.scale.y > 0);
  assert.ok(f.pinGearDrive.rotation.z > 0);
  assert.ok(Number.isFinite(f.pinGearOutput.rotation.z));
  assert.ok(f.explodePart.position.x > 0);
  assert.equal(f.counters.frames, 15);
  assert.equal(f.counters.telemetry, 15);
  assert.equal(f.counters.physics, 15);
  assert.equal(f.counters.rigidPose, 15);
  assert.equal(f.counters.oil, 15);
  assert.equal(f.counters.atmosphere, 15);
  assert.equal(f.counters.preview, 15);
  assert.equal(f.counters.puzzleFrames, 15);
  assert.ok(f.counters.links >= 30);
});

test('another scene can advance the mechanism with its own clock and no UI or renderer', () => {
  const f=fixture(),step=createLockSimulation(f.model);
  f.state.insertTarget=1;
  step(3000,0);
  assert.equal(f.state.insertP,0);
  step(3020,.02);
  assert.ok(f.state.insertP>0);
  assert.equal(f.counters.physics,2);
  assert.equal(f.counters.frames,0);
  assert.equal(f.counters.telemetry,0);
});

test('animator reports draw calls from scene, oil can and tension-wrench previews', () => {
  const f = fixture({renderSceneStats:{calls:12,triangles:1000,sceneTriangles:600},
    oilStats:{calls:4,triangles:33},wrenchStats:{calls:5,triangles:55}});
  for(let i=0;i<36;i++)f.animate();
  assert.equal(f.telemetry.at(-1).calls,21);
  assert.equal(f.telemetry.at(-1).triangles,1088);
  assert.equal(f.$('polygonCount').textContent,'600',
    'on-screen polygon count still refers to the actual lock');
});

test('pinflight displays the catch height on the same frame that opens the window',()=>{
  const f=fixture();
  f.setPuzzle({type:'pinflight',selected:0,fixed:[false,false,false,false],
    phases:[{phase:'apex'},{phase:'idle'},{phase:'idle'},{phase:'idle'}]});
  f.animate();
  assert.equal(f.pinStacks[0].lift,.11);
  assert.equal(f.pinStacks[0].pin.material.emissive.getHex(),0x478237);
});

test('the first pin responds in the same frame that the pick finishes entering',()=>{
  for(const puzzle of [null,{type:'classic',selected:0,lifts:[.13,.11,.17,.09]}]){
    const f=fixture(),{state,pinStacks}=f,first=pinStacks[0];
    f.setPuzzle(puzzle);
    first.restBottom=-.63;
    for(let i=0;i<50;i++)f.animate();
    state.insertTarget=1;
    let frames=0;
    do{
      f.animate();
      frames++;
      if(state.insertP<1)
        assert.ok(Math.abs(first.pin.position.y-first.keyLength*.5-first.restBottom-first.lift)<1e-8);
    }while(state.insertP<1&&frames<30);
    assert.equal(state.insertP,1,'insertion ends in under half a second at 60 FPS');
    assert.ok(Math.abs(first.pin.position.y-first.keyLength*.5-first.restBottom-first.lift-.008)<1e-6);
    assert.equal(state.pinSetCount,0);
  }
});

test('classic pick meets each pin at its animated height without dipping between them',()=>{
  const f=fixture(),{state,pickRig,pinStacks}=f;
  const puzzle={type:'classic',selected:0,lifts:[.23,.15,.25,.18]};
  f.setPuzzle(puzzle);
  state.picking=true;state.insertP=state.insertTarget=1;
  const tip=()=>new THREE.Vector3(PICK_REACH_X,PICK_TIP_Y,0)
    .applyEuler(pickRig.rotation).add(pickRig.userData.dynamicBase);
  const noseY=point=>.088-Math.sqrt(.088**2-(point.z+.05)**2);
  function assertContact(index){
    const point=tip(),pin=pinStacks[index];
    assert.ok(Math.abs(point.x-state.pickTargetX)<1e-8,JSON.stringify({point,target:state.pickTargetX,actual:state.pickX}));
    assert.ok(Math.abs(point.y+PICK_TIP_RADIUS-(pin.pin.position.y-pin.keyLength*.5)-noseY(point))<1e-8);
  }
  for(let i=0;i<80;i++)f.animate();
  assertContact(0);
  for (const [index,target] of [[1,-.5],[2,-.1],[1,-.5]]) {
    const start=tip().y;
    state.pickTargetX=target;puzzle.selected=index;
    const heights=[];
    for(let i=0;i<42&&state.pickX!==target;i++){
      f.animate();
      heights.push(tip().y);
    }
    assert.equal(state.pickX,target);
    const pin=pinStacks[index];
    const end=pin.restBottom+pin.lift+noseY(tip())-PICK_TIP_RADIUS;
    for (const height of heights)
      assert.ok(height>=Math.min(start,end)-1e-6&&height<=Math.max(start,end)+.0081);
    assertContact(index);
    assert.ok(Math.abs(tip().y-end-.008)<1e-6,'the puzzle pin responds on the arrival frame');
  }
  puzzle.lifts[1]+=.04;
  f.animate();
  assertContact(1);
});

test('the rigid pick leaves contact while sliding and reaches the next pin on arrival',()=>{
  const f=fixture(),{state,pickRig}=f;
  const lift=()=>pickRig.rotation.z-pickPitchAt(state.pickX,PICK_TRAVEL_Y);
  f.pinStacks[0].restBottom=-.63;
  f.pinStacks[2].restBottom=-.63;
  state.picking=true;state.insertP=state.insertTarget=1;
  for(let i=0;i<30;i++)f.animate();
  assert.ok(lift()>.01);
  for(const target of [-.1,-.9]){
    const from=state.pickX;
    const fromLift=lift();
    state.pickTargetX=target;
    f.animate();
    assert.ok(Math.abs(state.pickX-from)>0);
    assert.ok(lift()>0&&lift()<fromLift);
    let raisedWhileMoving=false;
    for(let i=0;i<38&&state.pickX!==target;i++){
      f.animate();
      const distance=Math.abs(state.pickX-target);
      if(Math.abs(state.pickX-from)>=PICK_APPROACH_DISTANCE&&distance>=PICK_APPROACH_DISTANCE)
        assert.equal(lift(),0);
      if(distance>0&&distance<PICK_APPROACH_DISTANCE&&lift()>.001)raisedWhileMoving=true;
    }
    assert.ok(raisedWhileMoving);
    assert.equal(state.pickX,target);
    const arrivalPitch=pickRig.rotation.z;
    assert.ok(lift()>.01);
    assert.ok(Math.abs(pickContactHeight(target,arrivalPitch)-.43-(-.63))<.001);
    f.animate();
    assert.equal(pickRig.rotation.z,arrivalPitch);
    assert.ok(f.pinStacks.every(pin=>pin.lift===0));
  }
  state.pickTargetX=-.1;
  f.animate();
  const turningPoint=state.pickX;
  state.pickTargetX=-.9;
  f.animate();
  assert.ok(state.pickX<turningPoint,'reversing direction starts on the next frame');
});

test('active pin lighting crossfades on selection and fades out on withdrawal',()=>{
  const f=fixture(),{state,pinStacks}=f;
  const glow=index=>pinStacks[index].pin.material.emissive.r;
  state.insertP=state.insertTarget=1;
  f.animate();
  const firstFrame=glow(0);
  for(let i=0;i<60;i++)f.animate();
  const selected=glow(0);
  assert.ok(firstFrame>0&&firstFrame<selected&&selected>.095&&selected<.12);
  assert.equal(glow(1),0);
  state.pickTargetX=-.5;
  f.animate();
  assert.ok(glow(0)>0&&glow(0)<selected);
  assert.ok(glow(1)>0&&glow(1)<selected);
  assert.equal(pinStacks[1].driver.material.emissive.r,glow(1));
  for(let i=0;i<80;i++)f.animate();
  assert.equal(glow(0),0);
  state.insertTarget=0;
  f.animate();
  assert.ok(glow(1)>0&&glow(1)<selected);
  for(let i=0;i<80;i++)f.animate();
  assert.equal(glow(1),0);
});

test('touching a pin briefly moves the rendered pair and spring without changing its lift',()=>{
  const f=fixture(),{state,pinStacks,pickRig}=f;
  state.insertP=state.insertTarget=1;
  const pin=pinStacks[0];
  pin.restBottom=-.63;
  for(let i=0;i<24;i++)f.animate();
  const rest=pin.pin.position.y;
  const tipRest=pickRig.userData.dynamicBase.y;
  const springRest=pin.spring.scale.y;
  state.pickTargetX=-.5;
  for(let i=0;i<24;i++)f.animate();
  state.pickTargetX=-.9;
  for(let i=0;i<40&&state.pickX!==state.pickTargetX;i++){
    f.animate();
    if(state.pickX!==state.pickTargetX)assert.equal(pin.pin.position.y,rest);
  }
  assert.equal(state.pickX,state.pickTargetX);
  const movement=pin.pin.position.y-rest;
  assert.ok(Math.abs(movement-.008)<1e-6,'contact produces the full weak pulse on the arrival frame');
  f.animate();
  assert.ok(pin.pin.position.y-rest<movement,'the next frame already settles');
  assert.ok(Math.abs(pickRig.userData.dynamicBase.y-tipRest-(pin.pin.position.y-rest))<.0015);
  assert.ok(Math.abs(springRest-pin.spring.scale.y-(pin.pin.position.y-rest))<1e-6);
  assert.equal(pin.lift,0);
  assert.equal(state.pinSetCount,0);
  for(let i=0;i<25;i++)f.animate();
  assert.equal(pin.pin.position.y,rest);
  assert.equal(pin.spring.scale.y,springRest);
});

test('a loose pin stays on its seat until the player attempts a lift',()=>{
  const f=fixture(),{state,pickRig}=f;
  state.insertP=state.insertTarget=1;
  const first=f.pinStacks[0];
  first.restBottom=-.63;
  const firstX=state.pickX;
  for(let i=0;i<20;i++){
    f.animate();
    assert.equal(first.lift,0);
  }
  assert.ok(Math.abs(pickContactHeight(firstX,pickRig.rotation.z)-.43-first.restBottom)<.001);
  // A rejected W/↑ attempt pushes the pin up briefly, then it settles.
  state.pinWobbleIndex=0;state.pinWobble=1;
  let fullLift=0;
  for(let i=0;i<12;i++){
    f.animate();
    fullLift=Math.max(fullLift,first.lift);
  }
  assert.ok(fullLift>.01);
  for(let i=0;i<60;i++)f.animate();
  assert.ok(first.lift<.001);
  state.pinSet[0]=true;state.pinSetCount=1;
  for(let i=0;i<70;i++)f.animate();
  assert.ok(Math.abs(first.lift-first.requiredLift)<.002);
});

test('an early lift command waits for arrival before an incorrect pin reacts',()=>{
  const f=fixture(),{state,pinStacks}=f;
  pinStacks[1].restBottom=-.63;
  state.insertP=state.insertTarget=1;
  state.pinSequence=[2,1,0,3];
  state.pickTargetX=-.5;
  assert.equal(f.attemptPick(),true);
  assert.equal(state.queuedPinLift,1);
  for(let i=0;i<38&&state.pickX!==state.pickTargetX;i++){
    f.animate();
    assert.equal(state.pinWobble,0);
    assert.equal(pinStacks[1].lift,0);
  }
  assert.equal(state.pickX,state.pickTargetX);
  f.animate();
  assert.equal(state.queuedPinLift,null);
  assert.equal(state.pinWobble,1);
  assert.ok(pinStacks[1].lift>.001);
  assert.equal(state.pinSetCount,0);
});

test('the tip supports the pin on every lift frame through fixation',()=>{
  const f=fixture(),{state,pickRig}=f;
  const pin=f.pinStacks[0];
  pin.restBottom=-.63;pin.requiredLift=.09;
  state.insertP=state.insertTarget=1;
  for(let i=0;i<30;i++)f.animate();
  state.pinLiftAttempt=0;
  let movingFrames=0;
  for(let i=0;i<60&&!state.pinSet[0];i++){
    f.animate();
    const supportedHeight=pickContactHeight(state.pickX,pickRig.rotation.z)-.43;
    assert.ok(Math.abs(pin.restBottom+pin.lift-supportedHeight)<.001);
    if(pin.lift>.001)movingFrames++;
  }
  assert.ok(movingFrames>2);
  assert.equal(state.pinSet[0],true);
  assert.equal(f.liftCompletions(),1);
  assert.ok(Math.abs(pin.lift-pin.requiredLift)<1e-6);
  const fixedPitch=pickRig.rotation.z;
  for(let i=0;i<100;i++){
    f.animate();
    assert.ok(Math.abs(pin.lift-pin.requiredLift)<1e-6);
  }
  assert.equal(pickRig.rotation.z,fixedPitch);
  assert.equal(f.liftCompletions(),1);

  const fixedX=state.pickX;
  state.pickTargetX=-.5;
  f.animate();
  assert.ok(state.pickX>fixedX&&pickRig.rotation.z<fixedPitch);
  for(let i=0;i<38&&state.pickX!==state.pickTargetX;i++)f.animate();
  assert.equal(state.pickX,-.5);
  state.pickTargetX=fixedX;
  for(let i=0;i<38&&state.pickX!==fixedX;i++)f.animate();
  assert.equal(state.pickX,fixedX);
  assert.equal(pickRig.rotation.z,fixedPitch);
  assert.ok(Math.abs(pin.lift-pin.requiredLift)<1e-6);
  assert.equal(f.liftCompletions(),1);
});

test('200% disassembly spreads parts farther and still restores their exact seats', () => {
  const f = fixture();
  f.state.explodeTarget = 1;
  for (let i = 0; i < 140; i++) f.animate();
  assert.ok(f.state.explodeP > .99);
  assert.ok(EXPLODE_DISTANCE_MULTIPLIER > 2.1);
  assert.ok(f.explodePart.position.x > 1.4, '200% separates a half-unit part by over 1.4 units');
  f.state.explodeTarget = 0;
  for (let i = 0; i < 140; i++) f.animate();
  assert.ok(f.explodePart.position.x < .01, 'all parts return cleanly to assembly coordinates');
});

test('animator sees changing pin counts and puzzles without recreating the frame callback', () => {
  const f = fixture();
  f.setXs([-.9, -.5, -.1, .3, .7]);
  f.setPuzzle({ type: 'symbolpins', fixed: Array(5).fill(false) });
  f.animate();
  assert.equal(f.symbolBeam.visible, true);
  assert.equal(f.symbolGrooves.filter(g => g.visible).length, 5);
  assert.ok(Number.isFinite(f.pinStacks[4].pin.position.y));
  f.setPuzzle(null);
  f.animate();
  assert.equal(f.symbolBeam.visible, false);
});

test('disc and code rotation share animator and unlock releases a whole shackle', () => {
  const f = fixture();
  f.state.mode = 'disc';
  f.activate('disc');
  f.state.insertTarget = 1;
  for (let i = 0; i < 10; i++) f.animate();
  assert.notEqual(f.detainerDiscs[0].rotation.x, 0);
  f.state.mode = 'code';
  f.activate('code');
  f.state.rotary.adjust('code', 1);
  for (let i = 0; i < 10; i++) f.animate();
  assert.notEqual(f.codeDiscs[0].rotation.x, 0);
  assert.notEqual(f.gearA.rotation.z, 0);
  assert.notEqual(f.gearB.rotation.z, 0);
  f.state.unlockTarget = 1;
  f.state.turnTarget = 1;
  for (let i = 0; i < 190; i++) f.animate();
  assert.equal(f.counters.released, 1);
  assert.equal(f.shackleBody.released, true);
  assert.equal(f.$('polygonCount').textContent, '123');
  assert.ok(Number(f.$('fpsCount').textContent) > 0);
});

test('a fully disengaged shackle releases promptly and a locked shackle shakes slowly', () => {
  const quick = fixture();
  quick.state.turnTarget = 1;
  quick.state.unlockTarget = 1;
  for (let i = 0; i < 37; i++) quick.animate();
  assert.equal(quick.counters.released, 1, 'steel U-bar detaches within about six tenths of a second');

  const locked = fixture();
  locked.shackleBody.shaking = 1;
  const offsets = [];
  for (let i = 0; i < 3; i++) {
    locked.animate();
    offsets.push(locked.shacklePivot.userData.dynamicBase.x-1.52);
  }
  assert.ok(offsets[0] > 0 && offsets[1] > offsets[0] && offsets[2] > offsets[1],
    'locked-bar shake swings gradually rather than rapidly reversing every frame');
});
