import {fadeEase} from '../js/street/street-lod-fade.js';

// The sun still sees the original meshes, including while the color pass
// uses the lighter geometry. Zooming never invalidates the shadow map.
export const screenLodShadowLayer=7;
const shadowMask=1<<screenLodShadowLayer;

function prepareVariant(group,amount,near){
  const meshes=[],materials=new Set();
  const add=mesh=>{
    if(!mesh.isMesh)return;
    meshes.push({mesh,mask:mesh.layers.mask,shadow:near&&mesh.castShadow});
    if(!near)mesh.castShadow=false;
    materials.add(mesh.material);
  };
  if(Array.isArray(group))group.forEach(add);
  else group.traverse(add);
  for(const material of materials){
    const previous=material.onBeforeCompile,cacheKey=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>cacheKey+':screen-lod';
    material.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      shader.uniforms.cityScreenLod=amount;
      shader.uniforms.cityScreenLodNear={value:near};
      // Both variants use the same screen-door pattern. On overlapping
      // faces each pixel belongs to exactly one variant throughout the fade.
      shader.fragmentShader='uniform float cityScreenLod;\nuniform bool cityScreenLodNear;\n'+shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',`
          #include <clipping_planes_fragment>
          if (cityScreenLod > 0.0 && cityScreenLod < 1.0) {
            float noise = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
            if (cityScreenLodNear ? noise >= cityScreenLod : noise < cityScreenLod) discard;
          }
        `);
    };
  }
  return visible=>{
    for(const {mesh,mask,shadow} of meshes){
      mesh.layers.mask=(visible?mask:0)|(shadow?shadowMask:0);
    }
  };
}

export function createScreenLod(near,far,span,farBelow,nearAbove,pixelsPerUnit){
  let target=pixelsPerUnit*span>=(farBelow+nearAbove)/2?1:0;
  let blend=target;
  const amount={value:target};
  const nearMask=prepareVariant(near,amount,true),farMask=prepareVariant(far,amount,false);
  nearMask(target>0);
  farMask(target<1);
  return {
    setView(pixels){
      const screenSize=pixels*span;
      if(screenSize>=nearAbove)target=1;
      else if(screenSize<=farBelow)target=0;
    },
    update(dt){
      if(blend===target)return false;
      const previous=blend;
      // The two thresholds prevent rapid reversals near the cutoff. Draw
      // both variants only during the briefly animated switch.
      blend=target>blend?Math.min(target,blend+dt*7):Math.max(target,blend-dt*7);
      amount.value=fadeEase(blend);
      if((previous>0)!==(amount.value>0))nearMask(amount.value>0);
      if((previous<1)!==(amount.value<1))farMask(amount.value<1);
      return blend===target;
    },
  };
}
