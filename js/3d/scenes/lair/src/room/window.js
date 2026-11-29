import * as THREE from 'three';
import { markWalkCollider } from '../../../../core/navigation/walk-collider.js';
import { makeCurtainLinenTexture } from './materials.js';
import { loadCityWindowTextures } from './window-city-art.js';
import { ROOM_WINDOW_WALL_Z } from '../room-layout.js';

// The arched window on the far wall, the city behind it and the curtains.
const WINDOW_POSITION = Object.freeze([-.05, 1.00, -5.65]);
const halfWidth = 4.15, straightHeight = 5.20, archRise = 2.10;
// The window frame: upright mullions and horizontal transoms (window-local).
const MULLION_X = Object.freeze([-2.02, 0, 2.02]);
const TRANSOM_Y = Object.freeze([2.68, straightHeight - .04]);

// The masonry cutout extends under the frame on all sides.
export const WINDOW_CUTOUT = Object.freeze({
  centerX: WINDOW_POSITION[0],
  halfWidth: halfWidth + .08,
  bottom: WINDOW_POSITION[1] - .10,
  spring: WINDOW_POSITION[1] + straightHeight,
  rise: archRise + .05,
});

/** The glazed opening in world units; the window light is cast through it. */
export const WINDOW_OPENING = Object.freeze({
  centerX: WINDOW_POSITION[0],
  wallZ: ROOM_WINDOW_WALL_Z,                        // front face of the masonry
  sill: WINDOW_POSITION[1] + .08,                  // bottom of the glass
  spring: WINDOW_POSITION[1] + straightHeight - .05, // where the arch begins
  crown: WINDOW_POSITION[1] + straightHeight - .05 + archRise - .16,
  halfWidth: halfWidth - .18,
  mullionOffsets: MULLION_X,                     // across the opening, from its centre
  transomHeights: TRANSOM_Y.map(y => WINDOW_POSITION[1] + y),
});

