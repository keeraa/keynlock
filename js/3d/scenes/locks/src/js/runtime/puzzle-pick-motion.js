import { PICK_REACH_X, PICK_TIP_Y, PICK_TIP_RADIUS, pickContactHeight } from '../geometry/pick-travel.js';

const PIN_RADIUS = .088;
const CONTACT_DEPTH = .045;
const PASSING_DEPTH = .132;
const APPROACH_SPAN = .12;
const CONTACT_YAW = .20;
const CONTACT_PITCH = .032;
const NOSE_RISE = PIN_RADIUS - Math.sqrt(PIN_RADIUS ** 2 - CONTACT_DEPTH ** 2);

/** In puzzle modes the pin animation owns its height. Pose a rigid visual follower after it. */
export function createPuzzlePickMotion({ THREE, pickRig, setDynamicBase, coreCenterY, coreCenterZ }) {
  const tip = new THREE.Vector3();
  const departure = new THREE.Vector3();
  const tipOffset = new THREE.Vector3();
  let previousTarget;
  const { lerp, smoothstep } = THREE.MathUtils;

  function update({ pin, touchOffset, tipX, targetX, plugAngle, insertP, entryPitch }) {
    const targetY = pin.restBottom + pin.lift + touchOffset - coreCenterY + NOSE_RISE;
    if (previousTarget === undefined) tip.set(tipX, targetY, CONTACT_DEPTH);
    if (previousTarget !== targetX) {
      departure.copy(tip);
      previousTarget = targetX;
    }
    const span = Math.abs(targetX - departure.x);
    const distance = Math.abs(tipX - departure.x);
    const remaining = Math.abs(targetX - tipX);
    const progress = span === 0 ? 1 : smoothstep(distance, 0, span);
    const passing = smoothstep(Math.min(distance, remaining), 0, APPROACH_SPAN);
    tip.set(tipX, lerp(departure.y, targetY, progress),
      Math.max(lerp(departure.z, CONTACT_DEPTH, progress), lerp(CONTACT_DEPTH, PASSING_DEPTH, passing)));

    const entry = smoothstep(insertP, .88, .999);
    const y = lerp(pickContactHeight(tipX, entryPitch), tip.y, entry) - PICK_TIP_RADIUS;
    const z = tip.z * entry;
    pickRig.rotation.set(plugAngle, CONTACT_YAW * entry, lerp(entryPitch, CONTACT_PITCH, entry));
    tipOffset.set(PICK_REACH_X, PICK_TIP_Y, 0).applyEuler(pickRig.rotation);
    const cos = Math.cos(plugAngle), sin = Math.sin(plugAngle);
    setDynamicBase(pickRig, tip.x - tipOffset.x,
      coreCenterY + y*cos - z*sin - tipOffset.y,
      coreCenterZ + y*sin + z*cos - tipOffset.z);
  }

  return { update, reset: () => { previousTarget = undefined; } };
}
