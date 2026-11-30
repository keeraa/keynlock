// The rigid pick pivots on the lower part of the keyway entrance.
export const PICK_REACH_X=.12;
export const PICK_SHAFT_Y=-.19;
export const PICK_TIP_Y=-.041;
export const PICK_TRAVEL_Y=-.257;
export const PICK_APPROACH_DISTANCE=.09;
const PICK_TRAVEL_MARGIN=.024;
const MAX_PICK_PITCH=.035;
const PIVOT_X=-1.49;
const PIVOT_Y=-.233;
export const PICK_TIP_RADIUS=.010;
const HOOK_HEIGHT=PICK_TIP_Y-PICK_SHAFT_Y;

export function pickPitchAt(x,y){
  const dx=x-PIVOT_X,dy=y-PIVOT_Y;
  return Math.atan2(dy,dx)-Math.asin(HOOK_HEIGHT/Math.hypot(dx,dy));
}

export function pickContactPitch(x,pinBottom){
  return Math.min(MAX_PICK_PITCH,pickPitchAt(x,pinBottom-PICK_TIP_RADIUS));
}

export function pickShaftLimit(x,pinBottom){
  // Account for the width of the pin as well as the radius of the shaft.
  const dy=pinBottom-PICK_TRAVEL_MARGIN-PIVOT_Y;
  return Math.atan2(dy,x-PIVOT_X+(dy>=0?.088:-.088));
}

export function pickContactHeight(x,pitch){
  return PIVOT_Y+(x-PIVOT_X)*Math.tan(pitch)+HOOK_HEIGHT/Math.cos(pitch)+PICK_TIP_RADIUS;
}

export function setPickPose(target,tipX,pitch){
  const sin=Math.sin(pitch),cos=Math.cos(pitch);
  target.x=tipX-PICK_REACH_X*cos+PICK_TIP_Y*sin;
  target.y=pickContactHeight(tipX,pitch)-PICK_TIP_RADIUS
    -PICK_REACH_X*sin-PICK_TIP_Y*cos;
  return target;
}