export function buildWindow(kit) {
  const { m, staticGroup, animated, shadow, paintedWood, woodPeriod, box, rod } = kit;
  // A real recessed opening with three painted exterior planes at different
  // distances; camera rotation creates parallax through the transparent glass.
  const exterior = new THREE.Group();
  exterior.name = 'city-view-parallax';
  staticGroup.add(exterior);
  const addCityPlane = (name, texture, width, height, x, y, z, translucent = false) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({
      map: texture, toneMapped: false, fog: false, side: THREE.DoubleSide,
      transparent: translucent, depthWrite: !translucent,
    }));
    mesh.name = name;
    mesh.userData.atmosphere = true; // Transparent artwork has no solid edges in the ink pass.
    mesh.position.set(x, y, z);
    mesh.frustumCulled = true;
    exterior.add(mesh);
    return mesh;
  };
  const city = loadCityWindowTextures();
  addCityPlane('city-distant-panorama', city.sky, 116, 61, 0, 17, -58);
  const water = addCityPlane('city-canal-water', city.water, 95, 51.8, 0, -1.03, -32);
  water.rotation.x = -Math.PI / 2;
  // The two shore plates were projected from the same level camera. Their
  // different distances move the waterfront relative to the opposite bank.
  addCityPlane('city-middle-rooftops', city.middle, 37, 18, 0, 4.7, -26, true);
  addCityPlane('city-near-canalside', city.near, 24, 15, 0, 4, -10.75, true);

  const window = new THREE.Group();
  window.name = 'main-arched-window';
  // Timber sits within the 27 cm masonry, behind its front face at z=-5.485.
  window.position.set(...WINDOW_POSITION);
  staticGroup.add(window);
  const archProfile = (half, spring, rise, base = 0) => {
    const shape = new THREE.Shape();
    shape.moveTo(-half, base);
    shape.lineTo(half, base);
    shape.lineTo(half, spring);
    for (let i = 1; i <= 64; i++) {
      const a = i * Math.PI / 64;
      shape.lineTo(half * Math.cos(a), spring + rise * Math.sin(a));
    }
    shape.closePath();
    return shape;
  };
  const glassShape = archProfile(halfWidth - .18, straightHeight - .05, archRise - .16, .08);
  const glassGeometry = new THREE.ShapeGeometry(glassShape, 64);
  const glass = new THREE.Mesh(glassGeometry,
    new THREE.MeshPhysicalMaterial({ color: '#c7d7d0', roughness: .17, metalness: .04,
      clearcoat: .45, clearcoatRoughness: .12, transparent: true, opacity: .10,
      depthWrite: false, side: THREE.DoubleSide }));
  glass.name = 'main-arched-window-glass';
  glass.position.z = -.055;
  glass.castShadow = false;
  window.add(glass);

  const makeArchTrim = (half, spring, rise, radius, material, z) => {
    const points = [];
    for (let i = 0; i <= 48; i++) {
      const a = i * Math.PI / 48;
      points.push(new THREE.Vector3(half * Math.cos(a), spring + rise * Math.sin(a), z));
    }
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    const geometry = new THREE.TubeGeometry(curve, 80, radius, 8, false);
    if (paintedWood.has(material)) {
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i,
        uv.getX(i) * curve.getLength() / woodPeriod,
        uv.getY(i) * 2 * Math.PI * radius / woodPeriod);
      uv.needsUpdate = true;
    }
    const trim = shadow(new THREE.Mesh(geometry, material));
    window.add(trim);
    return trim;
  };
  for (const side of [-1, 1]) {
    box(window, .25, straightHeight, .27, m.walnut, side * (halfWidth - .05), straightHeight / 2, .19, .045);
    box(window, .045, straightHeight, .065, m.oldBrass, side * (halfWidth - .22), straightHeight / 2, .32);
  }
  makeArchTrim(halfWidth - .05, straightHeight, archRise, .15, m.walnut, .19).name = 'main-arched-window-frame';
  makeArchTrim(halfWidth - .22, straightHeight - .05, archRise - .16, .048, m.oldBrass, .32);
  const sill = box(window, 8.65, .22, .38, m.walnut, 0, -.02, .32, .035);
  sill.name = 'main-arched-window-sill';
  markWalkCollider(sill);
  box(window, 8.01, .085, .13, m.oldBrass, 0, .13, .35);
  // All mullions meet the arched glazing: no floating rectangular top rail.
  for (const x of MULLION_X) {
    const roof = straightHeight - .05 + (archRise - .16) * Math.sqrt(1 - (x / (halfWidth - .18)) ** 2);
    box(window, .115, roof - .08, .13, m.darkWood, x, (roof + .08) / 2, .25);
  }
  for (const y of TRANSOM_Y) box(window, 7.94, .11, .14, m.darkWood, 0, y, .24);
  // Dense woven linen with actual pleated geometry. The fixed top edge is
  // suspended from a wall-wide brass pole level with the upper crossbar.
  const poleY = straightHeight - .04, poleDepth = .81, poleHalfWidth = 4.60;
  rod(window, [-poleHalfWidth, poleY, poleDepth], [poleHalfWidth, poleY, poleDepth], .043, m.oldBrass, 12)
    .name = 'curtain-pole-full-width';
  const curtainMap = makeCurtainLinenTexture();
  const curtainMaterial = new THREE.MeshPhysicalMaterial({
    map: curtainMap, color: '#d6e0d7', roughness: .91, metalness: 0,
    sheen: .6, sheenColor: '#b6cbc5', sheenRoughness: .9,
    side: THREE.DoubleSide,
  });
  curtainMaterial.userData.inkSkipOutline = true; // the cloth deforms every frame
  const curtainTop = poleY - .05;
  // Leave enough room for the animated hem to graze the floor.
  const curtainBottom = .085 - WINDOW_POSITION[1];
  const width = 1.92, pleats = 5, gather = .81;
  for (const sign of [-1, 1]) {
    const sideName = sign < 0 ? 'left' : 'right';
    const bracketX = sign * (poleHalfWidth - .07);
    rod(window, [bracketX, poleY, .13], [bracketX, poleY, poleDepth], .039, m.oldBrass, 10)
      .name = `curtain-bracket-${sideName}`;
    const height = curtainTop - curtainBottom;
    const geometry = new THREE.PlaneGeometry(width, height, 36, 42);
    const positions = geometry.getAttribute('position');
    positions.setUsage(THREE.DynamicDrawUsage);
    const rest = new Float32Array(positions.array);
    const cloth = new THREE.Mesh(geometry, curtainMaterial);
    cloth.name = `window-curtain-${sideName}`;
    cloth.userData.windAnimated = true;
    cloth.position.set(sign * 3.78, (curtainTop + curtainBottom) / 2, poleDepth + .01);
    // The moving curtain is lit by the room, but does not cast into the
    // cached contact shadow map.
    cloth.castShadow = false;
    cloth.receiveShadow = true;
    cloth.frustumCulled = false;
    window.add(cloth);
    const updateCloth = time => {
      const phase = time * 1.18 + (sign < 0 ? .35 : 1.9);
      for (let i = 0; i < positions.count; i++) {
        const x = rest[i * 3], y = rest[i * 3 + 1];
        const height01 = THREE.MathUtils.clamp((y + height / 2) / height, 0, 1);
        const freedom = (1 - height01) ** 1.7; // the sewn upper seam stays fixed
        const u = (x + width / 2) / width;
        const pleat = .105 * Math.sin(u * Math.PI * 2 * pleats + .28 * (1 - height01));
        const wind = Math.sin(phase + u * 1.8) * .12 + Math.sin(time * .53 + u * 3.8) * .045;
        positions.setXYZ(i,
          x * (gather + (1 - gather) * freedom) + sign * freedom * wind,
          y - freedom * (.018 + .015 * Math.sin(phase + u * 5.0)),
          pleat + freedom * (.17 * Math.sin(phase * .83 + u * 1.5) + .054 * Math.sin(time * 2.1 + u * 4.0)));
      }
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
    };
    updateCloth(0);
    animated.push(updateCloth);
    for (let i = 0; i <= pleats; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.056, .015, 6, 12), m.oldBrass);
      ring.position.set(cloth.position.x + (i / pleats - .5) * width * gather, poleY, cloth.position.z);
      ring.rotation.y = Math.PI / 2;
      ring.name = `curtain-ring-${sideName}-${i}`;
      ring.castShadow = false;
      window.add(ring);
    }
  }
  // The sunlight through the window is room/window-light.js.

  // At night the painted city outside turns to deep blue dusk.
  const cityMaterials = exterior.children.map(plane => plane.material);
  const cityDay = new THREE.Color('#ffffff'), cityNight = new THREE.Color('#4f5f86');
  const glassDay = new THREE.Color('#c7d7d0'), glassNight = new THREE.Color('#8ea3c4');
  return {
    /** 0 = day, 1 = night, or in between. */
    setNight(/** @type {number | boolean} */ night) {
      const amount = Math.max(0, Math.min(1, Number(night)));
      for (const material of cityMaterials) material.color.lerpColors(cityDay, cityNight, amount);
      glass.material.color.lerpColors(glassDay, glassNight, amount);
    },
  };
}
