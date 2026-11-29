import * as THREE from 'three';
import { circleSamples } from './circle-samples.js';
import { JET_GRAVITY } from './liquid-jet.js';

const RINGS = 48;
const SIDES = 12;
const circle = circleSamples(SIDES);

export function createPourStream(parent, color, appearance) {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3)
    .setUsage(THREE.DynamicDrawUsage);
  const normals = new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3)
    .setUsage(THREE.DynamicDrawUsage);
  const indices = [];
  for (let ring = 0; ring < RINGS - 1; ring++) {
    for (let side = 0; side < SIDES; side++) {
      const a = ring * SIDES + side;
      const b = a + SIDES;
      const c = ring * SIDES + (side + 1) % SIDES;
      indices.push(a, c, b, b, c, c + SIDES);
    }
  }
  geometry.setAttribute('position', positions);
  geometry.setAttribute('normal', normals);
  geometry.setIndex(indices);
  const material = new THREE.MeshPhysicalMaterial({
    color,
    emissive: color,
    emissiveIntensity: appearance?.mirror ? 0 : .10,
    metalness: appearance?.metalness ?? .04,
    envMap: appearance?.envMap ?? null,
    envMapIntensity: appearance?.envMapIntensity ?? 1,
    roughness: .23,
    clearcoat: .65,
    clearcoatRoughness: .18,
    opacity: appearance?.solid ? 1 : .92,
    transparent: !appearance?.solid,
    depthWrite: Boolean(appearance?.solid),
  });
  const stream = new THREE.Mesh(geometry, material);
  stream.name = 'alchemy-pour-stream';
  stream.renderOrder = 6;
  stream.frustumCulled = false;
  stream.visible = false;
  parent.add(stream);

  const start = new THREE.Vector3();
  const end = new THREE.Vector3();
  const center = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const sideAxis = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const depth = new THREE.Vector3(0, 0, 1);

  return {
    update(jet, mouth, mouthRadius, launchSpeed, surfaceY) {
      const oldest = jet.parcels[0];
      const newest = jet.parcels.at(-1);
      stream.visible = false;
      if (!oldest) return;
      if (jet.flowing) start.copy(mouth);
      else start.set(newest.x, newest.y, newest.z);

      const reachesSurface = jet.lastImpact && surfaceY <= oldest.y + .12;
      if (reachesSurface) end.set(jet.lastImpact.x, surfaceY - .005, jet.lastImpact.z);
      else end.set(oldest.x, oldest.y, oldest.z);
      if (start.distanceToSquared(end) < .0001) return;

      // Follow the ballistic arc between the lip (or the detached tail) and
      // the leading edge. Sampling the arc avoids seams between parcel batches.
      const startAge = jet.flowing ? 0 : newest.age;
      const travelTime = oldest.age - startAge;
      const curvature = .5 * JET_GRAVITY * travelTime ** 2;
      for (let ring = 0; ring < RINGS; ring++) {
        const t = ring / (RINGS - 1);
        center.lerpVectors(start, end, t);
        center.y += curvature * t * (1 - t);
        tangent.subVectors(end, start);
        tangent.y += curvature * (1 - 2 * t);
        tangent.normalize();
        // The jet falls in the lab's XY plane, so the depth axis gives every
        // cross-section the same orientation even as the stream bends.
        sideAxis.copy(depth).addScaledVector(tangent, -tangent.z).normalize();
        binormal.crossVectors(tangent, sideAxis);
        const age = startAge + travelTime * t;
        const speed = Math.hypot(launchSpeed, JET_GRAVITY * age);
        const radius = mouthRadius * Math.sqrt(launchSpeed / speed);
        const tail = jet.flowing ? 1 : Math.sqrt(Math.min(1, t * 12));
        const tip = reachesSurface ? 1 : Math.sqrt(Math.min(1, (1 - t) * 12));
        const width = Math.max(.001, radius * tail * tip);
        for (let side = 0; side < SIDES; side++) {
          const i = ring * SIDES + side;
          normal.copy(sideAxis).multiplyScalar(circle.cos[side]).addScaledVector(binormal, circle.sin[side]);
          normals.setXYZ(i, normal.x, normal.y, normal.z);
          positions.setXYZ(i, center.x + normal.x * width, center.y + normal.y * width, center.z + normal.z * width);
        }
      }
      positions.needsUpdate = true;
      normals.needsUpdate = true;
      stream.visible = true;
    },
    dispose() {
      stream.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
