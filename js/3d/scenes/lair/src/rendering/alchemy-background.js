// The open lab's background blur (core/rendering/depth-blur.js, the Atelier's):
// the strength and radius of the Atelier; the soft edge scales with the
// distance to what the camera looks at, since the lab view zooms.
const LAB_BLUR = Object.freeze({ amount: .72, radius: 6.5, near: .12, far: .42 });

const LAB_FADE_MS = 260;

export function createAlchemyBackground({ camera, outlines, focusTarget }) {
  let labLook = false, labBlur = true;
  let fadeStarted = 0;

  function fadeWeight(now) {
    if (!labLook) return 0;
    const t = Math.max(0, Math.min(1, (now - fadeStarted) / LAB_FADE_MS));
    return t * t * (3 - 2 * t);
  }

  const labBlurPass = () => {
    const focus = camera.position.distanceTo(focusTarget);
    return { amount: LAB_BLUR.amount * fadeWeight(performance.now()), radius: LAB_BLUR.radius, focus, near: focus * LAB_BLUR.near, far: focus * LAB_BLUR.far };
  };
  const applyLabBlur = () => outlines?.setBackgroundBlur?.(labLook && labBlur ? labBlurPass : null);
  function setLabBlur(enabled) { labBlur = Boolean(enabled); applyLabBlur(); }
  function setActive(enabled) {
    if (labLook === enabled) return;
    labLook = enabled;
    fadeStarted = performance.now();
    applyLabBlur();
  }

  return { setActive, setLabBlur };
}
