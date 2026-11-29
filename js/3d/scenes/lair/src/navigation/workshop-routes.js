import * as THREE from 'three';
import { t } from '../i18n.js';

const ALCHEMY_FOV = 37;

/** Frame and manipulate the lab's orbit camera in the shared scene. */
export function createAlchemyCamera({ camera, controls, canvas, rendererHost }) {
  function manipulate({ rotateX = 0, rotateY = 0, panX = 0, panY = 0, zoom = 1 } = {}) {
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    // Turn exactly like the room's OrbitControls (same direction and speed),
    // so dragging feels the same everywhere in the Lair.
    const perPixel = 2 * Math.PI * controls.rotateSpeed / Math.max(1, canvas.clientHeight);
    spherical.theta -= rotateX * perPixel;
    spherical.phi = THREE.MathUtils.clamp(spherical.phi - rotateY * perPixel, .13, Math.PI - .13);
    spherical.radius = THREE.MathUtils.clamp(spherical.radius * zoom, 2, 28);
    if (panX || panY) {
      const units = 2 * spherical.radius * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.max(1, canvas.clientHeight);
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      controls.target.addScaledVector(right, -panX * units).addScaledVector(up, panY * units);
    }
    camera.position.copy(controls.target).add(offset.setFromSpherical(spherical));
    camera.lookAt(controls.target);
    controls.update();
  }

  /**
   * The lab's own camera pose, framed a little higher in the Lair: camera and
   * target both move up by 8 % of the view's height, as a ⌘-drag of the view
   * downwards would. More of the wall and recipe, the table lower in the frame.
   */
  function getPose() {
    const pose = rendererHost?.getWorldPose('alchemy');
    if (!pose) return null;
    const forward = pose.target.clone().sub(pose.position);
    const distance = forward.length();
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward).normalize();
    const lift = 2 * distance * Math.tan(THREE.MathUtils.degToRad(pose.fov / 2)) * .08;
    pose.position.addScaledVector(up, lift);
    pose.target.addScaledVector(up, lift);
    return pose;
  }

  return { getPose, manipulate };
}

export function createWorkshopRoutes({ scene, atelierView, alchemyCamera, alchemyBackground, app }) {
  return {
    atelier: {
      inputMode: 'atelier',
      readyStatus: t('Исходная реставрация встроена в логово. Картины и инструменты доступны здесь.'),
      prepare: atelierView.resetEaselFocus,
      // Number keys 4–8 belong to restoration tools while the Atelier is open.
      keepsZoneShortcut: event => /^Digit[4-8]$/.test(event.code),
      setActive: active => app.classList.toggle('atelier-mode', active),
      onReady() {
        atelierView.resize();
        // The Lair already supplies this wall and its independently loaded material.
        const sourceWall = scene.getObjectByName('atelier-original-wallpaper');
        if (sourceWall) sourceWall.visible = false;
        atelierView.onReady();
      },
    },
    alchemy: {
      inputMode: 'alchemy',
      readyStatus: t('Алхимическая лаборатория работает внутри общей сцены логова.'),
      getPose: alchemyCamera.getPose,
      fallbackFov: ALCHEMY_FOV,
      approachMs: 580,
      // Fade the interface in once the camera has covered a quarter of the distance.
      activateAt: .75,
      setActive: (active, ready) => alchemyBackground.setActive(active && ready),
    },
  };
}
