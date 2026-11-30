// Frame-by-frame movement, camera-dependent display, and WebGL presentation.
import {setInspectionWindowOpacity, SCHEMATIC_XRAY_TRANSPARENCY} from '../effects/inspection-window.js';
import {combineFrameStats} from '../performance/metrics.js';
import {createLockSimulation} from './lock-simulation.js';
export {EXPLODE_DISTANCE_MULTIPLIER} from './lock-simulation.js';

export function createLockAnimator(deps) {
  const {THREE,performance,state,getPinPuzzle,tickOil,tickAtmosphere,plugSideReveal,controls,mat,$,
    updateButtons,renderPinPuzzleUI,renderer,scene,camera,performanceMonitor,
    renderOilToolPreview,renderWrenchPickerPreview=()=>{},tickDebug=()=>{},tickWorld=()=>{},
    updateFraming=()=>{},renderScene}=deps;
  const step=createLockSimulation(deps);
  function smooth(value,min,max){const t=THREE.MathUtils.clamp((value-min)/(max-min),0,1);return t*t*(3-2*t);}
  let previousTime=performance.now(),lastStatsUpdate=previousTime,statsFrames=0,lastButtonsUpdate=0;
  function animate(){
    const now=performance.now();
    const dt=Math.min((now-previousTime)/1000,.04);
    previousTime=now;
    tickWorld(dt);
    step(now,dt);
    tickOil(dt);
    tickAtmosphere(dt);
    // Show exposed pin bodies in a profile view by fading the axial plug
    // only between the first and last pin; preserve its metal ends.
    plugSideReveal.value=.98*smooth(Math.abs(Math.cos(controls.getAzimuthalAngle())),.38,.78);
    // Auto mode takes full control of the front wall. At the front the
    // mechanism is visible; when rotated sideways, the shell reappears.
    const angle=Math.abs(controls.getAzimuthalAngle());
    const xray=state.schematicXray?SCHEMATIC_XRAY_TRANSPARENCY:state.autoXray?
      1-.84*smooth(angle,.38,1.30):state.transparency;
    // At 0% transparency the wall is a REAL opaque occluder in both the
    // color and normal/depth passes: outlines behind it must disappear.
    setInspectionWindowOpacity(mat.glass,1-xray);
    if(state.autoXray&&!state.schematicXray){
      const readout=`Авто · ${Math.round(xray*100)}%`;
      if($('opacityValue').textContent!==readout)$('opacityValue').textContent=readout;
    }
    controls.update();
    updateFraming(state.explodeP);
    if(now-lastButtonsUpdate>100){
      updateButtons();if(getPinPuzzle())renderPinPuzzleUI();
      lastButtonsUpdate=now;
    }
    tickDebug();
    const sceneStats=renderScene ? renderScene() : (renderer.render(scene,camera),{...renderer.info?.render});
    const sceneTriangles=sceneStats?.sceneTriangles ?? sceneStats?.triangles;
    const oilStats=renderOilToolPreview(now);
    const wrenchStats=renderWrenchPickerPreview(now);
    // Count the WebGL scissor previews too; preserve the main scene-only polygon counter.
    performanceMonitor.record(now,combineFrameStats(sceneStats,oilStats,wrenchStats),renderer.info?.memory);
    statsFrames++;
    if(now-lastStatsUpdate>500){
      if(Number.isFinite(sceneTriangles))$('polygonCount').textContent=sceneTriangles.toLocaleString('ru-RU');
      $('fpsCount').textContent=Math.round(statsFrames*1000/(now-lastStatsUpdate)).toLocaleString('ru-RU');
      statsFrames=0;lastStatsUpdate=now;
    }
  }
  return {animate};
}
