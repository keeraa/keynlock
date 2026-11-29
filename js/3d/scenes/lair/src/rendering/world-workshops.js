import * as THREE from 'three';
import { ALCHEMY_LAIR_SCALE, ALCHEMY_TABLE } from '@keynlock/alchemy/room-assets';
import { ALCHEMY_X, ALCHEMY_Z, ATELIER_Z, WORKBENCH_Z } from '../room-layout.js';
import { adoptWorkbenchBuffers } from './workbench-buffers.js';

const LAIR_FLOOR_TOP = .0385;

// These coordinates belong to the same building as the Lair. Every source
// THREE.Scene is retained as an actual child of this world, with all of its
// existing meshes, materials, interactions and camera preserved.
export const WORKSHOP_PLACEMENTS = Object.freeze({
  // Both original easels and their tools share this placement. The exhibition
  // independently measures the left wall so it can fill the shortened room.
  atelier: {position: [-3.7, 0, ATELIER_Z], yaw: Math.PI / 2},
  // Original lab wall sits just in front of the Lair's right tiled wall;
  // its two-tier table has four actual feet resting on the shared floor.
  alchemy: {position: [ALCHEMY_X, LAIR_FLOOR_TOP - ALCHEMY_TABLE.lairFootY * ALCHEMY_LAIR_SCALE, ALCHEMY_Z],
    yaw: -Math.PI / 2, scale: ALCHEMY_LAIR_SCALE},
  workbench: {position: [17.5, 3.8, WORKBENCH_Z], yaw: -Math.PI / 2},
});

