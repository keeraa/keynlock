import * as THREE from 'three';
import { WORKSHOPS } from '../workshops/workshop-overlay.js';
import { zoneDefinitions, zoneOrder } from './zone-definitions.js';
import { constrainRoomCameraPosition, constrainRoomCameraTarget } from './room-camera-bounds.js';

/** The walker's field of view (room-walk.js). */
const WALK_FOV = 56;
// Give a turn across the room more time than a short approach from the table.
const TURN_MS_PER_RADIAN = 280;

export function createZoneTransitions({ openLocation=()=>false,
  camera, controls, interaction, rendererHost, workshopOverlay, workshopRoutes,
  visualUI, homePosition, homeTarget, roomMinDistance, cameraInput, cancelWorkshopFlight, leaveGallery,
}) {
  const zones = Object.fromEntries(Object.entries(zoneDefinitions).map(([id, zone]) => [id, { ...zone }]));
  const panel = document.querySelector('#zone-panel');
  const desiredPosition = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  const zoneButtons = document.querySelectorAll('[data-zone]');
  let desiredFov = 47;
  let roomFov = 47;
  let currentZone = null;
  let inRoomWorkshop = null;
  let transitioning = false;
  let pendingWorkshopOpen = null;
  let approachDistance = 0;
  let timedApproach = null;
  // Returning from a zone can schedule walking to resume when the flight ends.
  let onArrive = null;

  function jumpToPose(pose) {
    cancelWorkshopFlight();
    transitioning = false;
    timedApproach = null;
    onArrive = null;
    camera.position.copy(pose.position);
    controls.target.copy(pose.target);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(controls.target);
  }

  function resizeCamera(width) {
    roomFov = width < 720 ? 59 : width < 1050 ? 52 : 47;
    const route = workshopRoutes[currentZone];
    desiredFov = route?.getPose?.()?.fov ?? route?.fallbackFov ?? roomFov;
    return desiredFov;
  }

  function focus(position, target, fov = roomFov, duration) {
    cancelWorkshopFlight();
    onArrive = null;
    desiredPosition.set(...position);
    constrainRoomCameraPosition(desiredPosition);
    approachDistance = camera.position.distanceTo(desiredPosition);
    desiredTarget.set(...target);
    constrainRoomCameraTarget(desiredTarget);
    desiredFov = fov;
    timedApproach = null;
    if (duration) {
      const orientation = camera.quaternion.clone();
      const look = new THREE.Matrix4().lookAt(desiredPosition, desiredTarget, camera.up);
      const destination = new THREE.Quaternion().setFromRotationMatrix(look);
      timedApproach = {
        started: performance.now(),
        duration: Math.max(duration, orientation.angleTo(destination) * TURN_MS_PER_RADIAN),
        position: camera.position.clone(), target: controls.target.clone(), fov: camera.fov,
        orientation, destination,
      };
    }
    transitioning = true;
    controls.minDistance = roomMinDistance;
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
  }

  function focusZone(id) {
    const zone = zones[id];
    const route = workshopRoutes[id];
    const pose = route?.getPose?.();
    focus(pose?.position.toArray() ?? zone.camera, pose?.target.toArray() ?? zone.target,
      pose?.fov ?? route?.fallbackFov ?? roomFov, route?.approachMs);
  }

  function applyActiveWorkshopLook(id) {
    const route = workshopRoutes[id];
    const ready = Boolean(id && workshopOverlay.isReady(id));
    route?.setActive?.(true, ready);
  }

  function onWorkshopReady(id) {
    const route = workshopRoutes[id];
    if (!route) return;
    zones[id].status = route.readyStatus;
    if (currentZone === id && pendingWorkshopOpen === id) focusZone(id);
    if (inRoomWorkshop === id) applyActiveWorkshopLook(id);
    route.onReady?.();
  }

  function setInRoomWorkshop(id) {
    if (inRoomWorkshop === id) return;
    rendererHost.setWorldWorkshop(null);
    workshopRoutes[inRoomWorkshop]?.setActive?.(false, false);
    inRoomWorkshop = id;
    workshopOverlay.setInRoomWorkshopId(id);
    controls.minDistance = roomMinDistance;
    interaction.style.cursor = 'grab';
    applyActiveWorkshopLook(id);
    rendererHost.setWorldWorkshop(id);
  }

  function selectZoneButtons(id) {
    for (const button of zoneButtons) {
      const selected = button.dataset.zone === id;
      button.classList.toggle('active', selected);
    }
  }

  // A zone opened while walking returns to the walk, where the walker stood.
  let returnToWalk = false;

  function openZone(id) {
    if(openLocation(id))return;
    if (!zones[id]) return;
    if (cameraInput.isWalking()) returnToWalk = true;
    pendingWorkshopOpen = null;
    leaveGallery();
    if (visualUI.isOpen()) visualUI.close();
    currentZone = id;
    const route = workshopRoutes[id];
    cameraInput.setMode(route?.inputMode ?? 'room');
    const zone = zones[id];
    const hasOriginal = Boolean(WORKSHOPS[id]);
    route?.prepare?.();
    setInRoomWorkshop(route && route.activateAt === undefined ? id : null);
    focusZone(id);
    document.querySelector('#panel-kicker').textContent = `${zone.number} / ${zone.kicker}`;
    document.querySelector('#panel-title').textContent = zone.title;
    document.querySelector('#panel-description').textContent = zone.description;
    document.querySelector('#panel-status').textContent = zone.status;
    const link = document.querySelector('#panel-link');
    link.hidden = !zone.link;
    if (zone.link) link.href = zone.link;
    document.querySelector('#panel-music').hidden = id !== 'gramophone';
    // Source geometry remains visible in the Lair during this camera flight.
    // The existing Atelier UI takes over only after the original has initialized.
    panel.hidden = hasOriginal;
    selectZoneButtons(id);
    if (route?.activateAt !== undefined) pendingWorkshopOpen = id;
    else if (hasOriginal && !route) {
      workshopOverlay.preload(id);
      workshopOverlay.open(id);
    }
  }

  function closePanel(nextMode = 'room', { resumeWalk = false } = {}) {
    pendingWorkshopOpen = null;
    onArrive = null;
    leaveGallery();
    cameraInput.setMode(nextMode, { resumeWalk });
    setInRoomWorkshop(null);
    interaction.style.cursor = 'grab';
    panel.hidden = true;
    currentZone = null;
    selectZoneButtons(null);
  }

  /**
   * Fly to a walker's eyes, then walk from there: back to where the walker
   * left off (resume), or down to the start of a new walk.
   */
  function flyIntoWalk(pose, resume) {
    closePanel('room');
    rendererHost?.setWorldLighting(null);
    const forward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(pose.pitch, pose.yaw, 0, 'YXZ'));
    const target = pose.position.clone().addScaledVector(forward, roomMinDistance + .2);
    focus(pose.position.toArray(), target.toArray(), WALK_FOV);
    onArrive = () => cameraInput.setMode('walk', { resumeWalk: resume });
  }
  function flyBackToWalk() {
    const pose = cameraInput.walkPose();
    if (!pose) { closePanel('room'); rendererHost?.setWorldLighting(null); cameraInput.setMode('walk'); return; }
    flyIntoWalk(pose, true);
  }
  function arrive() {
    const done = onArrive;
    onArrive = null;
    done?.();
  }

  function resetView() {
    if (workshopOverlay?.isOpen()) { workshopOverlay.close(); return; }
    if (returnToWalk && currentZone) {
      returnToWalk = false;
      flyBackToWalk();
      return;
    }
    returnToWalk = false;
    closePanel();
    rendererHost?.setWorldLighting(null);
    focus(homePosition.toArray(), homeTarget.toArray());
  }

  /** «Прогулка»: the camera comes smoothly down to the walker's eyes (instant: the game's first view). */
  function toggleWalk({ instant = false } = {}) {
    if (workshopOverlay.isOpen()) return;
    if (visualUI.isOpen()) visualUI.close();
    if (cameraInput.isWalking()) {
      resetView();
      return;
    }
    const resume = returnToWalk && Boolean(cameraInput.walkPose());
    returnToWalk = false;
    cancelWorkshopFlight();
    if (!instant) {
      cameraInput.prepareWalk?.();
      flyIntoWalk(resume ? cameraInput.walkPose() : cameraInput.walkStartPose(), resume);
      return;
    }
    transitioning = false;
    onArrive = null;
    closePanel('walk', { resumeWalk: resume });
    rendererHost.setWorldLighting(null);
  }

  function handleKey(e) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (workshopOverlay?.isOpen()) {
      if(e.key === 'Escape')workshopOverlay.close();
      return;
    }
    if (workshopRoutes[currentZone]?.keepsZoneShortcut?.(e)) return;
    if (e.key === 'Escape') { if (visualUI?.isOpen()) visualUI.close(); else resetView(); return; }
    if (e.key === '0') { resetView(); return; }
    const number = Number(e.key);
    if (number >= 1 && number <= 5 && String(number) === e.key) openZone(zoneOrder[number - 1]);
  }

  function updateApproach(delta, now) {
    if (transitioning && !cameraInput.isGallery()) {
      let nextFov;
      let arrived;
      if (timedApproach) {
        const { started, duration, position, target, fov, orientation, destination } = timedApproach;
        const elapsed = now - started;
        const eased = THREE.MathUtils.smootherstep(elapsed, 0, duration);
        camera.position.lerpVectors(position, desiredPosition, eased);
        controls.target.lerpVectors(target, desiredTarget, eased);
        camera.quaternion.slerpQuaternions(orientation, destination, eased);
        nextFov = THREE.MathUtils.lerp(fov, desiredFov, eased);
        arrived = elapsed >= duration;
      } else {
        const factor = 1 - Math.exp(-4.8 * delta);
        camera.position.lerp(desiredPosition, factor);
        controls.target.lerp(desiredTarget, factor);
        nextFov = THREE.MathUtils.lerp(camera.fov, desiredFov, factor);
        arrived = camera.position.distanceTo(desiredPosition) < .014 &&
          controls.target.distanceTo(desiredTarget) < .014 && Math.abs(nextFov - desiredFov) < .06;
      }
      if (nextFov !== camera.fov) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      if (arrived) {
        transitioning = false;
        timedApproach = null;
        arrive();
      }
    }
    const id = pendingWorkshopOpen;
    if (id && id === currentZone) {
      const inRange = camera.position.distanceTo(desiredPosition) < approachDistance * workshopRoutes[id].activateAt;
      if (!transitioning || (inRange && workshopOverlay.isReady(id))) {
        pendingWorkshopOpen = null;
        setInRoomWorkshop(id);
      }
    }
  }

  controls.addEventListener('start', () => {
    transitioning = false;
    arrive();                    // a drag during the flight back walks on at once
    if (!workshopRoutes[currentZone]) rendererHost.setWorldLighting(null);
  });
  zoneButtons.forEach(button => {
    button.addEventListener('click', event => {
      event.stopPropagation();
      openZone(button.dataset.zone);
    });
  });
  // Closing a zone's panel opened from a walk goes back to the walk too.
  document.querySelector('#close-panel').addEventListener('click', () => (returnToWalk ? resetView() : closePanel()));
  document.querySelector('#reset-camera').addEventListener('click', resetView);
  document.querySelector('#room-walk-toggle').addEventListener('click', () => toggleWalk());

  return {
    open: openZone, reset: resetView, onWorkshopReady, resizeCamera, updateApproach, handleKey,
    /** Start in walk mode (the game's first view). */
    startWalk: () => { if (!cameraInput.isWalking()) toggleWalk({ instant: true }); },
    returnsToWalk: () => returnToWalk,
    jumpToPose,
    current: () => currentZone,
    title: id => zones[id]?.title,
    isTransitioning: () => transitioning,
    stopApproach: () => { transitioning = false; },
    roomFov: () => roomFov,
  };
}
