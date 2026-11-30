/** Mode-specific motion stays with its mechanism, outside the common render loop. */
import { TENSION_TOOL_CLEARANCE } from '../mechanisms/pin-tools.js';
import {PICK_TRAVEL_Y,PICK_APPROACH_DISTANCE,pickPitchAt,pickContactPitch,pickContactHeight,pickShaftLimit,setPickPose} from '../geometry/pick-travel.js';
import { createPuzzlePickMotion } from './puzzle-pick-motion.js';
export { createPlateMotion } from './plate-motion.js';

const PIN_TOUCH_DURATION = .11;
const PIN_TOUCH_TRAVEL = .008;
const ACTIVE_PIN_GLOW = .34;

export function createPinMotion({
  THREE, state, pinPlug, pinKey, pickRig, tensionRig,
  setDynamicBase, coreCenterY, coreCenterZ, symbolBeam, symbolGrooves,
  pinStacks, keySurfaceAt, puzzlePinLift, pinStackRise, beginQueuedPick = () => {}, completePickLift, setPinStackProfile = () => {},
  pinGearDrive, pinGearOutput, pinDriveTeeth, pinOutputTeeth,
  pinEccentricRadius, pinSlider, moveArticulatedRod, pinGearConnectingRod,
  camEccentric, pinGroup, moveTelescopicRod, pinCamConnectingRod,
}) {
  const crankPoint = new THREE.Vector3(), sliderPoint = new THREE.Vector3();
  const linkStart = new THREE.Vector3(), linkEnd = new THREE.Vector3();
  const linkDirection = new THREE.Vector3();
  const camPoint = new THREE.Vector3();
  const pickPose={x:0,y:0};
  const puzzlePick = createPuzzlePickMotion({ THREE, pickRig, setDynamicBase, coreCenterY, coreCenterZ });
  const activePinGlow=new THREE.Color(0x956139);
  const pinGlowWeights=new Float32Array(pinStacks.length);
  const touchTime=new Float32Array(pinStacks.length);
  const touchOffsets=new Float32Array(pinStacks.length);
  let previousContact=-1,wasInserted=false;
  let pickLift=0,previousPickTarget=state.pickTargetX;
  let departureX=state.pickX,departureHeight=PICK_TRAVEL_Y,departureIndex=-1;
  return ({ D, dt, canRotate, fullTurn, pinXs, pinPuzzle, selectedTension }) => {
    // The inserted tension wrench applies a tiny preload against the first
    // binding driver, limited by the clearances until all pins are set.
    const preload=state.picking&&state.insertP>.92&&!canRotate?
      .009+selectedTension*.001:0;
    const plugAngle=fullTurn+preload;
    pinPlug.rotation.x=plugAngle;
    pinKey.rig.rotation.x=fullTurn;
    setDynamicBase(pinKey.rig,-2.45*(1-state.insertP),coreCenterY,coreCenterZ);
    // The secondary wrench enters beside the pick and stays against the
    // keyway while the pick moves between the selected pin chambers.
    tensionRig.rotation.x=plugAngle;
    setDynamicBase(tensionRig,
      -3.75*(1-state.insertP)-1.52*state.insertP,
      coreCenterY+TENSION_TOOL_CLEARANCE.y,coreCenterZ+TENSION_TOOL_CLEARANCE.z);
    const symbolsActive=pinPuzzle?.type==='symbolpins';
    const pinFlight=pinPuzzle?.type==='pinflight';
    const freePicking=state.picking&&!pinPuzzle;
    setPinStackProfile(freePicking);
    symbolBeam.visible=symbolsActive;
    if(symbolsActive){
      symbolBeam.position.x=(pinXs[0]+pinXs[pinXs.length-1])*.5;
      symbolBeam.scale.y=(pinXs[pinXs.length-1]-pinXs[0]+.22)/2.02;
    }
    const targetX=state.pickTargetX;
    const targetPin=pinStacks[pinXs.indexOf(targetX)];
    const puzzlePin=state.picking&&pinPuzzle&&(state.insertTarget||state.insertP>.88)?targetPin:null;
    const sliding=targetX!==state.pickX;
    const inserted=state.picking&&state.insertTarget&&state.insertP>.999&&state.explodeP<.04;
    const justInserted=inserted&&!wasInserted;
    wasInserted=inserted;
    const approaching=freePicking&&state.insertTarget&&!inserted&&state.explodeP<.04&&state.insertP>.88;
    const showSelection=state.picking&&state.insertTarget&&state.insertP>.92&&state.explodeP<.04;
    const chamber=inserted&&pinStacks.find(st=>st.i<pinXs.length&&pinXs[st.i]===state.pickX);
    const probe=chamber&&freePicking&&!state.pinSet[chamber.i];
    if(probe&&!sliding&&state.queuedPinLift===chamber.i)beginQueuedPick(chamber.i);
    const lifting=probe&&chamber.i===state.pinLiftAttempt&&!sliding;
    const rejectedLift=probe&&state.pinWobbleIndex===chamber.i?state.pinWobble*.060:0;

    if(targetX!==previousPickTarget){
      departureX=state.pickX;
      departureHeight=pickContactHeight(departureX,pickPitchAt(departureX,PICK_TRAVEL_Y)+pickLift);
      departureIndex=pinXs.findIndex(x=>Math.abs(x-departureX)<PICK_APPROACH_DISTANCE);
      previousPickTarget=targetX;
    }
    if(!inserted||!freePicking){
      pickLift=0;
      departureIndex=-1;
    }
    if(sliding){
      // Start translating on the first frame. Limit the first few steps so
      // the tool can leave contact smoothly even on a long jump.
      const departed=Math.abs(state.pickX-departureX);
      const initialTarget=departureX+THREE.MathUtils.clamp(targetX-departureX,-.22,.22);
      const slideTarget=inserted&&freePicking&&departureIndex>=0?
        THREE.MathUtils.lerp(initialTarget,targetX,
          THREE.MathUtils.smoothstep(departed,0,PICK_APPROACH_DISTANCE)):targetX;
      state.pickX=D(state.pickX,slideTarget,17);
      if(Math.abs(targetX-state.pickX)<=.002)state.pickX=targetX;
    }
    let reachedLiftStop=false;
    if(freePicking&&(inserted||approaching)){
      const travelPitch=pickPitchAt(state.pickX,PICK_TRAVEL_Y);
      const contactLift=(index,bottom)=>{
        let limit=pickContactPitch(state.pickX,bottom);
        for(let i=0;i<index;i++)
          limit=Math.min(limit,pickShaftLimit(pinXs[i],pinStacks[i].restBottom+pinStacks[i].lift-coreCenterY));
        return Math.max(0,limit-travelPitch);
      };
      const destination=sliding||approaching?targetPin:chamber;
      if(destination){
        const lift=state.pinSet[destination.i]||lifting?destination.requiredLift:
          sliding?0:rejectedLift;
        const contact=contactLift(destination.i,destination.restBottom+lift-coreCenterY);
        const distance=Math.abs(targetX-state.pickX);
        const arrival=1-THREE.MathUtils.smoothstep(distance,0,PICK_APPROACH_DISTANCE);
        if(approaching||(justInserted&&!sliding)){
          // Bring the rigid tip up during insertion, even when a lift is already queued.
          const entry=THREE.MathUtils.smoothstep(state.insertP,.88,1);
          const bottom=destination.restBottom+destination.lift-coreCenterY;
          pickLift=contactLift(destination.i,bottom)*entry*arrival;
        }else if(sliding){
          pickLift=contact*arrival;
          const departed=Math.abs(state.pickX-departureX);
          if(departureIndex>=0&&departed<PICK_APPROACH_DISTANCE){
            const source=pinStacks[departureIndex];
            const bottom=Math.min(departureHeight,source.restBottom+source.lift-coreCenterY);
            const departure=1-THREE.MathUtils.smoothstep(departed,0,PICK_APPROACH_DISTANCE);
            pickLift=Math.max(pickLift,contactLift(departureIndex,bottom)*departure);
          }
        }else{
          pickLift=Math.min(contact,D(pickLift,contact,14));
          if(contact-pickLift<.0002){
            pickLift=contact;
            reachedLiftStop=lifting;
          }
        }
      }
    }
    const tipX=inserted?state.pickX:THREE.MathUtils.lerp(-2.45,state.pickX,state.insertP);
    const pitch=pickPitchAt(Math.max(tipX,pinXs[0]),PICK_TRAVEL_Y)+pickLift;
    // Use the tip's updated position so the pulse starts on the arrival frame.
    const arrived=inserted&&state.pickX===targetX&&targetPin;
    const freeContact=arrived&&freePicking&&!state.pinSet[targetPin.i]&&
      pickContactHeight(tipX,pitch)+coreCenterY>=targetPin.restBottom+targetPin.lift-.0015;
    const contact=arrived&&(puzzlePin||freeContact)?targetPin.i:-1;
    const newTouch=contact>=0&&contact!==previousContact&&!lifting&&!rejectedLift&&
      state.queuedPinLift!==contact&&!pinPuzzle?.fixed?.[contact]&&
      (!pinFlight||pinPuzzle.phases[contact].phase==='idle');
    previousContact=contact;
    for(let i=0;i<touchTime.length;i++){
      touchTime[i]=i===contact&&newTouch?PIN_TOUCH_DURATION:
        inserted?Math.max(0,touchTime[i]-dt):0;
      const phase=touchTime[i]/PIN_TOUCH_DURATION;
      touchOffsets[i]=PIN_TOUCH_TRAVEL*phase**2;
    }
    if (!puzzlePin) {
      puzzlePick.reset();
      pickRig.rotation.set(plugAngle,0,pitch);
      setPickPose(pickPose,tipX,pitch);
      const pickY=pickPose.y+(touchOffsets[contact]??0);
      setDynamicBase(pickRig,pickPose.x,
        coreCenterY+pickY*Math.cos(plugAngle),coreCenterZ+pickY*Math.sin(plugAngle));
    }
    for(const st of pinStacks){
      symbolGrooves[st.i].visible=symbolsActive&&st.i<pinXs.length;
      if(st.i>=pinXs.length)continue;
      state.pinLifts[st.i]=D(state.pinLifts[st.i],state.pinSet[st.i]?1:0,6.2);
      const supported=probe&&st===chamber;
      const surface=state.picking?null:keySurfaceAt(pinXs[st.i]+2.45*(1-state.insertP),state.wrong);
      const keyLift=surface===null?0:Math.max(0,coreCenterY+surface-st.restBottom);
      const targetLift=pinPuzzle?puzzlePinLift(st):state.picking?
        st.requiredLift*state.pinLifts[st.i]:keyLift;
      // A loose stack follows the rigid tip to the shear line.
      st.lift=supported?Math.min(lifting?st.requiredLift:rejectedLift,
        Math.max(0,pickContactHeight(tipX,pitch)+coreCenterY-st.restBottom)):
        pinFlight?targetLift:D(st.lift,targetLift,12);
      // The lower pin follows the plug only after the two pin faces meet
      // at the shear line. The driver and its spring stay in the fixed shell.
      // The contact pulse affects only the rendered parts. The rules and gearing use st.lift.
      const visibleLift=st.lift+touchOffsets[st.i];
      const keyPinCenter=st.restBottom+visibleLift+st.keyLength*.5;
      const radialY=keyPinCenter-coreCenterY;
      st.pin.position.set(0,coreCenterY+radialY*Math.cos(plugAngle)-pinStackRise,
        coreCenterZ+radialY*Math.sin(plugAngle));
      st.pin.rotation.x=plugAngle;
      st.driver.position.y=st.restBottom+visibleLift+st.keyLength+
        st.driverLength*.5-pinStackRise;
      const driverTop=.145+visibleLift;
      const springBottom=driverTop+.021;
      const selected=showSelection&&pinXs[st.i]===targetX;
      const weight=D(pinGlowWeights[st.i],selected?1:0,8);
      pinGlowWeights[st.i]=weight<.0001?0:weight;
      const catchWindow=pinFlight&&st.i===pinPuzzle.selected&&pinPuzzle.phases[st.i].phase==='apex';
      const rejected=state.pinWobbleIndex===st.i&&state.pinWobble>.12;
      const glow=st.pin.material.emissive;
      if(catchWindow)glow.setHex(0x478237);
      else if(rejected)glow.setHex(0x45100a);
      else glow.copy(activePinGlow).multiplyScalar(pinGlowWeights[st.i]*ACTIVE_PIN_GLOW);
      st.driver.material.emissive.copy(glow);
      const springTop=.945; // Upper coils enter the bored socket above the chamber.
      st.spring.position.y=springBottom;
      st.spring.scale.y=Math.max(.10,springTop-springBottom);
    }
    if (puzzlePin) puzzlePick.update({
      pin:puzzlePin,touchOffset:touchOffsets[puzzlePin.i],tipX,targetX,plugAngle,
      insertP:state.insertP,entryPitch:pitch,
    });
    if(reachedLiftStop&&chamber.requiredLift-chamber.lift<1e-6)
      completePickLift();
    // The gear follower responds to actual pin travel, rather than a jump
    // in the counter when a user confirms a pin.
    let pinTravel=0;
    for(const st of pinStacks){
      if(st.i<pinXs.length)pinTravel+=Math.min(1.25,st.lift/Math.max(.01,st.requiredLift));
    }
    const gearTurn=pinTravel*.52+state.turnP*1.80+state.unlockP*.30;
    pinGearDrive.rotation.z=gearTurn;
    pinGearOutput.rotation.z=-gearTurn*(pinDriveTeeth/pinOutputTeeth)+Math.PI/pinOutputTeeth;
    const crankAngle=pinGearOutput.rotation.z;
    crankPoint.set(
      pinGearOutput.position.x+pinEccentricRadius*Math.cos(crankAngle),
      pinGearOutput.position.y+pinEccentricRadius*Math.sin(crankAngle),
      pinGearOutput.position.z+.26
    );
    const sliderX=1.17,linkLength=.445;
    const horizontal=sliderX-crankPoint.x;
    const sliderY=crankPoint.y-Math.sqrt(Math.max(.005,linkLength*linkLength-horizontal*horizontal));
    sliderPoint.set(sliderX,sliderY,-.12);
    setDynamicBase(pinSlider,sliderX,sliderY,-.29);
    linkDirection.subVectors(sliderPoint,crankPoint).normalize();
    linkStart.copy(crankPoint).addScaledVector(linkDirection,.076);
    linkEnd.copy(sliderPoint).addScaledVector(linkDirection,-.076);
    moveArticulatedRod(pinGearConnectingRod,linkStart,linkEnd);
    // Cross from the cam's root-space frame into the raised pin assembly.
    // This also respects the lock's non-uniform depth scale and exploded view.
    camEccentric.getWorldPosition(camPoint);
    pinGroup.worldToLocal(camPoint);
    moveTelescopicRod(pinCamConnectingRod,sliderPoint,camPoint);
  };
}

