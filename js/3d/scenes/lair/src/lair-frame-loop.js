import { Clock } from 'three';
import { createFrameCap } from './rendering/quality.js';

export function startLairFrames({ scene, camera, renderer, rendererHost, outlines, quality,
  room, dayNight, zoneTransitions, zoneInteraction, cameraInput, atelierView, workshopOverlay, returnButton,
  visualUI, performancePanel }) {
  const clock = new Clock();
  let stopped=false,paused=false,frameId;
  const drawn = { triangles: 0, calls: 0 };
  let shadowZone;

  function render() {
    // Both workshops use the room's lights, gouache and outlines.
    if (outlines) outlines.render(); else renderer.render(scene, camera);
    drawn.triangles = renderer.info.render.triangles;
    drawn.calls = renderer.info.render.calls;
  }

  // The optional 60 FPS cap (rendering/quality.js).
  const capped = createFrameCap(() => quality?.fpsCap() || 0);

  function frame() {
    if(stopped)return;
    frameId=requestAnimationFrame(frame);
    if(paused){clock.getDelta();return;}
    const now = performance.now();
    if (capped(now)) return;
    const frameDelta = clock.getDelta();
    const delta = Math.min(frameDelta, .05);
    dayNight.update(frameDelta);
    cameraInput.update(delta, now);
    rendererHost.stepWorldRuntime(now);
    cameraInput.finishFrame();

    for (const update of room.animated) update(clock.elapsedTime);
    const currentZone = zoneTransitions.current();
    const overlayOpen = workshopOverlay.isOpen();
    room.windowLight?.setAirHidden(currentZone === 'atelier');
    returnButton?.update({ zone: currentZone, walking: cameraInput.isWalking(), overlayOpen,
      backToWalk: zoneTransitions.returnsToWalk() });
    zoneInteraction.update(currentZone);
    atelierView.updateInterface({ zone: currentZone, visualOpen: visualUI.isOpen(), overlayOpen });
    rendererHost.updateWorld();
    // Embedded renderers can leave autoReset disabled for their passes.
    renderer.info.reset();
    // Prop loading, gallery edits and moving casters request their own refresh.
    if (currentZone !== shadowZone) {
      shadowZone = currentZone;
      renderer.shadowMap.needsUpdate = true;
    }
    if (!overlayOpen || zoneTransitions.isTransitioning()) render();
    performancePanel.frame(frameDelta, performance.now() - now, drawn);
    // Keep auto quality from reallocating framebuffers during a camera flight.
    quality?.sample(now, frameDelta * 1000, !document.hidden && !zoneTransitions.isTransitioning());
  }

  frame();
  return {setPaused(value){paused=Boolean(value);clock.getDelta();},dispose(){stopped=true;cancelAnimationFrame(frameId);}};
}