export function createWorldWorkshopRegistry(worldScene) {
  const roots = new Map();
  const entries = new Map();
  const activeSlots = new Map();
  const originalLightVisibility = new WeakMap();
  let litWorkshop = null;

  function forEachSourceLight(callback) {
    for (const entry of entries.values()) for (const light of entry.lights)
      callback(light,entry.workshopId,entry.backgroundLights?.has(light));
  }

  function syncLighting() {
    forEachSourceLight((light,workshopId,backgroundOnly) => {
      if(!originalLightVisibility.has(light))originalLightVisibility.set(light,light.visible);
      // A standalone Alchemy scene renders its backdrop separately. In the
      // shared world that second ambient/key rig would light everything twice.
      if(workshopId!==litWorkshop || backgroundOnly)light.visible=false;
    });
  }

  function setLighting(workshopId=null) {
    // The embedded lab always uses the shared room lighting.
    if (workshopId === 'alchemy') workshopId = null;
    if(litWorkshop===workshopId)return;
    if(litWorkshop)forEachSourceLight((light,id,backgroundOnly) => {
      if(id===litWorkshop && !backgroundOnly)originalLightVisibility.set(light,light.visible);
    });
    litWorkshop=workshopId;
    // The source Atelier and Alchemy furniture remain visible in the room
    // between visits; only their interactive simulation is paused off-workshop.
    for (const [id,root] of roots) root.visible = id === 'atelier' || id === 'alchemy' || id === workshopId;
    forEachSourceLight((light,id,backgroundOnly) => {
      if(!originalLightVisibility.has(light))originalLightVisibility.set(light,light.visible);
      light.visible=id===workshopId&&!backgroundOnly&&originalLightVisibility.get(light);
    });
  }

  function rootFor(workshopId) {
    if (roots.has(workshopId)) return roots.get(workshopId);
    const placement = WORKSHOP_PLACEMENTS[workshopId];
    if (!placement) throw new Error(`Unknown workshop: ${workshopId}`);
    const root = new THREE.Group();
    root.name = `keynlock-world-${workshopId}`;
    root.position.set(...placement.position);
    root.rotation.y = placement.yaw;
    root.scale.setScalar(placement.scale || 1);
    root.visible = workshopId === 'atelier' || workshopId === 'alchemy';
    worldScene.add(root);
    roots.set(workshopId, root);
    return root;
  }

  function register(workshopId, {scene, camera, additionalScenes = [], slot = 'main'}) {
    if (!scene?.isScene || !camera?.isCamera) throw new Error('Original THREE.Scene and camera required');
    const root = rootFor(workshopId);
    const slotKey = `${workshopId}:${slot}`;
    const previous = entries.get(slotKey);
    if (previous?.scene === scene) return previous;

    // The lock mechanism is a distinct activity inside the same existing
    // workshop. Keep its original geometry in the workshop world as well.
    const slotRoot = new THREE.Group();
    slotRoot.name = `keynlock-world-${slotKey}`;
    if (slot === 'mechanism') slotRoot.position.set(0, 5.4, -7.8);
    root.add(slotRoot);
    slotRoot.add(scene);
    for (const background of additionalScenes) if (background?.isScene) slotRoot.add(background);

    // Camera coordinates and OrbitControls targets remain local to the
    // original workshop; the view is physically transformed with its room.
    slotRoot.add(camera);
    const unpatchedLookAt = camera.lookAt.bind(camera);
    const localTarget = new THREE.Vector3();
    camera.lookAt = (...args) => {
      if (args[0]?.isVector3) localTarget.copy(args[0]);
      else localTarget.set(args[0], args[1], args[2]);
      slotRoot.updateWorldMatrix(true, false);
      slotRoot.localToWorld(localTarget);
      unpatchedLookAt(localTarget);
    };

    // A DirectionalLight's target is normally left parentless at (0,0,0).
    // Give it the same coordinate space as the unchanged original light.
    const entry = {workshopId, slot, scene, camera, root: slotRoot,
      scenes:[scene,...additionalScenes],lights:[],backgroundLights:new WeakSet(),lightsUpdated:false};
    entry.updateLights = () => {
      const found=[];
      for(const source of entry.scenes)source.traverse(object => {
        if(object.isLight) {
          found.push(object);
          if(source!==scene)entry.backgroundLights.add(object);
        }
        if((object.isDirectionalLight || object.isSpotLight) && !object.target.parent)
          slotRoot.add(object.target);
      });
      entry.lights=found;
      entry.lightsUpdated=true;
    };
    entry.updateLights();
    entry.lightsUpdated=false;
    entries.set(slotKey, entry);
    slotRoot.visible = slot === (activeSlots.get(workshopId) || 'main');
    root.updateWorldMatrix(true, true);
    // Source scripts finish constructing their original light rigs during
    // the same JavaScript turn; only then collect them for Lair lighting.
    queueMicrotask(() => {
      if(entries.get(slotKey)!==entry)return;
      entry.updateLights();
      syncLighting();
    });
    return entry;
  }

  function pose(workshopId, slot = 'main') {
    const entry = entries.get(`${workshopId}:${slot}`);
    if (!entry) return null;
    // Only the camera ancestry is needed for its world pose. Recursively
    // updating the entire imported laboratory every frame can stall the UI.
    entry.camera.updateWorldMatrix(true, false);
    const position = entry.camera.getWorldPosition(new THREE.Vector3());
    // The source laboratory saves its exact orbit target. Using a synthetic
    // point 9 metres along the view ray gives the Lair the wrong zoom/orbit
    // pivot even when the camera position happens to be correct.
    const sourceTarget = entry.camera.userData.keynlockLocalTarget;
    const target = sourceTarget?.isVector3
      ? entry.root.localToWorld(sourceTarget.clone())
      : position.clone().addScaledVector(entry.camera.getWorldDirection(new THREE.Vector3()), 9);
    return {
      position,
      target,
      fov: entry.camera.fov,
    };
  }

  function selectSlot(workshopId, slot = 'main') {
    if (workshopId !== 'workbench') return;
    activeSlots.set(workshopId,slot);
    for (const entry of entries.values()) {
      if (entry.workshopId === workshopId) entry.root.visible = entry.slot === slot;
    }
  }

  /** @param {THREE.Object3D | null} workbenchScene */
  function update(workbenchScene = null) {
    for (const entry of entries.values()) {
      if (!entry.lightsUpdated) {
        entry.updateLights();
        entry.lightsUpdated=true;
      }
    }
    syncLighting();
    const workbench = workbenchScene ?? roots.get('workbench');
    if (workbench?.visible) adoptWorkbenchBuffers(workbench);
    // WebGLRenderer.render() updates the entire shared scene's world matrices.
    // Updating every workshop recursively here duplicates a costly traversal.
  }

  return {register, pose, selectSlot, update, setLighting,
    roots, entries,
    has: workshopId => entries.has(`${workshopId}:main`)};
}