function dampRotation(D, current, target) {
  const offset = target - current;
  return D(current, current + Math.atan2(Math.sin(offset), Math.cos(offset)), 22);
}

function moveRotaryWheels(state, mode, discs, D) {
  const puzzle = state.rotary.get(mode);
  discs.forEach((disc, index) => {
    const target = state.rotary.angle(puzzle, puzzle.wheels[index]);
    disc.rotation.x = dampRotation(D, disc.rotation.x, target);
  });
  return puzzle;
}

export function createDiscMotion({ state, discKey, detainerDiscs, sidebar, setDynamicBase,
  coreCenterY, coreCenterZ }) {
  return ({ D }) => {
    setDynamicBase(discKey.rig,-2.45*(1-state.insertP),coreCenterY,coreCenterZ);
    discKey.rig.rotation.x=state.turnP*.52;
    moveRotaryWheels(state,'disc',detainerDiscs,D);
    setDynamicBase(sidebar,-.42,-.055-state.turnP*.10,.11);
  };
}

export function createCodeMotion({ state, codeDiscs, drive, dialRig, fence,
  gearA, gearB, teethA, teethB, setDynamicBase }) {
  return ({ D }) => {
    const { dialMoves } = moveRotaryWheels(state,'code',codeDiscs,D);
    drive.rotation.x=state.turnP*.75;
    const dialAngle = dampRotation(D, dialRig.rotation.x, dialMoves*Math.PI/5 + state.turnP*.72);
    dialRig.rotation.x=dialAngle;
    setDynamicBase(fence,-.26,-.02-state.turnP*.10,.02);
    gearA.rotation.z=dialAngle+state.turnP*.68;
    gearB.rotation.z=-gearA.rotation.z*(teethA/teethB)+Math.PI/teethB;
  };
}
