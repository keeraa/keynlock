import {pickContactHeight,pickShaftLimit,pickContactPitch} from './pick-travel.js';

/** Size the free-play pins to meet the original shear line within the rigid pick's reach. */
export function makeFreePickProfiles({coreCenterY,pinShearY,driverTop,restBottoms,layouts,
  makeKeyPinGeometry,makeDriverPinGeometry}){
  return restBottoms.map((restBottom,i)=>{
    // The sixth chamber has the longest lever arm and needs a lower resting tip.
    const bottom=restBottom-(i===5?.045:0);
    const reachable=Math.min(...layouts.filter(xs=>i<xs.length).map(xs=>{
      let pitch=pickContactPitch(xs[i],bottom-coreCenterY+.10);
      for(let j=0;j<i;j++)
        pitch=Math.min(pitch,pickShaftLimit(xs[j],restBottoms[j]-coreCenterY));
      return pickContactHeight(xs[i],pitch)+coreCenterY-bottom;
    }));
    const requiredLift=Math.min(.09,reachable-.008);
    const keyLength=pinShearY-bottom-requiredLift;
    const driverLength=driverTop-bottom-keyLength;
    return {restBottom:bottom,keyLength,driverLength,requiredLift,
      pinGeometry:makeKeyPinGeometry(keyLength,.088,i),
      driverGeometry:makeDriverPinGeometry(driverLength,.088,i)};
  });
}
