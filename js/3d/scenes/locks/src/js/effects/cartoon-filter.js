import { createInkOutline } from '../../vendor/sikisi/ink-outline/ink-outline.js';
import { fragmentShader } from '../../vendor/sikisi/ink-outline/shaders.js';
import { ILLUSTRATION_LIGHTING_GLSL, ILLUSTRATION_TOON_GLSL } from
  '../../../../../core/rendering/illustration/lighting-glsl.js';

const compositeShader=fragmentShader
  .replace('  void main() {', `
    uniform float uToon, uBands;
    ${ILLUSTRATION_LIGHTING_GLSL}
    void main() {`)
  .replace('    float ink =', `    vec3 paint = color.rgb;
    ${ILLUSTRATION_TOON_GLSL}
    float ink =`)
  .replace('mix(color.rgb, uInkColor, clamp(ink, 0.0, 1.0)), 1.0',
    'mix(paint, uInkColor, clamp(ink, 0.0, 1.0)), max(color.a, clamp(ink, 0.0, 1.0))');

/** The SIKISI ink pass and the existing toon lighting share one composite. */
export function createCartoonFilter({THREE,renderer,scene,camera,inspectionWindow}){
  const uniforms={uToon:{value:0},uBands:{value:4}};
  const ink=createInkOutline({THREE,renderer,scene,camera,quality:'medium',
    composite:{fragmentShader:compositeShader,uniforms},
    options:{radius:1,fadeNear:13,fadeFar:36}});
  const options={toon:false,toonStrength:.8,bands:4,outline:false,outlineStrength:.7,outlineWidth:1};
  let wallMode;
  ink.setEnabled(false);

  function setOptions(next){
    Object.assign(options,next);
    const contour=options.outline&&options.outlineStrength>0;
    uniforms.uToon.value=options.toon?options.toonStrength:0;
    uniforms.uBands.value=options.bands;
    ink.setOptions({opacity:contour?options.outlineStrength:0,radius:options.outlineWidth});
    ink.setQuality(contour?'medium':'low');
    ink.setEnabled(contour||uniforms.uToon.value>0);
  }
  function render(){
    if(inspectionWindow){
      const mode=inspectionWindow.transparent?(inspectionWindow.opacity>=.12?1:0):2;
      if(mode!==wallMode){wallMode=mode;ink.refresh();}
    }
    return ink.render();
  }
  return {render,setOptions,dispose:ink.dispose};
}
