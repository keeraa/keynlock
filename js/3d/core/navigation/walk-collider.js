/** @typedef {'obstacle' | 'left-wall' | 'right-wall' | 'back-wall' | 'entrance-wall' | 'rug'} WalkCollider */

/**
 * Marks the mesh or group whose world bounds define a surface for room walking.
 * @param {import('three').Object3D} object
 * @param {WalkCollider} [role]
 */
export function markWalkCollider(object, role = 'obstacle') {
  object.userData.walkCollider = role;
}
